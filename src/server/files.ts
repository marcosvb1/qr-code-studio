import { and, eq } from "drizzle-orm";
import { env } from "cloudflare:workers";
import { db } from "@/db";
import { files } from "@/db/schema";
import {
  ACCEPTED_FILE_TYPES,
  ACCEPTED_LOGO_TYPES,
  MAX_FILE_BYTES,
  MAX_LOGO_BYTES,
} from "@/lib/model";
import { newId } from "./ids";
import { UserError } from "./codes";

export type FileKind = "content" | "logo";

export async function uploadFile(userId: string, kind: FileKind, file: File) {
  const types = kind === "logo" ? ACCEPTED_LOGO_TYPES : ACCEPTED_FILE_TYPES;
  const max = kind === "logo" ? MAX_LOGO_BYTES : MAX_FILE_BYTES;
  if (!types.includes(file.type)) {
    throw new UserError(
      kind === "logo" ? "Use a PNG, JPG or WebP image." : "Use a PDF or an image.",
    );
  }
  if (file.size > max) {
    throw new UserError(`Files up to ${Math.round(max / 1024 / 1024)} MB.`);
  }
  const id = newId();
  const key = `${userId}/${id}`;
  await env.files.put(key, file.stream(), {
    httpMetadata: { contentType: file.type },
  });
  const filename = file.name.replace(/[\r\n"\\/]/g, "_").slice(0, 200) || "file";
  await db.insert(files).values({
    id,
    userId,
    kind,
    key,
    filename,
    contentType: file.type,
    size: file.size,
  });
  return { id, filename, size: file.size, contentType: file.type };
}

export async function fileRow(id: string) {
  const [row] = await db.select().from(files).where(eq(files.id, id));
  return row ?? null;
}

export async function ownFile(userId: string, id: string) {
  const [row] = await db
    .select()
    .from(files)
    .where(and(eq(files.id, id), eq(files.userId, userId)));
  return row ?? null;
}

export function fileMeta(row: typeof files.$inferSelect) {
  return { id: row.id, filename: row.filename, size: row.size, contentType: row.contentType };
}

/** Streams a stored file. `inline` lets a browser show PDFs and images. */
export async function serveFile(row: typeof files.$inferSelect, inline: boolean) {
  const object = await env.files.get(row.key);
  if (!object) return new Response("Not found", { status: 404 });
  const disposition = inline ? "inline" : "attachment";
  return new Response(object.body, {
    headers: {
      "content-type": row.contentType,
      "content-length": String(row.size),
      "content-disposition": `${disposition}; filename="${row.filename.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(row.filename)}`,
      "x-content-type-options": "nosniff",
      "cache-control": "private, no-store",
    },
  });
}
