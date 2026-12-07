/** Pure helpers for reading a scan: bots, device, system, browser and rules. */

const BOT =
  /bot|crawl|spider|slurp|preview|facebookexternalhit|facebookcatalog|embedly|whatsapp|telegram|discord|slack|skype|linkedin|pinterest|vkshare|redditbot|quora|headless|lighthouse|curl|wget|python|go-http|java\/|okhttp|axios|libwww|httpclient|monitor|scanner/i;

export function isBot(userAgent: string | null): boolean {
  if (!userAgent || userAgent.trim().length < 8) return true;
  return BOT.test(userAgent);
}

export function deviceOf(ua: string): "Mobile" | "Tablet" | "Desktop" {
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua)) return "Tablet";
  if (/Android/i.test(ua) && !/Mobile/i.test(ua)) return "Tablet";
  if (/Mobi|iPhone|iPod|Android|Windows Phone/i.test(ua)) return "Mobile";
  return "Desktop";
}

export function osOf(ua: string): string {
  if (/iPhone|iPad|iPod/i.test(ua)) return "iOS";
  if (/Android/i.test(ua)) return "Android";
  if (/CrOS/i.test(ua)) return "ChromeOS";
  if (/Windows/i.test(ua)) return "Windows";
  if (/Mac OS X|Macintosh/i.test(ua)) return "macOS";
  if (/Linux/i.test(ua)) return "Linux";
  return "Other";
}

export function browserOf(ua: string): string {
  if (/Edg(e|A|iOS)?\//.test(ua)) return "Edge";
  if (/OPR\/|Opera/.test(ua)) return "Opera";
  if (/SamsungBrowser/.test(ua)) return "Samsung Internet";
  if (/Firefox|FxiOS/.test(ua)) return "Firefox";
  if (/Chrome|CriOS/.test(ua)) return "Chrome";
  if (/Safari/.test(ua) && /Version\//.test(ua)) return "Safari";
  return "Other";
}

export type Gate = "ok" | "inactive" | "not-yet" | "password";

export interface RuleState {
  paused: boolean;
  startsAt: string | null;
  endsAt: string | null;
  scanLimit: number | null;
  scanCount: number;
  passwordHash: string | null;
}

/** The rules in order; the first that fails decides what a scanner sees. */
export function gate(code: RuleState, now: Date, unlocked: boolean): Gate {
  if (code.paused) return "inactive";
  if (code.startsAt && now < new Date(code.startsAt)) return "not-yet";
  if (code.endsAt && now >= new Date(code.endsAt)) return "inactive";
  if (code.scanLimit !== null && code.scanCount >= code.scanLimit) return "inactive";
  if (code.passwordHash && !unlocked) return "password";
  return "ok";
}
