import { createFileRoute } from "@tanstack/react-router";
import { BackToCodes } from "@/client/components/BackToCodes";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { CodeEditor } from "@/client/components/CodeEditor";
import { PageHeader } from "@/client/components/PageHeader";
import { getEditor } from "@/serverFunctions/codes";

export const Route = createFileRoute("/codes/new")({
  loader: () => getEditor({ data: { id: null } }),
  head: () => ({ meta: [{ title: "New QR code" }] }),
  component: NewCode,
});

function NewCode() {
  const { origin } = Route.useLoaderData();
  return (
    <AppShell nav={<AppNav />}>
      <PageHeader title="New QR code" backLink={<BackToCodes />} />
      <CodeEditor origin={origin} code={null} file={null} />
    </AppShell>
  );
}
