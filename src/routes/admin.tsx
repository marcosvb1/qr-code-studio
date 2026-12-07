import { createFileRoute, useRouter } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { EmptyState } from "@/client/components/EmptyState";
import { PageHeader } from "@/client/components/PageHeader";
import { StatusBadge } from "@/client/components/StatusBadge";
import { Button } from "@/client/components/ui/button";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/client/components/ui/table";
import { TYPE_LABELS } from "@/lib/model";
import { adminSetPaused, getAllCodes } from "@/serverFunctions/admin";

export const Route = createFileRoute("/admin")({
  loader: () => getAllCodes(),
  head: () => ({ meta: [{ title: "All codes" }] }),
  component: AdminPage,
});

function AdminPage() {
  const data = Route.useLoaderData();
  const router = useRouter();

  async function toggle(id: string, paused: boolean) {
    try {
      await adminSetPaused({ data: { id, paused } });
      await router.invalidate();
    } catch {
      toast.error("Couldn't change the code. Try again.");
    }
  }

  return (
    <AppShell nav={<AppNav />}>
      <PageHeader title="All codes" />
      {!data.allowed ? (
        <div data-testid="admin-refused">
          <EmptyState kind="error" icon={ShieldAlert} title="Only admins can open this page" />
        </div>
      ) : data.codes.length === 0 ? (
        <EmptyState title="No codes yet" />
      ) : (
        <TableCard>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="hidden sm:table-cell">Owner</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Scans</TableHead>
                <TableHead className="w-0">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.codes.map((code) => (
                <TableRow key={code.id} data-testid="admin-row">
                  <TableCell>
                    <div className="font-medium">{code.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {TYPE_LABELS[code.type]}
                      {code.slug ? ` · /s/${code.slug}` : ""}
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{code.owner}</TableCell>
                  <TableCell>
                    <StatusBadge status={code.status} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{code.type === "wifi" ? "–" : code.scans}</TableCell>
                  <TableCell>
                    {code.type !== "wifi" ? (
                      <Button data-testid="admin-toggle" variant="outline" size="sm" onClick={() => void toggle(code.id, code.status !== "Paused")}>
                        {code.status === "Paused" ? "Resume" : "Pause"}
                      </Button>
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
      )}
    </AppShell>
  );
}
