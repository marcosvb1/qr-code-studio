import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { isAdmin } from "@every-app/sdk/server";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { z } from "zod";
import * as codes from "@/server/codes";
import { fileMeta, ownFile } from "@/server/files";
import { rememberUser } from "@/server/users";

const origin = () => new URL(getRequest().url).origin;

export const getLibrary = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(async ({ context }) => {
    await rememberUser(context.user);
    return {
      origin: origin(),
      codes: await codes.listCodes(context.user.id),
      isAdmin: isAdmin(context.user),
    };
  });

export const getEditor = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => z.object({ id: z.string().nullable() }).parse(data))
  .handler(async ({ data, context }) => {
    const code = data.id ? await codes.getCode(context.user.id, data.id) : null;
    let file = null;
    if (code?.type === "pdf" && typeof code.content.fileId === "string") {
      const row = await ownFile(context.user.id, code.content.fileId);
      file = row ? fileMeta(row) : null;
    }
    return { origin: origin(), code, file, missing: Boolean(data.id && !code) };
  });

export const checkSlug = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => z.object({ slug: z.string().max(64) }).parse(data))
  .handler(({ data }) => codes.checkSlug(data.slug));

async function userErrors<T>(work: () => Promise<T>) {
  try {
    return { ok: true as const, value: await work() };
  } catch (error) {
    if (error instanceof codes.UserError) return { ok: false as const, error: error.message };
    throw error;
  }
}

export const saveCode = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => codes.saveCodeInput.parse(data))
  .handler(async ({ data, context }) => {
    await rememberUser(context.user);
    return userErrors(() =>
      data.id ? codes.updateCode(context.user.id, data) : codes.createCode(context.user.id, data),
    );
  });

export const setPaused = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => codes.pauseInput.parse(data))
  .handler(({ data, context }) => codes.setPaused(context.user.id, data));

export const deleteCode = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => codes.idInput.parse(data))
  .handler(({ data, context }) => codes.deleteCode(context.user.id, data));

export const saveRules = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => codes.rulesInput.parse(data))
  .handler(({ data, context }) => userErrors(() => codes.updateRules(context.user.id, data)));
