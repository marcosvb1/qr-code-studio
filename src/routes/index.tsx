import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Pause, Play, Plus, QrCode, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { EmptyState } from "@/client/components/EmptyState";
import { PageHeader } from "@/client/components/PageHeader";
import { StatusBadge } from "@/client/components/StatusBadge";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/client/components/ui/table";
import { TYPE_LABELS } from "@/lib/model";
import type { CodeSummary } from "@/server/codes";
import { deleteCode, getLibrary, setPaused } from "@/serverFunctions/codes";

export const Route = createFileRoute("/")({
  loader: () => getLibrary(),
  head: () => ({ meta: [{ title: "QR codes" }] }),
  component: Library,
});

type SortKey = "name" | "type" | "status" | "scans" | "createdAt";
const PAGE_SIZE = 10;

const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

function Library() {
  const { codes, origin } = Route.useLoaderData();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "createdAt", dir: "desc" });
  const [page, setPage] = useState(0);
  const [deleting, setDeleting] = useState<CodeSummary | null>(null);
  const [pending, setPending] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = q
      ? codes.filter((c) => c.name.toLowerCase().includes(q))
      : codes;
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const x = sort.key === "type" ? TYPE_LABELS[a.type] : a[sort.key];
      const y = sort.key === "type" ? TYPE_LABELS[b.type] : b[sort.key];
      if (typeof x === "number" && typeof y === "number") return (x - y) * dir;
      return String(x).localeCompare(String(y), undefined, { sensitivity: "base" }) * dir;
    });
  }, [codes, query, sort]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const visible = filtered.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);

  function sortBy(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "scans" || key === "createdAt" ? "desc" : "asc" }));
  }

  async function togglePaused(code: CodeSummary) {
    try {
      await setPaused({ data: { id: code.id, paused: code.status !== "Paused" } });
      await router.invalidate();
    } catch {
      toast.error("Couldn't change the code. Try again.");
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setPending(true);
    try {
      await deleteCode({ data: { id: deleting.id } });
      await router.invalidate();
      setDeleting(null);
    } catch {
      toast.error("Couldn't delete the code. Try again.");
    } finally {
      setPending(false);
    }
  }

  const header = (key: SortKey, label: string, className?: string) => (
    <TableHead className={className}>
      <button
        type="button"
        data-testid={`sort-${key}`}
        onClick={() => sortBy(key)}
        className="inline-flex items-center gap-1 hover:text-foreground"
      >
        {label}
        {sort.key === key ? sort.dir === "asc" ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" /> : null}
      </button>
    </TableHead>
  );

  return (
    <AppShell nav={<AppNav />}>
      <PageHeader
        title="QR codes"
        actions={
          <Button data-testid="new-code" render={<Link to="/codes/new" />} nativeButton={false}>
            <Plus /> New code
          </Button>
        }
      />
      {codes.length === 0 ? (
        <EmptyState
          icon={QrCode}
          title="No QR codes yet"
          description="Create one and it will appear here."
          action={
            <Button render={<Link to="/codes/new" />} nativeButton={false}>
              <Plus /> New code
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          <div className="relative max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              data-testid="search"
              aria-label="Search by name"
              placeholder="Search by name"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              className="pl-9"
            />
          </div>
          {filtered.length === 0 ? (
            <EmptyState kind="filtered" title="No codes match your search" />
          ) : (
            <TableCard>
              <Table>
                <TableHeader>
                  <TableRow>
                    {header("name", "Name")}
                    {header("type", "Type", "hidden sm:table-cell")}
                    {header("status", "Status")}
                    {header("scans", "Scans", "text-right")}
                    {header("createdAt", "Created", "hidden md:table-cell")}
                    <TableHead className="w-0">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((code) => (
                    <TableRow key={code.id} data-testid="code-row">
                      <TableCell>
                        <Link to="/codes/$id" params={{ id: code.id }} className="font-medium hover:underline">
                          {code.name}
                        </Link>
                        {code.slug ? (
                          <div className="text-xs text-muted-foreground">
                            {`${origin.replace(/^https?:\/\//, "")}/s/${code.slug}`}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">{TYPE_LABELS[code.type]}</TableCell>
                      <TableCell>
                        <StatusBadge status={code.status} />
                      </TableCell>
                      <TableCell data-testid="scans" className="text-right tabular-nums">
                        {code.type === "wifi" ? "–" : code.scans}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground md:table-cell">
                        {dateFormat.format(new Date(code.createdAt))}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          {code.type !== "wifi" ? (
                            <Button
                              data-testid="toggle-status"
                              variant="ghost"
                              size="icon-sm"
                              aria-label={code.status === "Paused" ? "Resume" : "Pause"}
                              title={code.status === "Paused" ? "Resume" : "Pause"}
                              onClick={() => void togglePaused(code)}
                            >
                              {code.status === "Paused" ? <Play /> : <Pause />}
                            </Button>
                          ) : null}
                          <Button
                            data-testid="delete-code"
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Delete"
                            title="Delete"
                            onClick={() => setDeleting(code)}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {pages > 1 ? (
                <div className="flex items-center justify-between border-t border-border px-4 py-2 text-sm text-muted-foreground">
                  <span>
                    Page {current + 1} of {pages}
                  </span>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>
                      Previous
                    </Button>
                    <Button variant="outline" size="sm" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>
                      Next
                    </Button>
                  </div>
                </div>
              ) : null}
            </TableCard>
          )}
        </div>
      )}
      {deleting ? (
        <ConfirmDialog
          title={`Delete “${deleting.name}”?`}
          confirmLabel="Delete"
          destructive
          pending={pending}
          onConfirm={() => void confirmDelete()}
          onClose={() => setDeleting(null)}
        >
          {deleting.type === "wifi" ? null : "Printed copies stop working and its scan history is deleted."}
        </ConfirmDialog>
      ) : null}
    </AppShell>
  );
}
