import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { CodeEditor } from "@/client/components/CodeEditor";
import { NotFoundCard } from "@/client/components/NotFoundCard";
import { PageHeader } from "@/client/components/PageHeader";
import { getEditor } from "@/serverFunctions/codes";

export const Route = createFileRoute("/codes/$id/edit")({
  loader: ({ params }) => getEditor({ data: { id: params.id } }),
  head: ({ loaderData }) => ({ meta: [{ title: loaderData?.code ? `Edit ${loaderData.code.name}` : "Not found" }] }),
  component: EditCode,
});

function EditCode() {
  const { origin, code, file } = Route.useLoaderData();
  const { id } = Route.useParams();
  return (
    <AppShell nav={<AppNav />}>
      {code ? (
        <>
          <PageHeader
            title={`Edit ${code.name}`}
            backLink={
              <Link to="/codes/$id" params={{ id }} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                <ChevronLeft className="size-4" aria-hidden /> {code.name}
              </Link>
            }
          />
          <CodeEditor key={code.updatedAt} origin={origin} code={code} file={file} />
        </>
      ) : (
        <NotFoundCard />
      )}
    </AppShell>
  );
}
