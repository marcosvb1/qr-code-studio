import { startRuntime, expect } from "/home/user/oss-new/control/runtime/index.mjs";
import { UA, createWebsite, scan } from "./helpers.mjs";

const runtime = await startRuntime();
try {
  let page = await (await runtime.context("owner")).newPage();
  const id = await createWebsite(page, { name: "Lobby poster", url: "https://example.com/lobby", slug: "lobby-poster" });
  await page.getByTestId("tab-rules").click();
  await page.getByTestId("rule-limit").fill("10");
  await page.getByTestId("save-rules").click();
  await expect(page.getByTestId("rules-saved")).toBeVisible();
  await scan(runtime, "/s/lobby-poster", UA.iphone);
  await scan(runtime, "/s/lobby-poster", UA.android);

  await runtime.restart();

  page = await (await runtime.context("owner")).newPage();
  await page.goto("/");
  const row = page.getByTestId("code-row").filter({ hasText: "Lobby poster" });
  await expect(row).toContainText("/s/lobby-poster");
  await expect(row.getByTestId("scans")).toHaveText("2");
  await page.goto(`/codes/${id}`);
  await page.getByTestId("tab-rules").click();
  await expect(page.getByTestId("rule-limit")).toHaveValue("10");
  const res = await scan(runtime, "/s/lobby-poster");
  expect(res.status).toBe(302);
  expect(res.headers.get("location")).toBe("https://example.com/lobby");
  await page.goto(`/stats?code=${id}`);
  await expect(page.getByTestId("stat-total")).toHaveText("3");
} finally {
  await runtime.close();
}
