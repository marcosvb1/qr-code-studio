import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";
import {
  UA, SAMPLE_PDF, SAMPLE_PNG, startCode, saveCode, createWebsite, slugOf, scan, download,
} from "./helpers.mjs";

const runtime = await startRuntime();
try {
  const page = await (await runtime.context("owner")).newPage();

  // ---- F001: design a website code with a custom ending, live preview ----
  await page.goto("/");
  await runtime.assertBackLink(page);
  await startCode(page, { type: "website", name: "Spring menu poster" });
  await page.getByTestId("field-url").fill("https://example.com/menu");

  // Custom endings are checked live.
  await page.getByTestId("slug-custom").click();
  const slugInput = page.getByTestId("slug");
  const slugStatus = page.getByTestId("slug-status");
  await slugInput.fill("a");
  await expect(slugStatus).toHaveAttribute("data-state", "invalid");
  await slugInput.fill("bad--ending");
  await expect(slugStatus).toHaveAttribute("data-state", "invalid");
  await slugInput.fill("-menu");
  await expect(slugStatus).toHaveAttribute("data-state", "invalid");
  await slugInput.fill("admin");
  await expect(slugStatus).toHaveAttribute("data-state", "reserved");
  await slugInput.fill("Spring-Menu");
  await expect(slugInput).toHaveValue("spring-menu");
  await expect(slugStatus).toHaveAttribute("data-state", "available");

  // Design: colours, gradient, dots, corners, logo and frame; the preview follows.
  const preview = page.getByTestId("qr-preview");
  await expect(preview.locator("svg")).toBeVisible();
  await page.getByTestId("fg-color").fill("#1d4ed8");
  await page.getByTestId("bg-color").fill("#fffbeb");
  await expect.poll(async () => (await preview.innerHTML()).toLowerCase()).toContain("#1d4ed8");
  await page.getByTestId("gradient-toggle").click();
  await page.getByTestId("gradient-color").fill("#9333ea");
  await expect.poll(async () => (await preview.innerHTML()).toLowerCase()).toContain("#9333ea");
  for (const shape of ["square", "rounded", "dots", "diamond", "classy", "fluid"]) {
    await expect(page.getByTestId(`dot-${shape}`)).toBeVisible();
  }
  await page.getByTestId("dot-dots").click();
  await expect(preview).toHaveAttribute("data-dots", "dots");
  await page.getByTestId("corner-square-rounded").click();
  await page.getByTestId("corner-dot-dot").click();
  await expect(preview).toHaveAttribute("data-corners", "rounded/dot");
  await page.getByTestId("logo-input").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: SAMPLE_PNG });
  await expect(preview.locator("svg image")).toHaveCount(1);
  await page.getByTestId("frame-toggle").click();
  await page.getByTestId("frame-text").fill("Scan for the menu");
  await expect(preview.locator("svg")).toContainText("Scan for the menu");
  const menuId = await saveCode(page);
  await expect(page.getByTestId("short-link")).toContainText(`${runtime.hostname}/s/spring-menu`);
  await expect(page.getByTestId("qr-preview")).toHaveAttribute("data-payload", `http://${runtime.hostname}/s/spring-menu`);
  await expect(page.getByTestId("qr-preview").locator("svg")).toContainText("Scan for the menu");

  // ---- F002: downloads from the saved design ----
  await page.getByTestId("format-png").click();
  await page.getByTestId("download-size").fill("1024");
  const png = await download(page, () => page.getByTestId("download").click());
  expect(png.name).toMatch(/\.png$/);
  expect(png.bytes.subarray(1, 4).toString()).toBe("PNG");
  expect(png.bytes.readUInt32BE(16)).toBe(1024);
  await page.getByTestId("format-jpg").click();
  await page.getByTestId("download-size").fill("512");
  const jpg = await download(page, () => page.getByTestId("download").click());
  expect(jpg.name).toMatch(/\.jpg$/);
  expect(jpg.bytes[0]).toBe(0xff);
  expect(jpg.bytes[1]).toBe(0xd8);
  await page.getByTestId("format-svg").click();
  await expect(page.getByTestId("download-size")).toHaveCount(0);
  const svg = await download(page, () => page.getByTestId("download").click());
  expect(svg.name).toMatch(/\.svg$/);
  const svgText = svg.bytes.toString();
  expect(svgText).toContain("<svg");
  expect(svgText).toContain("Scan for the menu");
  expect(svgText.toLowerCase()).toContain("#9333ea");
  expect(svgText).toContain("data:image/png;base64");
  await page.getByTestId("format-pdf").click();
  const pdf = await download(page, () => page.getByTestId("download").click());
  expect(pdf.name).toMatch(/\.pdf$/);
  expect(pdf.bytes.subarray(0, 5).toString()).toBe("%PDF-");

  // ---- F003: short link redirects, case-insensitively; content edits apply at once ----
  let res = await scan(runtime, "/s/SPRING-MENU");
  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toBe("https://example.com/menu");
  await page.goto(`/codes/${menuId}/edit`);
  await expect(page.getByTestId("slug")).toHaveCount(0);
  await page.getByTestId("field-url").fill("https://example.com/summer-menu");
  await saveCode(page);
  await expect(page.getByTestId("short-link")).toContainText(`${runtime.hostname}/s/spring-menu`);
  res = await scan(runtime, "/s/spring-menu");
  expect(res.headers.get("location")).toBe("https://example.com/summer-menu");

  // A taken ending is refused.
  await startCode(page, { type: "website", name: "Duplicate" });
  await page.getByTestId("slug-custom").click();
  await page.getByTestId("slug").fill("spring-menu");
  await expect(page.getByTestId("slug-status")).toHaveAttribute("data-state", "taken");

  // PDF code: hosted page with the file.
  await startCode(page, { type: "pdf", name: "Harbor Café wine list", slug: "wine-list" });
  await page.getByTestId("file-input").setInputFiles({ name: "wine-list.pdf", mimeType: "application/pdf", buffer: SAMPLE_PDF });
  await expect(page.getByTestId("file-name")).toContainText("wine-list.pdf");
  const pdfId = await saveCode(page);
  res = await scan(runtime, "/s/wine-list");
  expect(res.status).toBe(200);
  let html = await res.text();
  expect(html).toContain("/s/wine-list/file");
  res = await scan(runtime, "/s/wine-list/file");
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("application/pdf");
  expect(Buffer.from(await res.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");

  // Business card: hosted page and .vcf.
  await startCode(page, { type: "card", name: "Maya's card", slug: "maya-ortiz" });
  await page.getByTestId("card-name").fill("Maya Ortiz");
  await page.getByTestId("card-title").fill("Head of Partnerships");
  await page.getByTestId("card-company").fill("Northwind Studio");
  await page.getByTestId("card-phone").fill("+1 555 0100");
  await page.getByTestId("card-mobile").fill("+1 555 0199");
  await page.getByTestId("card-email").fill("maya@northwind.example");
  await page.getByTestId("card-website").fill("https://northwind.example");
  await page.getByTestId("card-address").fill("12 Pier Road, Portland");
  await saveCode(page);
  res = await scan(runtime, "/s/maya-ortiz");
  html = await res.text();
  expect(html).toContain("Maya Ortiz");
  expect(html).toContain("Northwind Studio");
  expect(html).toContain("/s/maya-ortiz/contact.vcf");
  res = await scan(runtime, "/s/maya-ortiz/contact.vcf");
  expect(res.headers.get("content-type")).toContain("text/vcard");
  const vcf = await res.text();
  expect(vcf).toContain("BEGIN:VCARD");
  expect(vcf).toContain("FN:Maya Ortiz");
  expect(vcf).toContain("ORG:Northwind Studio");
  expect(vcf).toContain("maya@northwind.example");

  // Link list: ordered links.
  await startCode(page, { type: "links", name: "Festival links", slug: "harbor-fest" });
  await page.getByTestId("list-title").fill("Harbor Festival");
  await page.getByTestId("list-description").fill("Everything for the weekend");
  await page.getByTestId("link-label-0").fill("Tickets");
  await page.getByTestId("link-url-0").fill("https://example.com/tickets");
  await page.getByTestId("add-link").click();
  await page.getByTestId("link-label-1").fill("Programme");
  await page.getByTestId("link-url-1").fill("https://example.com/programme");
  await page.getByTestId("link-down-0").click();
  await expect(page.getByTestId("link-label-0")).toHaveValue("Programme");
  await saveCode(page);
  res = await scan(runtime, "/s/harbor-fest");
  html = await res.text();
  expect(html).toContain("Harbor Festival");
  expect(html.indexOf("Programme")).toBeLessThan(html.indexOf("Tickets"));
  expect(html).toContain("https://example.com/tickets");

  // WiFi: static, encoded directly, no short link or stats.
  await startCode(page, { type: "wifi", name: "Guest WiFi" });
  await expect(page.getByTestId("slug-custom")).toHaveCount(0);
  await page.getByTestId("wifi-ssid").fill("Harbor Guest");
  await page.getByTestId("wifi-enc-WPA").click();
  await page.getByTestId("wifi-password").fill("sea;breeze");
  await page.getByTestId("wifi-hidden").click();
  await expect(page.getByTestId("qr-preview")).toHaveAttribute("data-payload", String.raw`WIFI:T:WPA;S:Harbor Guest;P:sea\;breeze;H:true;;`);
  const wifiId = await saveCode(page);
  await expect(page.getByTestId("short-link")).toHaveCount(0);
  await expect(page.getByTestId("tab-stats")).toHaveCount(0);
  await expect(page.getByTestId("tab-rules")).toHaveCount(0);

  // Library: list, search, sort, pause/resume, delete.
  const throwawayId = await createWebsite(page, { name: "Old flyer", url: "https://example.com/old", slug: "old-flyer" });
  await page.goto("/");
  const rows = page.getByTestId("code-row");
  await expect(rows).toHaveCount(6);
  const menuRow = rows.filter({ hasText: "Spring menu poster" });
  await expect(menuRow).toContainText("/s/spring-menu");
  await expect(menuRow).toContainText("Website");
  await expect(menuRow.getByTestId("status")).toHaveText("Active");
  await expect(rows.filter({ hasText: "Guest WiFi" })).toContainText("WiFi");
  await page.getByTestId("search").fill("harbor");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Harbor Café wine list");
  await page.getByTestId("search").fill("");
  await page.getByTestId("sort-name").click();
  await expect(rows.first()).toContainText("Festival links");
  await page.getByTestId("sort-name").click();
  await expect(rows.first()).toContainText("Spring menu poster");

  await menuRow.getByTestId("toggle-status").click();
  await expect(menuRow.getByTestId("status")).toHaveText("Paused");
  res = await scan(runtime, "/s/spring-menu");
  expect(res.status).toBe(410);
  expect(await res.text()).toContain('data-testid="inactive"');
  await menuRow.getByTestId("toggle-status").click();
  await expect(menuRow.getByTestId("status")).toHaveText("Active");
  expect((await scan(runtime, "/s/spring-menu")).status).toBe(302);

  const oldRow = rows.filter({ hasText: "Old flyer" });
  await oldRow.getByTestId("delete-code").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(rows.filter({ hasText: "Old flyer" })).toHaveCount(0);
  expect((await scan(runtime, "/s/old-flyer")).status).toBe(404);
  const gone = await (await runtime.database()).prepare("select count(*) as n from qr_codes where id = ?").bind(throwawayId).first();
  expect(gone.n).toBe(0);

  // ---- F004: access rules ----
  const eventId = await createWebsite(page, { name: "Gala entry", url: "https://example.com/gala", slug: "gala-entry" });
  await page.getByTestId("tab-rules").click();
  await page.getByTestId("rule-limit").fill("2");
  await page.getByTestId("save-rules").click();
  await expect(page.getByTestId("rules-saved")).toBeVisible();
  expect((await scan(runtime, "/s/gala-entry")).status).toBe(302);
  expect((await scan(runtime, "/s/gala-entry", UA.googlebot)).status).toBe(302); // not counted
  expect((await scan(runtime, "/s/gala-entry")).status).toBe(302);
  res = await scan(runtime, "/s/gala-entry");
  expect(res.status).toBe(410);
  expect(await res.text()).toContain('data-testid="inactive"');
  await page.reload();
  await page.getByTestId("tab-rules").click();
  await page.getByTestId("rule-limit").fill("3");
  await page.getByTestId("save-rules").click();
  await expect(page.getByTestId("rules-saved")).toBeVisible();
  expect((await scan(runtime, "/s/gala-entry")).status).toBe(302);
  expect((await scan(runtime, "/s/gala-entry")).status).toBe(410);
  await page.getByTestId("rule-limit").fill("");
  await page.getByTestId("save-rules").click();
  await expect(page.getByTestId("rules-saved")).toBeVisible();
  expect((await scan(runtime, "/s/gala-entry")).status).toBe(302);

  // Schedule.
  await page.getByTestId("rule-start").fill("2099-06-01T18:00");
  await page.getByTestId("save-rules").click();
  await expect(page.getByTestId("rules-saved")).toBeVisible();
  res = await scan(runtime, "/s/gala-entry");
  expect(res.status).toBe(403);
  expect(await res.text()).toContain('data-testid="not-yet"');
  await page.getByTestId("rule-start").fill("");
  await page.getByTestId("rule-end").fill("2020-01-01T00:00");
  await page.getByTestId("save-rules").click();
  await expect(page.getByTestId("rules-saved")).toBeVisible();
  res = await scan(runtime, "/s/gala-entry");
  expect(res.status).toBe(410);
  expect(await res.text()).toContain('data-testid="inactive"');
  await page.getByTestId("rule-end").fill("");

  // Password: a form first, remembered by a token, stored hashed.
  await page.getByTestId("rule-password").fill("harbor42");
  await page.getByTestId("save-rules").click();
  await expect(page.getByTestId("rules-saved")).toBeVisible();
  await expect(page.getByTestId("password-set")).toBeVisible();
  const stored = await (await runtime.database()).prepare("select password_hash from qr_codes where id = ?").bind(eventId).first();
  expect(stored.password_hash).toBeTruthy();
  expect(stored.password_hash).not.toContain("harbor42");
  const before = await (await runtime.database()).prepare("select count(*) as n from scans where code_id = ?").bind(eventId).first();
  res = await scan(runtime, "/s/gala-entry");
  expect(res.status).toBe(401);
  expect(await res.text()).toContain('name="password"');
  const form = (password) => ({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", origin: `http://${runtime.hostname}` }, body: new URLSearchParams({ password }).toString() });
  res = await scan(runtime, "/s/gala-entry", UA.iphone, form("wrong"));
  expect(res.status).toBe(401);
  expect(await res.text()).toContain('data-testid="password-error"');
  const after = await (await runtime.database()).prepare("select count(*) as n from scans where code_id = ?").bind(eventId).first();
  expect(after.n).toBe(before.n);
  res = await scan(runtime, "/s/gala-entry", UA.iphone, form("harbor42"));
  expect(res.status).toBe(200);
  html = await res.text();
  expect(html).toContain("https://example.com/gala");
  const token = html.match(/data-unlock="([^"]+)"/)[1];
  res = await scan(runtime, `/s/gala-entry?t=${token}`);
  expect(res.status).toBe(302);
  expect((await scan(runtime, "/s/gala-entry?t=bogus")).status).toBe(401);
  // Paused wins over the password.
  await page.goto("/");
  await rows.filter({ hasText: "Gala entry" }).getByTestId("toggle-status").click();
  await expect(rows.filter({ hasText: "Gala entry" }).getByTestId("status")).toHaveText("Paused");
  expect((await scan(runtime, "/s/gala-entry")).status).toBe(410);
  await rows.filter({ hasText: "Gala entry" }).getByTestId("toggle-status").click();
  await expect(rows.filter({ hasText: "Gala entry" }).getByTestId("status")).toHaveText("Active");
  // Remove the password.
  await page.goto(`/codes/${eventId}`);
  await page.getByTestId("tab-rules").click();
  await page.getByTestId("remove-password").click();
  await expect(page.getByTestId("password-set")).toHaveCount(0);
  expect((await scan(runtime, "/s/gala-entry")).status).toBe(302);

  // Protected hosted file.
  await page.goto(`/codes/${pdfId}`);
  await page.getByTestId("tab-rules").click();
  await page.getByTestId("rule-password").fill("cellar");
  await page.getByTestId("save-rules").click();
  await expect(page.getByTestId("password-set")).toBeVisible();
  res = await scan(runtime, "/s/wine-list/file");
  expect(res.status).toBe(401);
  expect(res.headers.get("content-type")).not.toContain("pdf");
  res = await scan(runtime, "/s/wine-list", UA.iphone, form("cellar"));
  html = await res.text();
  const fileLink = html.match(/href="(\/s\/wine-list\/file\?t=[^"]+)"/)[1];
  res = await scan(runtime, fileLink.replaceAll("&amp;", "&"));
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("application/pdf");

  // ---- F005: scan statistics ----
  const statsId = await createWebsite(page, { name: "Window sticker", url: "https://example.com/visit", slug: "window-sticker" });
  for (const ua of [UA.iphone, UA.iphone, UA.iphone, UA.android, UA.desktop, UA.googlebot, UA.preview]) {
    expect((await scan(runtime, "/s/window-sticker", ua)).status).toBe(302);
  }
  const cols = await (await runtime.database()).prepare("select name from pragma_table_info('scans')").all();
  const names = cols.results.map((c) => c.name);
  expect(names.some((n) => /ip/i.test(n) && !/zip/i.test(n))).toBe(false);
  await page.goto(`/codes/${statsId}`);
  await Promise.all([page.waitForURL(/\/stats/), page.getByTestId("tab-stats").click()]);
  await expect(page.getByTestId("stat-total")).toHaveText("5");
  await expect(page.getByTestId("stat-unique")).toHaveText("3");
  await expect(page.getByTestId("stat-trend")).toBeVisible();
  await expect(page.getByTestId("chart-days").locator("[data-day]")).toHaveCount(30);
  await expect(page.getByTestId("chart-hours").locator("[data-hour]")).toHaveCount(24);
  await expect(page.getByTestId("breakdown-devices")).toContainText("Mobile");
  await expect(page.getByTestId("breakdown-devices")).toContainText("Desktop");
  await expect(page.getByTestId("breakdown-os")).toContainText("iOS");
  await expect(page.getByTestId("breakdown-os")).toContainText("Android");
  await expect(page.getByTestId("breakdown-browsers")).toContainText("Safari");
  await expect(page.getByTestId("breakdown-browsers")).toContainText("Chrome");
  await expect(page.getByTestId("breakdown-countries")).toBeVisible();
  await expect(page.getByTestId("breakdown-cities")).toBeVisible();
  await page.getByTestId("range-7").click();
  await expect(page.getByTestId("chart-days").locator("[data-day]")).toHaveCount(7);
  await expect(page.getByTestId("stat-total")).toHaveText("5");
  await page.getByTestId("range-90").click();
  await expect(page.getByTestId("chart-days").locator("[data-day]")).toHaveCount(90);
  const csv = await download(page, () => page.getByTestId("export-csv").click());
  expect(csv.name).toMatch(/\.csv$/);
  const lines = csv.bytes.toString().trim().split("\n");
  expect(lines[0].toLowerCase()).toContain("time");
  expect(lines.length).toBe(6);
  // All codes together.
  await page.goto("/stats");
  await expect(page.getByTestId("stat-total")).not.toHaveText("5");
  await expect(page.getByTestId("stat-total")).not.toHaveText("0");
  // WiFi codes have no stats.
  await page.goto(`/stats?code=${wifiId}`);
  await expect(page.getByTestId("not-found")).toBeVisible();

  // Phone-sized smoke: the library and a hosted page.
  const phone = await (await runtime.context("owner", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await phone.goto("/");
  await expect(phone.getByTestId("code-row").first()).toBeVisible();
  await expect(phone.getByTestId("new-code")).toBeVisible();
  const visitor = await (await runtime.context(null, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: UA.iphone })).newPage();
  await visitor.goto("/s/harbor-fest");
  await expect(visitor.getByRole("link", { name: "Programme" })).toBeVisible();
  await visitor.goto("/s/maya-ortiz");
  await expect(visitor.getByRole("link", { name: /save contact/i })).toBeVisible();

  // The result: the styled menu code, ready to download.
  await page.goto(`/codes/${menuId}`);
  await expect(page.getByTestId("qr-preview").locator("svg")).toBeVisible();
  await runtime.screenshot(page);
} finally {
  await runtime.close();
}
