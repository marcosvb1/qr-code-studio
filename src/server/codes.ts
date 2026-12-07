import { and, desc, eq, like, ne, or } from "drizzle-orm";
import { env } from "cloudflare:workers";
import { z } from "zod";
import { db } from "@/db";
import { codes, files, scans, unlocks, users } from "@/db/schema";
import {
  CODE_TYPES,
  contentSchemas,
  designSchema,
  type CodeType,
  type ContentRecord,
  type Design,
} from "@/lib/model";
import { normalizeSlug, randomSlug, slugFormat, type SlugCheck } from "@/lib/slug";
import { hashPassword, newId } from "./ids";

export class UserError extends Error {}

type CodeRow = typeof codes.$inferSelect;

export type CodeStatus = "Active" | "Paused" | "Scheduled" | "Ended" | "Limit reached" | "Static";

export function statusOf(row: CodeRow, now = new Date()): CodeStatus {
  if (row.type === "wifi") return "Static";
  if (row.paused) return "Paused";
  if (row.startsAt && now < new Date(row.startsAt)) return "Scheduled";
  if (row.endsAt && now >= new Date(row.endsAt)) return "Ended";
  if (row.scanLimit !== null && row.scanCount >= row.scanLimit) return "Limit reached";
  return "Active";
}

function summary(row: CodeRow) {
  return {
    id: row.id,
    name: row.name,
    type: row.type as CodeType,
    slug: row.slug,
    status: statusOf(row),
    scans: row.scanCount,
    createdAt: row.createdAt,
  };
}
export type CodeSummary = ReturnType<typeof summary>;

function detail(row: CodeRow) {
  return {
    ...summary(row),
    content: JSON.parse(row.content) as ContentRecord,
    design: JSON.parse(row.design) as Design,
    paused: row.paused,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    scanLimit: row.scanLimit,
    hasPassword: row.passwordHash !== null,
    updatedAt: row.updatedAt,
  };
}
export type CodeDetail = ReturnType<typeof detail>;

export async function listCodes(userId: string): Promise<CodeSummary[]> {
  const rows = await db
    .select()
    .from(codes)
    .where(eq(codes.userId, userId))
    .orderBy(desc(codes.createdAt));
  return rows.map(summary);
}

async function ownRow(userId: string, id: string) {
  const [row] = await db
    .select()
    .from(codes)
    .where(and(eq(codes.id, id), eq(codes.userId, userId)));
  return row ?? null;
}

export async function getCode(userId: string, id: string): Promise<CodeDetail | null> {
  const row = await ownRow(userId, id);
  return row ? detail(row) : null;
}

export async function checkSlug(raw: string): Promise<SlugCheck> {
  const slug = normalizeSlug(raw);
  const format = slugFormat(slug);
  if (format !== "ok") return format;
  const [taken] = await db
    .select({ id: codes.id })
    .from(codes)
    .where(eq(codes.slug, slug));
  return taken ? "taken" : "available";
}

export const saveCodeInput = z.object({
  id: z.string().optional(),
  type: z.enum(CODE_TYPES),
  name: z.string().trim().min(1, "Give the code a name").max(100),
  slug: z.string().max(64).nullable(),
  content: z.unknown(),
  design: designSchema,
});

/** The files a code points at must be the member's own, of the right kind. */
async function assertFiles(userId: string, type: CodeType, content: Record<string, unknown>, design: Design) {
  const wanted: { id: string; kind: string }[] = [];
  if (type === "pdf") wanted.push({ id: String(content.fileId), kind: "content" });
  if (design.logoFileId) wanted.push({ id: design.logoFileId, kind: "logo" });
  for (const file of wanted) {
    const [row] = await db
      .select({ id: files.id })
      .from(files)
      .where(and(eq(files.id, file.id), eq(files.userId, userId), eq(files.kind, file.kind)));
    if (!row) throw new UserError("That file is no longer available. Upload it again.");
  }
}

function fileIdsOf(type: string, content: Record<string, unknown>, design: Design) {
  const ids: string[] = [];
  if (type === "pdf" && typeof content.fileId === "string") ids.push(content.fileId);
  if (design.logoFileId) ids.push(design.logoFileId);
  return ids;
}

/** Removes files no remaining code of the member uses, from R2 and D1. */
async function dropUnusedFiles(userId: string, ids: string[]) {
  for (const id of ids) {
    const [used] = await db
      .select({ id: codes.id })
      .from(codes)
      .where(
        and(
          eq(codes.userId, userId),
          or(like(codes.content, `%"${id}"%`), like(codes.design, `%"${id}"%`)),
        ),
      )
      .limit(1);
    if (used) continue;
    const [file] = await db
      .select()
      .from(files)
      .where(and(eq(files.id, id), eq(files.userId, userId)));
    if (!file) continue;
    await env.files.delete(file.key);
    await db.delete(files).where(eq(files.id, id));
  }
}

function parseContent(type: CodeType, content: unknown) {
  const parsed = contentSchemas[type].safeParse(content);
  if (!parsed.success) {
    throw new UserError(parsed.error.issues[0]?.message ?? "Check the content");
  }
  return parsed.data as Record<string, unknown>;
}

