import { createFileRoute } from "@tanstack/react-router";
import { scanGet, scanPost } from "@/server/scanner";

// Public (everyapp.config.ts): what a scanner opens.
export const Route = createFileRoute("/s/$slug")({
  server: {
    handlers: {
      GET: ({ request, params }) => scanGet(request, params.slug),
      POST: ({ request, params }) => scanPost(request, params.slug),
    },
  },
});
