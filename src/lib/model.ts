import { z } from "zod";

export const CODE_TYPES = ["website", "pdf", "card", "links", "wifi"] as const;
export type CodeType = (typeof CODE_TYPES)[number];

export const TYPE_LABELS: Record<CodeType, string> = {
  website: "Website",
  pdf: "PDF or file",
  card: "Business card",
  links: "Link list",
  wifi: "WiFi",
};

const webUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  }, "Enter a full web address starting with https://");

const optionalUrl = z.union([z.literal(""), webUrl]);
const short = (max: number) => z.string().trim().max(max);

const websiteContent = z.object({ url: webUrl });
const pdfContent = z.object({ fileId: z.string().min(1, "Upload a file") });
export const cardContent = z.object({
  name: short(120).min(1, "Enter a name"),
  title: short(120),
  company: short(120),
  phone: short(40),
  mobile: short(40),
  email: z.union([z.literal(""), z.string().trim().email().max(200)]),
  website: optionalUrl,
  address: short(300),
});
export const linksContent = z.object({
  title: short(120).min(1, "Enter a title"),
  description: short(500),
  links: z
    .array(z.object({ label: short(80).min(1, "Name each link"), url: webUrl }))
    .min(1, "Add at least one link")
    .max(30),
});
const WIFI_ENCRYPTIONS = ["WPA", "WEP", "nopass"] as const;
const wifiContent = z.object({
  ssid: short(64).min(1, "Enter the network name"),
  encryption: z.enum(WIFI_ENCRYPTIONS),
  password: z.string().max(64),
  hidden: z.boolean(),
});

export type CardContent = z.infer<typeof cardContent>;
export type LinksContent = z.infer<typeof linksContent>;
type WifiContent = z.infer<typeof wifiContent>;

export const contentSchemas = {
  website: websiteContent,
  pdf: pdfContent,
  card: cardContent,
  links: linksContent,
  wifi: wifiContent,
} as const;

const DOT_STYLES = [
  "square",
  "rounded",
  "dots",
  "diamond",
  "classy",
  "fluid",
] as const;
const CORNER_SQUARE_STYLES = ["square", "rounded", "circle"] as const;
const CORNER_DOT_STYLES = ["square", "rounded", "dot"] as const;

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const designSchema = z.object({
  fg: color,
  bg: color,
  gradient: z
    .object({ to: color, kind: z.enum(["linear", "radial"]) })
    .nullable(),
  dots: z.enum(DOT_STYLES),
  cornerSquare: z.enum(CORNER_SQUARE_STYLES),
  cornerDot: z.enum(CORNER_DOT_STYLES),
  logoFileId: z.string().nullable(),
  frame: z.object({ text: z.string().trim().max(30) }).nullable(),
});
export type Design = z.infer<typeof designSchema>;

export const DEFAULT_DESIGN: Design = {
  fg: "#111827",
  bg: "#ffffff",
  gradient: null,
  dots: "square",
  cornerSquare: "square",
  cornerDot: "square",
  logoFileId: null,
  frame: null,
};

/** A code's content as stored and sent to pages. */
export type ContentRecord = Record<string, string | boolean | { label: string; url: string }[]>;

export function emptyContent(type: CodeType): ContentRecord {
  switch (type) {
    case "website":
      return { url: "" };
    case "pdf":
      return { fileId: "" };
    case "card":
      return {
        name: "",
        title: "",
        company: "",
        phone: "",
        mobile: "",
        email: "",
        website: "",
        address: "",
      };
    case "links":
      return { title: "", description: "", links: [{ label: "", url: "" }] };
    case "wifi":
      return { ssid: "", encryption: "WPA", password: "", hidden: false };
  }
}

const escapeWifi = (value: string) => value.replace(/([\;,:"])/g, "\\$1");

/** The text a WiFi code encodes, in the format phones read. */
function wifiPayload(content: WifiContent): string {
  const password =
    content.encryption === "nopass" ? "" : `P:${escapeWifi(content.password)};`;
  return `WIFI:T:${content.encryption};S:${escapeWifi(content.ssid)};${password}H:${content.hidden ? "true" : "false"};;`;
}

/** What a code encodes: its short link, or the WiFi details themselves. */
export function payloadFor(
  type: CodeType,
  content: unknown,
  origin: string,
  slug: string | null,
): string {
  if (type === "wifi") return wifiPayload(content as WifiContent);
  return `${origin}/s/${slug ?? "preview"}`;
}

export const ACCEPTED_FILE_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
];
export const ACCEPTED_LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
