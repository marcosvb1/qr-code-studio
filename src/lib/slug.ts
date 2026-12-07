export const RESERVED_SLUGS = new Set([
  "about", "account", "admin", "api", "app", "apps", "assets", "billing",
  "code", "codes", "contact", "dashboard", "edit", "file", "files", "health",
  "help", "home", "login", "logout", "mcp", "new", "preview", "register",
  "settings", "signin", "signup", "sign-in", "sign-up", "static", "stats",
  "support", "www",
]);

export type SlugCheck = "available" | "taken" | "invalid" | "reserved";

const FORMAT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The format rules alone: 3-32 lowercase letters, digits and single inner hyphens. */
export function slugFormat(slug: string): "ok" | "invalid" | "reserved" {
  if (slug.length < 3 || slug.length > 32 || !FORMAT.test(slug)) return "invalid";
  if (RESERVED_SLUGS.has(slug)) return "reserved";
  return "ok";
}

export function normalizeSlug(value: string): string {
  return value.trim().toLowerCase();
}

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

export function randomSlug(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}