export async function createCode(userId: string, input: z.infer<typeof saveCodeInput>) {
  const content = parseContent(input.type, input.content);
  await assertFiles(userId, input.type, content, input.design);
  let slug: string | null = null;
  if (input.type !== "wifi") {
    if (input.slug) {
      slug = normalizeSlug(input.slug);
      const check = await checkSlug(slug);
      if (check === "taken") throw new UserError("That ending is taken.");
      if (check !== "available") throw new UserError("That ending can't be used.");
    } else {
      for (let i = 0; i < 5 && !slug; i++) {
        const candidate = randomSlug();
        if ((await checkSlug(candidate)) === "available") slug = candidate;
      }
      if (!slug) throw new UserError("Try saving again.");
    }
  }
  const id = newId();
  try {
    await db.insert(codes).values({
      id,
      userId,
      name: input.name,
      type: input.type,
      slug,
      content: JSON.stringify(content),
      design: JSON.stringify(input.design),
    });
  } catch (error) {
    if (String(error).includes("UNIQUE")) throw new UserError("That ending is taken.");
    throw error;
  }
  return { id };
}

/** Content, name and design change; the type and short link never do. */
export async function updateCode(userId: string, input: z.infer<typeof saveCodeInput>) {
  if (!input.id) throw new UserError("Not found");
  const row = await ownRow(userId, input.id);
  if (!row) throw new UserError("Not found");
  const type = row.type as CodeType;
  const content = parseContent(type, input.content);
  await assertFiles(userId, type, content, input.design);
  const before = fileIdsOf(type, JSON.parse(row.content), JSON.parse(row.design));
  const after = fileIdsOf(type, content, input.design);
  await db
    .update(codes)
    .set({
      name: input.name,
      content: JSON.stringify(content),
      design: JSON.stringify(input.design),
      updatedAt: new Date().toISOString(),
    })
    .where(and(eq(codes.id, row.id), eq(codes.userId, userId)));
  await dropUnusedFiles(userId, before.filter((id) => !after.includes(id)));
  return { id: row.id };
}

export const idInput = z.object({ id: z.string().min(1) });
export const pauseInput = z.object({ id: z.string().min(1), paused: z.boolean() });

export async function setPaused(userId: string, input: z.infer<typeof pauseInput>) {
  const result = await db
    .update(codes)
    .set({ paused: input.paused })
    .where(and(eq(codes.id, input.id), eq(codes.userId, userId), ne(codes.type, "wifi")))
    .returning({ id: codes.id });
  if (!result.length) throw new UserError("Not found");
}

/** Deletes the code with its scans, unlock tokens and files. */
export async function deleteCode(userId: string, input: z.infer<typeof idInput>) {
  const row = await ownRow(userId, input.id);
  if (!row) throw new UserError("Not found");
  await db.batch([
    db.delete(scans).where(eq(scans.codeId, row.id)),
    db.delete(unlocks).where(eq(unlocks.codeId, row.id)),
    db.delete(codes).where(and(eq(codes.id, row.id), eq(codes.userId, userId))),
  ]);
  await dropUnusedFiles(userId, fileIdsOf(row.type, JSON.parse(row.content), JSON.parse(row.design)));
}

const isoOrNull = z
  .string()
  .nullable()
  .refine((v) => v === null || !Number.isNaN(Date.parse(v)), "Pick a valid date");

export const rulesInput = z
  .object({
    id: z.string().min(1),
    startsAt: isoOrNull,
    endsAt: isoOrNull,
    scanLimit: z.number().int().min(1).max(10_000_000).nullable(),
    // undefined keeps the password, null removes it.
    password: z.string().min(4, "Use at least 4 characters").max(100).nullable().optional(),
  })
  .refine(
    (v) => !v.startsAt || !v.endsAt || new Date(v.startsAt) < new Date(v.endsAt),
    "The end must come after the start",
  );

export async function updateRules(userId: string, input: z.infer<typeof rulesInput>) {
  const row = await ownRow(userId, input.id);
  if (!row || row.type === "wifi") throw new UserError("Not found");
  const set: Partial<CodeRow> = {
    startsAt: input.startsAt ? new Date(input.startsAt).toISOString() : null,
    endsAt: input.endsAt ? new Date(input.endsAt).toISOString() : null,
    scanLimit: input.scanLimit,
  };
  if (input.password === null) set.passwordHash = null;
  if (typeof input.password === "string") set.passwordHash = await hashPassword(input.password);
  await db.update(codes).set(set).where(and(eq(codes.id, row.id), eq(codes.userId, userId)));
  if (input.password !== undefined) {
    // A new or removed password ends every earlier unlock.
    await db.delete(unlocks).where(eq(unlocks.codeId, row.id));
  }
}

/** Every member's codes, for admins. */
export async function listAllCodes() {
  const rows = await db
    .select({ code: codes, email: users.email })
    .from(codes)
    .leftJoin(users, eq(users.id, codes.userId))
    .orderBy(desc(codes.createdAt))
    .limit(500);
  return rows.map(({ code, email }) => ({ ...summary(code), owner: email ?? "" }));
}

export async function adminSetPaused(input: z.infer<typeof pauseInput>) {
  const result = await db
    .update(codes)
    .set({ paused: input.paused })
    .where(and(eq(codes.id, input.id), ne(codes.type, "wifi")))
    .returning({ id: codes.id });
  if (!result.length) throw new UserError("Not found");
}

