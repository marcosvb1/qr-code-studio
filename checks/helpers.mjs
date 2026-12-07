import zlib from "node:zlib";
import { expect } from "/home/user/oss-new/control/runtime/index.mjs";

export const UA = {
  iphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
  android:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
  desktop:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  googlebot:
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  preview: "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
};

// A one-page PDF, small enough to write out by hand.
export const SAMPLE_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

// A small round badge drawn as a PNG, used as a logo.
export const SAMPLE_PNG = (() => {
  const size = 48;
  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = [0];
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5);
      const inner = d < size * 0.22;
      const ring = d < size * 0.48;
      row.push(...(inner ? [255, 255, 255, 255] : ring ? [124, 58, 237, 255] : [0, 0, 0, 0]));
    }
    rows.push(Buffer.from(row));
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
})();

/** Opens the editor, picks a type, fills the name and an optional custom ending. */
export async function startCode(page, { type, name, slug }) {
  await page.goto("/codes/new");
  await page.getByTestId(`type-${type}`).click();
  await page.getByTestId("code-name").fill(name);
  if (slug) {
    await page.getByTestId("slug-custom").click();
    await page.getByTestId("slug").fill(slug);
    await expect(page.getByTestId("slug-status")).toHaveAttribute(
      "data-state",
      "available",
    );
  }
}

/** Saves the editor and returns the new code's id from the detail page URL. */
export async function saveCode(page) {
  await Promise.all([
    page.waitForURL(/\/codes\/[A-Za-z0-9_-]+$/),
    page.getByTestId("save-code").click(),
  ]);
  await expect(page.getByTestId("code-detail")).toBeVisible();
  return new URL(page.url()).pathname.split("/").pop();
}

export async function createWebsite(page, { name, url, slug }) {
  await startCode(page, { type: "website", name, slug });
  await page.getByTestId("field-url").fill(url);
  return saveCode(page);
}

export async function slugOf(runtime, id) {
  const row = await (await runtime.database())
    .prepare("select slug from qr_codes where id = ?")
    .bind(id)
    .first();
  return row?.slug;
}

export async function scan(runtime, path, ua = UA.iphone, init = {}) {
  return runtime.fetch(path, {
    ...init,
    headers: { "user-agent": ua, ...(init.headers ?? {}) },
  });
}

export async function download(page, trigger) {
  const [file] = await Promise.all([page.waitForEvent("download"), trigger()]);
  const path = await file.path();
  const { readFile } = await import("node:fs/promises");
  return { name: file.suggestedFilename(), bytes: await readFile(path) };
}
