import qrcode from "qrcode-generator";
import type { Design } from "./model";

qrcode.stringToBytes = (text: string) => Array.from(new TextEncoder().encode(text));

const QUIET = 4;

function matrix(payload: string, withLogo: boolean) {
  const qr = qrcode(0, withLogo ? "H" : "Q");
  qr.addData(payload || " ", "Byte");
  qr.make();
  const n = qr.getModuleCount();
  return { n, dark: (r: number, c: number) => qr.isDark(r, c) };
}

const f = (value: number) => Number(value.toFixed(3));

function inFinder(r: number, c: number, n: number) {
  return (
    (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7)
  );
}

function dot(style: Design["dots"], x: number, y: number, dark: (r: number, c: number) => boolean, r: number, c: number) {
  switch (style) {
    case "square":
      return `<rect x="${x}" y="${y}" width="1.02" height="1.02"/>`;
    case "rounded":
      return `<rect x="${f(x + 0.05)}" y="${f(y + 0.05)}" width="0.9" height="0.9" rx="0.3"/>`;
    case "dots":
      return `<circle cx="${f(x + 0.5)}" cy="${f(y + 0.5)}" r="0.45"/>`;
    case "diamond":
      return `<path d="M${f(x + 0.5)} ${y}L${x + 1} ${f(y + 0.5)}L${f(x + 0.5)} ${y + 1}L${x} ${f(y + 0.5)}Z"/>`;
    case "classy":
      return `<path d="M${f(x + 0.45)} ${y}H${x + 1}V${f(y + 0.55)}A0.45 0.45 0 0 1 ${f(x + 0.55)} ${y + 1}H${x}V${f(y + 0.45)}A0.45 0.45 0 0 1 ${f(x + 0.45)} ${y}Z"/>`;
    case "fluid": {
      let out = `<circle cx="${f(x + 0.5)}" cy="${f(y + 0.5)}" r="0.5"/>`;
      if (dark(r, c + 1)) out += `<rect x="${f(x + 0.5)}" y="${y}" width="1" height="1"/>`;
      if (dark(r + 1, c)) out += `<rect x="${x}" y="${f(y + 0.5)}" width="1" height="1"/>`;
      return out;
    }
  }
}

function cornerSquare(style: Design["cornerSquare"], x: number, y: number) {
  switch (style) {
    case "square":
      return `<path fill-rule="evenodd" d="M${x} ${y}h7v7h-7z M${x + 1} ${y + 1}v5h5v-5z"/>`;
    case "rounded":
      return `<path fill-rule="evenodd" d="M${x + 2} ${y}h3a2 2 0 0 1 2 2v3a2 2 0 0 1 -2 2h-3a2 2 0 0 1 -2 -2v-3a2 2 0 0 1 2 -2z M${x + 2.2} ${y + 1}a1.2 1.2 0 0 0 -1.2 1.2v2.6a1.2 1.2 0 0 0 1.2 1.2h2.6a1.2 1.2 0 0 0 1.2 -1.2v-2.6a1.2 1.2 0 0 0 -1.2 -1.2z"/>`;
    case "circle":
      return `<path fill-rule="evenodd" d="M${x + 3.5} ${y}a3.5 3.5 0 1 1 0 7a3.5 3.5 0 1 1 0 -7z M${x + 3.5} ${y + 1}a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0 -5z"/>`;
  }
}

function cornerDot(style: Design["cornerDot"], x: number, y: number) {
  switch (style) {
    case "square":
      return `<rect x="${x + 2}" y="${y + 2}" width="3" height="3"/>`;
    case "rounded":
      return `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="0.8"/>`;
    case "dot":
      return `<circle cx="${x + 3.5}" cy="${y + 3.5}" r="1.5"/>`;
  }
}

const escapeXml = (text: string) =>
  text.replace(/[<>&"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

/**
 * Draws a styled QR code as an SVG document. The same markup is the live
 * preview, the SVG download and the source of the PNG, JPG and PDF files.
 */
export function renderQrSvg(
  payload: string,
  design: Design,
  logoDataUrl: string | null,
): { svg: string; width: number; height: number } {
  const logo = design.logoFileId && logoDataUrl ? logoDataUrl : null;
  const { n, dark: rawDark } = matrix(payload, Boolean(logo));
  const size = n + QUIET * 2;
  const logoSize = logo ? Math.round(n * 0.22) : 0;
  const logoStart = (n - logoSize) / 2;
  const hidden = (r: number, c: number) =>
    logo !== null &&
    r >= logoStart - 1 &&
    r < logoStart + logoSize + 1 &&
    c >= logoStart - 1 &&
    c < logoStart + logoSize + 1;
  const dark = (r: number, c: number) =>
    r >= 0 && c >= 0 && r < n && c < n && rawDark(r, c) && !inFinder(r, c, n) && !hidden(r, c);

  const frame = design.frame;
  const pad = frame ? 1.5 : 0;
  const band = frame ? Math.max(5, size * 0.2) : 0;
  const width = size + pad * 2;
  const height = size + pad * 2 + band;
  const ox = pad + QUIET;
  const oy = pad + QUIET;

  const fill = design.gradient ? "url(#qr-fill)" : design.fg;
  let defs = "";
  if (design.gradient) {
    const stops = `<stop offset="0" stop-color="${design.fg}"/><stop offset="1" stop-color="${design.gradient.to}"/>`;
    defs =
      design.gradient.kind === "radial"
        ? `<radialGradient id="qr-fill" gradientUnits="userSpaceOnUse" cx="${f(width / 2)}" cy="${f(pad + size / 2)}" r="${f(size * 0.6)}">${stops}</radialGradient>`
        : `<linearGradient id="qr-fill" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${f(width)}" y2="${f(height)}">${stops}</linearGradient>`;
  }

  let modules = "";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (dark(r, c)) modules += dot(design.dots, ox + c, oy + r, dark, r, c);
    }
  }
  let corners = "";
  for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]] as const) {
    corners += cornerSquare(design.cornerSquare, ox + c, oy + r);
    corners += cornerDot(design.cornerDot, ox + c, oy + r);
  }

  let body = "";
  if (frame) {
    body += `<rect x="0" y="0" width="${f(width)}" height="${f(height)}" rx="2" fill="${fill}"/>`;
    body += `<rect x="${pad}" y="${pad}" width="${size}" height="${size}" rx="1" fill="${design.bg}"/>`;
    if (frame.text) {
      body += `<text x="${f(width / 2)}" y="${f(pad + size + band / 2)}" fill="${design.bg}" font-family="Helvetica, Arial, sans-serif" font-weight="bold" font-size="${f(Math.min(band * 0.5, (width * 1.6) / Math.max(frame.text.length, 8)))}" text-anchor="middle" dominant-baseline="central">${escapeXml(frame.text)}</text>`;
    }
  } else {
    body += `<rect x="0" y="0" width="${size}" height="${size}" fill="${design.bg}"/>`;
  }
  body += `<g fill="${fill}">${modules}${corners}</g>`;
  if (logo) {
    const lx = ox + logoStart;
    const ly = oy + logoStart;
    body += `<image x="${f(lx)}" y="${f(ly)}" width="${logoSize}" height="${logoSize}" preserveAspectRatio="xMidYMid meet" href="${escapeXml(logo)}" xlink:href="${escapeXml(logo)}"/>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${f(width)} ${f(height)}" width="${f(width * 10)}" height="${f(height * 10)}" shape-rendering="geometricPrecision"><defs>${defs}</defs>${body}</svg>`;
  return { svg, width, height };
}
