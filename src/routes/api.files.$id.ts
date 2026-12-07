import { createFileRoute } from "@tanstack/react-router";
import { getEveryAppUser } from "@every-app/sdk/server";
import { env } from "cloudflare:workers";
import { ownFile, serveFile } from "@/server/files";

// Private: a member's own uploads, for the editor's preview and downloads.
export const Route = createFileRoute("/api/files/$id")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const user = await getEveryAppUser(request, env);
        if (!user) return new Response("Not found", { status: 404 });
        const file = await ownFile(user.id, params.id);
        if (!file) return new Response("Not found", { status: 404 });
        return serveFile(file, true);
      },
    },
  },
});
