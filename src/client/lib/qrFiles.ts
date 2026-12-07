import { renderQrSvg } from "@/lib/qr";
import type { Design } from "@/lib/model";

const logoCache = new Map<string, Promise<string | null>>();

/** A member's uploaded logo as a data URL, so it travels inside the SVG. */
export function loadLogo(fileId: string | null): Promise<string | null> {
  if (!fileId) return Promise.resolve(null);
  let pending = logoCache.get(fileId);
  if (!pending) {
    pending = fetch(`/api/files/${fileId}`)
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => (blob ? blobToDataUrl(blob) : null))
      .catch(() => null);
    logoCache.set(fileId, pending);
  }
  return pending;
}

export function rememberLogo(fileId: string, dataUrl: string) {
  logoCache.set(fileId, Promise.resolve(dataUrl));
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function save(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export type DownloadFormat = "png" | "jpg" | "svg" | "pdf";

async function raster(svg: string, width: number, height: number, size: number, type: string) {
  const image = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = Math.round((size * height) / width);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser can't draw images.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Drawing failed"))), type, 0.95),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function vectorPdf(svg: string, width: number, height: number) {
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([import("jspdf"), import("svg2pdf.js")]);
  const pageWidth = 360;
  const pageHeight = (pageWidth * height) / width;
  const doc = new jsPDF({ unit: "pt", format: [pageWidth, pageHeight], orientation: pageHeight > pageWidth ? "portrait" : "landscape" });
  const holder = document.createElement("div");
  holder.style.position = "fixed";
  holder.style.left = "-10000px";
  holder.innerHTML = svg;
  document.body.appendChild(holder);
  try {
    const element = holder.querySelector("svg");
    if (!element) throw new Error("Nothing to draw");
    await svg2pdf(element, doc, { x: 0, y: 0, width: pageWidth, height: pageHeight });
  } finally {
    holder.remove();
  }
  return doc.output("blob");
}

const fileName = (name: string) =>
  name.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "qr-code";

export async function downloadQr(options: {
  name: string;
  payload: string;
  design: Design;
  format: DownloadFormat;
  size: number;
}) {
  const logo = await loadLogo(options.design.logoFileId);
  const { svg, width, height } = renderQrSvg(options.payload, options.design, logo);
  const base = fileName(options.name);
  switch (options.format) {
    case "svg":
      return save(new Blob([svg], { type: "image/svg+xml" }), `${base}.svg`);
    case "png":
      return save(await raster(svg, width, height, options.size, "image/png"), `${base}.png`);
    case "jpg":
      return save(await raster(svg, width, height, options.size, "image/jpeg"), `${base}.jpg`);
    case "pdf":
      return save(await vectorPdf(svg, width, height), `${base}.pdf`);
  }
}

export function saveText(text: string, filename: string, type: string) {
  save(new Blob([text], { type }), filename);
}
