import { and, eq, gt, lt } from "drizzle-orm";
import { db } from "@/db";
import { codes, unlocks } from "@/db/schema";
import type { CardContent, LinksContent } from "@/lib/model";
import { normalizeSlug } from "@/lib/slug";
import { fileRow, serveFile } from "./files";
import { cardPage, filePage, inactivePage, linksPage, notYetPage, passwordPage, unlockedRedirect, vcard } from "./hosted";
import { randomToken, sha256, verifyPassword } from "./ids";
import { recordScan } from "./scans";
import { gate, isBot } from "./visitor";

type Code = typeof codes.$inferSelect;
const SIX_HOURS = 6 * 60 * 60 * 1000;

async function findCode(slug: string) {
  const [row] = await db.select().from(codes).where(eq(codes.slug, normalizeSlug(slug)));
  return row && row.type !== "wifi" ? row : null;
}

async function tokenValid(code: Code, token: string | null) {
  if (!token || !code.passwordHash || token.length > 100) return false;
  const [row] = await db
    .select({ codeId: unlocks.codeId })
    .from(unlocks)
    .where(
      and(
        eq(unlocks.tokenHash, await sha256(token)),
        eq(unlocks.codeId, code.id),
        gt(unlocks.expiresAt, new Date().toISOString()),
      ),
    );
  return Boolean(row);
}

async function issueToken(code: Code) {
  const token = randomToken();
  const now = new Date();
  await db.batch([
    db.delete(unlocks).where(lt(unlocks.expiresAt, now.toISOString())),
    db.insert(unlocks).values({
      tokenHash: await sha256(token),
      codeId: code.id,
      expiresAt: new Date(now.getTime() + SIX_HOURS).toISOString(),
    }),
  ]);
  return token;
}

/** The page for a rule that stopped the scanner, or null when every rule passes. */
function blocked(code: Code, unlocked: boolean, wrongPassword = false) {
  const result = gate(code, new Date(), unlocked);
  if (result === "inactive") return inactivePage(410);
  if (result === "not-yet") return notYetPage(code.startsAt!);
  if (result === "password") return passwordPage(code.slug!, wrongPassword);
  return null;
}

/** Counts the scan (bots and previews aside) and shows the content. */
async function open(code: Code, request: Request, token: string | null, fresh: boolean) {
  if (!isBot(request.headers.get("user-agent"))) {
    const counted = await recordScan(code, request);
    if (!counted) return inactivePage(410);
  }
  const content = JSON.parse(code.content);
  const slug = code.slug!;
  switch (code.type) {
    case "website":
      if (fresh && token) return unlockedRedirect(slug, token, content.url);
      return new Response(null, {
        status: 302,
        headers: { location: content.url, "cache-control": "no-store", "referrer-policy": "no-referrer" },
      });
    case "pdf": {
      const file = await fileRow(content.fileId);
      if (!file || file.userId !== code.userId) return inactivePage(410);
      return filePage(slug, file, token, fresh);
    }
    case "card":
      return cardPage(slug, content as CardContent, token, fresh);
    case "links":
      return linksPage(slug, content as LinksContent, token, fresh);
  }
  return inactivePage(404);
}

export async function scanGet(request: Request, slug: string) {
  const code = await findCode(slug);
  if (!code) return inactivePage(404);
  const token = new URL(request.url).searchParams.get("t");
  const unlocked = await tokenValid(code, token);
  return blocked(code, unlocked) ?? open(code, request, unlocked ? token : null, false);
}

export async function scanPost(request: Request, slug: string) {
  const code = await findCode(slug);
  if (!code) return inactivePage(404);
  const form = await request.formData().catch(() => null);
  const password = String(form?.get("password") ?? "").slice(0, 200);
  const before = gate(code, new Date(), false);
  if (before !== "password") return blocked(code, false) ?? open(code, request, null, false);
  if (!password || !(await verifyPassword(password, code.passwordHash!))) {
    return passwordPage(code.slug!, true);
  }
  const token = await issueToken(code);
  return open(code, request, token, true);
}

/** A hosted file or contact card: same rules, not counted again. */
export async function scanAsset(request: Request, slug: string, asset: "file" | "vcf") {
  const code = await findCode(slug);
  const wanted = asset === "file" ? "pdf" : "card";
  if (!code || code.type !== wanted) return inactivePage(404);
  const url = new URL(request.url);
  const unlocked = await tokenValid(code, url.searchParams.get("t"));
  const stop = blocked(code, unlocked);
  if (stop) return stop;
  const content = JSON.parse(code.content);
  if (asset === "vcf") return vcard(content as CardContent);
  const file = await fileRow(content.fileId);
  if (!file || file.userId !== code.userId) return inactivePage(404);
  return serveFile(file, !url.searchParams.has("download"));
}
