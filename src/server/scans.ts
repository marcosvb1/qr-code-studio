import { and, count, eq, gte, lte, lt } from "drizzle-orm";
import { env } from "cloudflare:workers";
import { z } from "zod";
import { db } from "@/db";
import { codes, salts, scans } from "@/db/schema";
import { newId, sha256, toBase64Url } from "./ids";
import { browserOf, deviceOf, osOf } from "./visitor";

const dayOf = (date: Date) => date.toISOString().slice(0, 10);

/** Today's random salt; yesterday's and older are dropped so hashes can't be linked across days. */
async function todaysSalt(day: string) {
  const fresh = toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO visitor_salts (day, salt) VALUES (?, ?)").bind(day, fresh),
    env.DB.prepare("DELETE FROM visitor_salts WHERE day < ?").bind(day),
  ]);
  const [row] = await db.select().from(salts).where(eq(salts.day, day));
  return row?.salt ?? fresh;
}

/**
 * Counts one scan, unless the scan limit is already reached: the limit check,
 * the counter and the scan row are one batch, so the limit is never passed.
 * Returns false when the limit stopped it.
 */
export async function recordScan(
  code: { id: string; userId: string },
  request: Request,
): Promise<boolean> {
  const now = new Date();
  const day = dayOf(now);
  const ua = request.headers.get("user-agent") ?? "";
  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-real-ip") ??
    "";
  const cf = (request as Request & { cf?: { country?: string; city?: string } }).cf;
  const country = cf?.country ?? request.headers.get("cf-ipcountry") ?? null;
  const city = cf?.city ?? null;
  const visitor = (await sha256(`${await todaysSalt(day)}|${ip}|${ua}`)).slice(0, 22);
  const [update] = await env.DB.batch([
    env.DB.prepare(
      "UPDATE qr_codes SET scan_count = scan_count + 1 WHERE id = ? AND paused = 0 AND (scan_limit IS NULL OR scan_count < scan_limit)",
    ).bind(code.id),
    env.DB.prepare(
      "INSERT INTO scans (id, code_id, user_id, at, day, hour, country, city, device, os, browser, visitor) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() = 1",
    ).bind(
      newId(),
      code.id,
      code.userId,
      now.toISOString(),
      day,
      now.getUTCHours(),
      country && country !== "XX" ? country : null,
      city,
      deviceOf(ua),
      osOf(ua),
      browserOf(ua),
      visitor,
    ),
  ]);
  return (update?.meta.changes ?? 0) > 0;
}

export const statsInput = z.object({
  codeId: z.string().nullable(),
  days: z.union([z.literal(7), z.literal(30), z.literal(90)]),
});

function period(days: number) {
  const today = new Date();
  const from = new Date(today);
  from.setUTCDate(from.getUTCDate() - (days - 1));
  const prevFrom = new Date(from);
  prevFrom.setUTCDate(prevFrom.getUTCDate() - days);
  const list: string[] = [];
  for (let d = new Date(from); list.length < days; d.setUTCDate(d.getUTCDate() + 1)) {
    list.push(dayOf(d));
  }
  return { from: dayOf(from), to: dayOf(today), prevFrom: dayOf(prevFrom), list };
}

function scope(userId: string, codeId: string | null) {
  return codeId
    ? and(eq(scans.userId, userId), eq(scans.codeId, codeId))
    : eq(scans.userId, userId);
}

function top(values: (string | null)[], limit = 8) {
  const counts = new Map<string, number>();
  for (const value of values) {
    const key = value || "Unknown";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([label, value]) => ({ label, value }));
}

export async function getStats(userId: string, input: z.infer<typeof statsInput>) {
  const { from, to, prevFrom, list } = period(input.days);
  const rows = await db
    .select({
      day: scans.day,
      hour: scans.hour,
      country: scans.country,
      city: scans.city,
      device: scans.device,
      os: scans.os,
      browser: scans.browser,
      visitor: scans.visitor,
    })
    .from(scans)
    .where(and(scope(userId, input.codeId), gte(scans.day, from), lte(scans.day, to)))
    .limit(100_000);
  const [previous] = await db
    .select({ n: count() })
    .from(scans)
    .where(and(scope(userId, input.codeId), gte(scans.day, prevFrom), lt(scans.day, from)));

  const perDay = new Map(list.map((day) => [day, 0]));
  const hours = Array.from({ length: 24 }, () => 0);
  const unique = new Set<string>();
  for (const row of rows) {
    perDay.set(row.day, (perDay.get(row.day) ?? 0) + 1);
    hours[row.hour] = (hours[row.hour] ?? 0) + 1;
    unique.add(`${row.day}|${row.visitor}`);
  }
  const prev = previous?.n ?? 0;
  return {
    total: rows.length,
    unique: unique.size,
    previous: prev,
    trend: prev === 0 ? null : Math.round(((rows.length - prev) / prev) * 100),
    byDay: list.map((day) => ({ day, value: perDay.get(day) ?? 0 })),
    byHour: hours.map((value, hour) => ({ hour, value })),
    countries: top(rows.map((r) => r.country)),
    cities: top(rows.map((r) => (r.city ? `${r.city}${r.country ? `, ${r.country}` : ""}` : null))),
    devices: top(rows.map((r) => r.device)),
    systems: top(rows.map((r) => r.os)),
    browsers: top(rows.map((r) => r.browser)),
  };
}
export type Stats = Awaited<ReturnType<typeof getStats>>;

const csvCell = (value: unknown) => {
  const text = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

export async function exportCsv(userId: string, input: z.infer<typeof statsInput>) {
  const { from, to } = period(input.days);
  const rows = await db
    .select({
      at: scans.at,
      name: codes.name,
      slug: codes.slug,
      country: scans.country,
      city: scans.city,
      device: scans.device,
      os: scans.os,
      browser: scans.browser,
    })
    .from(scans)
    .innerJoin(codes, eq(codes.id, scans.codeId))
    .where(and(scope(userId, input.codeId), eq(codes.userId, userId), gte(scans.day, from), lte(scans.day, to)))
    .orderBy(scans.at)
    .limit(100_000);
  const header = ["time", "code", "short_link", "country", "city", "device", "os", "browser"];
  const lines = rows.map((r) =>
    [r.at, r.name, r.slug ? `/s/${r.slug}` : "", r.country, r.city, r.device, r.os, r.browser]
      .map(csvCell)
      .join(","),
  );
  return [header.join(","), ...lines].join("\n") + "\n";
}
