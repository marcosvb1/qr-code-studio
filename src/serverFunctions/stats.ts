import { createServerFn } from "@tanstack/react-start";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { getCode } from "@/server/codes";
import { exportCsv, getStats, statsInput } from "@/server/scans";

export const getStatsPage = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => statsInput.parse(data))
  .handler(async ({ data, context }) => {
    if (data.codeId) {
      const code = await getCode(context.user.id, data.codeId);
      if (!code || code.type === "wifi") return { missing: true as const };
      return { missing: false as const, code: { id: code.id, name: code.name, slug: code.slug }, stats: await getStats(context.user.id, data) };
    }
    return { missing: false as const, code: null, stats: await getStats(context.user.id, data) };
  });

export const exportScans = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => statsInput.parse(data))
  .handler(async ({ data, context }) => {
    if (data.codeId && !(await getCode(context.user.id, data.codeId))) return "";
    return exportCsv(context.user.id, data);
  });
