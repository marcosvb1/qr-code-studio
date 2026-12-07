import { createFileRoute } from "@tanstack/react-router";
import { getEveryAppUser } from "@every-app/sdk/server";
import { env } from "cloudflare:workers";
import { UserError } from "@/server/codes";
import { uploadFile } from "@/server/files";
import { rememberUser } from "@/server/users";

// Private: the editor uploads PDFs and logos here as multipart form data.
export const Route = createFileRoute("/api/files")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await getEveryAppUser(request, env);
        if (!user) return Response.json({ error: "Sign in first" }, { status: 401 });
        await rememberUser(user);
        const form = await request.formData().catch(() => null);
        const file = form?.get("file");
        const kind = form?.get("kind") === "logo" ? "logo" : "content";
        if (!(file instanceof File)) {
          return Response.json({ error: "Choose a file" }, { status: 400 });
        }
        try {
          return Response.json(await uploadFile(user.id, kind, file), { status: 201 });
        } catch (error) {
          if (error instanceof UserError) {
            return Response.json({ error: error.message }, { status: 400 });
          }
          throw error;
        }
      },
    },
  },
});
