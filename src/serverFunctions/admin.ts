import { createServerFn } from "@tanstack/react-start";
import { isAdmin } from "@every-app/sdk/server";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import * as codes from "@/server/codes";

export const getAllCodes = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(async ({ context }) => {
    if (!isAdmin(context.user)) return { allowed: false as const };
    return { allowed: true as const, codes: await codes.listAllCodes() };
  });

export const adminSetPaused = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => codes.pauseInput.parse(data))
  .handler(async ({ data, context }) => {
    if (!isAdmin(context.user)) throw new Error("Only admins can do this.");
    await codes.adminSetPaused(data);
  });
