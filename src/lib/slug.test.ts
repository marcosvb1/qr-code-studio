import { describe, expect, it } from "vitest";
import { normalizeSlug, randomSlug, slugFormat } from "./slug";

describe("short link endings", () => {
  it("follow the format rules", () => {
    expect(slugFormat("spring-menu")).toBe("ok");
    expect(slugFormat("abc")).toBe("ok");
    expect(slugFormat("ab")).toBe("invalid");
    expect(slugFormat("a".repeat(33))).toBe("invalid");
    expect(slugFormat("-menu")).toBe("invalid");
    expect(slugFormat("menu-")).toBe("invalid");
    expect(slugFormat("bad--ending")).toBe("invalid");
    expect(slugFormat("Menu")).toBe("invalid");
    expect(slugFormat("admin")).toBe("reserved");
  });
  it("are matched without case", () => {
    expect(normalizeSlug(" Spring-MENU ")).toBe("spring-menu");
  });
  it("are six random characters by default", () => {
    const slug = randomSlug();
    expect(slug).toMatch(/^[a-z0-9]{6}$/);
  });
});
