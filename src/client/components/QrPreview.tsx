import { useEffect, useMemo, useState } from "react";
import { cn } from "cn";
import { renderQrSvg } from "@/lib/qr";
import type { Design } from "@/lib/model";
import { loadLogo } from "@/client/lib/qrFiles";

/** The styled code, drawn from the same SVG the downloads use. */
export function QrPreview({ payload, design, className }: { payload: string; design: Design; className?: string }) {
  const [logo, setLogo] = useState<{ id: string; url: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    const id = design.logoFileId;
    if (!id) return;
    void loadLogo(id).then((url) => {
      if (live) setLogo({ id, url });
    });
    return () => {
      live = false;
    };
  }, [design.logoFileId]);
  const logoUrl = logo && logo.id === design.logoFileId ? logo.url : null;
  const svg = useMemo(() => renderQrSvg(payload, design, logoUrl).svg, [payload, design, logoUrl]);
  return (
    <div
      data-testid="qr-preview"
      data-payload={payload}
      data-dots={design.dots}
      data-corners={`${design.cornerSquare}/${design.cornerDot}`}
      className={cn("mx-auto w-full max-w-72 [&>svg]:h-auto [&>svg]:w-full", className)}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
