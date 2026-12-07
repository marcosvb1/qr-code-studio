import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";
import { UA, SAMPLE_PDF, SAMPLE_PNG, startCode, saveCode, createWebsite, scan } from "./helpers.mjs";

const runtime = await startRuntime();
try {
  // Anonymous and outsiders are refused on every private page; members get in.
  await runtime.assertPrivateAccess(["/", "/codes/new", "/stats"]);
  for (const role of [undefined, "outsider"]) {
    for (const path of ["/admin", "/api/files/anything", "/codes/new"]) {
      const res = await runtime.fetch(path, role ? { role } : {});
      expect([401, 403, 302, 303]).toContain(res.status);
    }
  }

  // The app has no sign-in of its own.
  for (const path of ["/login", "/signin", "/sign-in", "/signup", "/register", "/logout"]) {
    const res = await runtime.fetch(path, { role: "member" });
    expect(res.status).toBe(404);
    expect(await res.text()).not.toContain('type="password"');
  }

  const owner = await (await runtime.context("owner")).newPage();
  const member = await (await runtime.context("member")).newPage();

  // The owner (an admin) makes codes; a member makes one too.
  await startCode(owner, { type: "website", name: "Owner flyer", slug: "owner-flyer" });
  await owner.getByTestId("field-url").fill("https://example.com/owner");
  await owner.getByTestId("logo-input").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: SAMPLE_PNG });
  await expect(owner.getByTestId("qr-preview").locator("svg image")).toHaveCount(1);
  const ownerId = await saveCode(owner);
  await startCode(owner, { type: "pdf", name: "Owner brochure", slug: "owner-brochure" });
  await owner.getByTestId("file-input").setInputFiles({ name: "brochure.pdf", mimeType: "application/pdf", buffer: SAMPLE_PDF });
  await expect(owner.getByTestId("file-name")).toContainText("brochure.pdf");
  const brochureId = await saveCode(owner);
  await owner.getByTestId("tab-rules").click();
  await owner.getByTestId("rule-password").fill("secret-pass");
  await owner.getByTestId("save-rules").click();
  await expect(owner.getByTestId("password-set")).toBeVisible();
  const memberId = await createWebsite(member, { name: "Member poster", url: "https://example.com/member", slug: "member-poster" });

  const db = await runtime.database();
  const files = (await db.prepare("select id, user_id from files").all()).results;
  expect(files.length).toBeGreaterThanOrEqual(2);

  // A member never sees or changes another member's codes.
  await member.goto("/");
  await expect(member.getByTestId("code-row")).toHaveCount(1);
  await expect(member.getByTestId("code-row").first()).toContainText("Member poster");
  for (const path of [`/codes/${ownerId}`, `/codes/${ownerId}/edit`, `/stats?code=${ownerId}`, `/codes/${brochureId}`]) {
    await member.goto(path);
    await expect(member.getByTestId("not-found")).toBeVisible();
    await expect(member.locator("body")).not.toContainText("Owner flyer");
  }
  // The owner's files are not reachable by the member, even by id.
  for (const file of files) {
    const asMember = await runtime.fetch(`/api/files/${file.id}`, { role: "member" });
    const asOwner = await runtime.fetch(`/api/files/${file.id}`, { role: "owner" });
    expect(asOwner.status).toBe(200);
    expect(asMember.status).toBe(404);
  }
  // All stats for a member cover only their own codes.
  await scan(runtime, "/s/owner-flyer");
  await scan(runtime, "/s/owner-flyer");
  await member.goto("/stats");
  await expect(member.getByTestId("stat-total")).toHaveText("0");

  // Admin-only: listing all codes and pausing another member's code.
  await member.goto("/admin");
  await expect(member.getByTestId("admin-refused")).toBeVisible();
  await expect(member.getByTestId("admin-row")).toHaveCount(0);
  await owner.goto("/admin");
  const memberRow = owner.getByTestId("admin-row").filter({ hasText: "Member poster" });
  await expect(memberRow).toBeVisible();
  await memberRow.getByTestId("admin-toggle").click();
  await expect(memberRow.getByTestId("status")).toHaveText("Paused");
  expect((await scan(runtime, "/s/member-poster")).status).toBe(410);
  await memberRow.getByTestId("admin-toggle").click();
  await expect(memberRow.getByTestId("status")).toHaveText("Active");
  expect((await scan(runtime, "/s/member-poster")).status).toBe(302);

  // Public short links expose only the content, never owner data or other codes.
  const anon = await scan(runtime, "/s/owner-brochure");
  expect(anon.status).toBe(401);
  const page = await anon.text();
  expect(page).toContain('name="password"');
  expect(page).not.toContain("Owner brochure");
  expect(page).not.toContain("brochure.pdf");
  expect(page).not.toMatch(/@example\.|owner@|member@/);
  const file = await scan(runtime, "/s/owner-brochure/file");
  expect(file.status).toBe(401);
  expect(Buffer.from(await file.arrayBuffer()).subarray(0, 5).toString()).not.toBe("%PDF-");
  expect((await scan(runtime, "/s/no-such-code")).status).toBe(404);
  expect((await scan(runtime, "/s/no-such-code/file")).status).toBe(404);
  // A public route accepts no write to private data.
  for (const path of [`/admin`, `/api/files/${files[0].id}`]) {
    const res = await runtime.fetch(path, { method: "POST" });
    expect([401, 403, 404, 405]).toContain(res.status);
  }
  // Private pages are not reachable through the public prefix.
  const sneaky = await runtime.fetch(`/s/${ownerId}`);
  expect(sneaky.status).toBe(404);
} finally {
  await runtime.close();
}
