import { createFileRoute } from "@tanstack/react-router";
import { scanAsset } from "@/server/scanner";

export const Route = createFileRoute("/s/$slug/contact.vcf")({
  server: {
    handlers: {
      GET: ({ request, params }) => scanAsset(request, params.slug, "vcf"),
    },
  },
});
