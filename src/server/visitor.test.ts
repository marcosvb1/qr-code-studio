import { describe, expect, it } from "vitest";
import { browserOf, deviceOf, gate, isBot, osOf } from "./visitor";

const iphone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const android =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";

describe("scanners", () => {
  it("leave out bots and link previews", () => {
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isBot("facebookexternalhit/1.1")).toBe(true);
    expect(isBot("WhatsApp/2.23.20.0")).toBe(true);
    expect(isBot(null)).toBe(true);
    expect(isBot(iphone)).toBe(false);
  });
  it("read device, system and browser", () => {
    expect([deviceOf(iphone), osOf(iphone), browserOf(iphone)]).toEqual(["Mobile", "iOS", "Safari"]);
    expect([deviceOf(android), osOf(android), browserOf(android)]).toEqual(["Mobile", "Android", "Chrome"]);
  });
});

describe("rules", () => {
  const base = { paused: false, startsAt: null, endsAt: null, scanLimit: null, scanCount: 0, passwordHash: null };
  const now = new Date("2026-05-01T12:00:00Z");
  it("run in order", () => {
    expect(gate(base, now, false)).toBe("ok");
    expect(gate({ ...base, paused: true, passwordHash: "x" }, now, false)).toBe("inactive");
    expect(gate({ ...base, startsAt: "2026-06-01T00:00:00Z", scanLimit: 0 }, now, false)).toBe("not-yet");
    expect(gate({ ...base, endsAt: "2026-05-01T12:00:00Z" }, now, false)).toBe("inactive");
    expect(gate({ ...base, scanLimit: 2, scanCount: 2, passwordHash: "x" }, now, false)).toBe("inactive");
    expect(gate({ ...base, scanLimit: 3, scanCount: 2, passwordHash: "x" }, now, false)).toBe("password");
    expect(gate({ ...base, passwordHash: "x" }, now, true)).toBe("ok");
  });
});
