import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { BarChart3, Download, Lock, Pencil } from "lucide-react";
import { useState } from "react";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { BackToCodes } from "@/client/components/BackToCodes";
import { Choice } from "@/client/components/Choice";
import { CopyButton } from "@/client/components/CopyButton";
import { NotFoundCard } from "@/client/components/NotFoundCard";
import { PageHeader } from "@/client/components/PageHeader";
import { QrPreview } from "@/client/components/QrPreview";
import { StatusBadge } from "@/client/components/StatusBadge";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { Card, CardContent } from "@/client/components/ui/card";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/client/components/ui/tabs";
import { downloadQr, type DownloadFormat } from "@/client/lib/qrFiles";
import { payloadFor, TYPE_LABELS } from "@/lib/model";
import type { CodeDetail } from "@/server/codes";
import { getEditor, saveRules } from "@/serverFunctions/codes";

export const Route = createFileRoute("/codes/$id/")({
  loader: ({ params }) => getEditor({ data: { id: params.id } }),
  head: ({ loaderData }) => ({ meta: [{ title: loaderData?.code?.name ?? "Not found" }] }),
  component: CodeDetailPage,
});

function CodeDetailPage() {
  const { origin, code } = Route.useLoaderData();
  if (!code) {
    return (
      <AppShell nav={<AppNav />}>
        <NotFoundCard />
      </AppShell>
    );
  }
  const payload = payloadFor(code.type, code.content, origin, code.slug);
  const dynamic = code.type !== "wifi";
  return (
    <AppShell nav={<AppNav />}>
      <PageHeader
        backLink={<BackToCodes />}
        title={code.name}
        description={
          <span className="inline-flex items-center gap-2">
            {TYPE_LABELS[code.type]} <StatusBadge status={code.status} />
          </span>
        }
        actions={
          <>
            {dynamic ? (
              <Button
                variant="outline"
                data-testid="tab-stats"
                render={<Link to="/stats" search={{ code: code.id, days: 30 }} />}
                nativeButton={false}
              >
                <BarChart3 /> Statistics
              </Button>
            ) : null}
            <Button variant="outline" render={<Link to="/codes/$id/edit" params={{ id: code.id }} />} nativeButton={false}>
              <Pencil /> Edit
            </Button>
          </>
        }
      />
      <div data-testid="code-detail" className="grid gap-6 md:grid-cols-[16rem_minmax(0,1fr)]">
        <div className="space-y-3">
          <Card>
            <CardContent className="pt-4">
              <QrPreview payload={payload} design={code.design} />
            </CardContent>
          </Card>
          {code.slug ? (
            <div className="flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-1.5">
              <span data-testid="short-link" className="min-w-0 flex-1 truncate text-sm">
                {payload.replace(/^https?:\/\//, "")}
              </span>
              <CopyButton value={payload} size="icon-sm" label="Copy short link" successMessage="Short link copied" />
            </div>
          ) : null}
          {code.type === "website" ? (
            <p className="truncate text-sm text-muted-foreground">Opens {String(code.content.url)}</p>
          ) : null}
        </div>
        {dynamic ? (
          <Tabs defaultValue="download">
            <TabsList>
              <TabsTrigger value="download" data-testid="tab-download">
                Download
              </TabsTrigger>
              <TabsTrigger value="rules" data-testid="tab-rules">
                Access rules
              </TabsTrigger>
            </TabsList>
            <TabsContent value="download" className="pt-4">
              <DownloadPanel code={code} payload={payload} />
            </TabsContent>
            <TabsContent value="rules" className="pt-4">
              <RulesPanel code={code} />
            </TabsContent>
          </Tabs>
        ) : (
          <DownloadPanel code={code} payload={payload} />
        )}
      </div>
    </AppShell>
  );
}

function DownloadPanel({ code, payload }: { code: CodeDetail; payload: string }) {
  const [format, setFormat] = useState<DownloadFormat>("png");
  const [size, setSize] = useState("2048");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const raster = format === "png" || format === "jpg";
  const px = Number(size);
  const sizeOk = !raster || (Number.isInteger(px) && px >= 512 && px <= 4096);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      await downloadQr({ name: code.name, payload, design: code.design, format, size: px });
    } catch {
      setError("The file couldn't be made. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-4 pt-4">
        <div className="space-y-1.5">
          <Label>Format</Label>
          <Choice
            label="Format"
            testId="format"
            value={format}
            options={[
              { value: "png", label: "PNG" },
              { value: "jpg", label: "JPG" },
              { value: "svg", label: "SVG" },
              { value: "pdf", label: "PDF" },
            ]}
            onChange={setFormat}
          />
        </div>
        {raster ? (
          <div className="space-y-1.5">
            <Label htmlFor="download-size">Width</Label>
            <div className="flex items-center gap-2">
              <Input
                id="download-size"
                data-testid="download-size"
                type="number"
                min={512}
                max={4096}
                step={1}
                value={size}
                aria-invalid={!sizeOk || undefined}
                onChange={(e) => setSize(e.target.value)}
                className="w-28"
              />
              <span className="text-sm text-muted-foreground">px, 512 to 4096</span>
            </div>
          </div>
        ) : null}
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <Button data-testid="download" pending={busy} disabled={!sizeOk} onClick={() => void run()}>
          <Download /> Download {format.toUpperCase()}
        </Button>
      </CardContent>
    </Card>
  );
}

const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null);

function RulesPanel({ code }: { code: CodeDetail }) {
  const router = useRouter();
  const [startsAt, setStartsAt] = useState(toLocalInput(code.startsAt));
  const [endsAt, setEndsAt] = useState(toLocalInput(code.endsAt));
  const [limit, setLimit] = useState(code.scanLimit === null ? "" : String(code.scanLimit));
  const [password, setPassword] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const edit = (set: (value: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    set(e.target.value);
    setSaved(false);
  };

  async function save(passwordChange?: string | null) {
    setSaved(false);
    setError(null);
    const scanLimit = limit.trim() === "" ? null : Number(limit);
    if (scanLimit !== null && (!Number.isInteger(scanLimit) || scanLimit < 1)) {
      setError("The scan limit must be a whole number above 0.");
      return;
    }
    setBusy(true);
    try {
      const result = await saveRules({
        data: { id: code.id, startsAt: fromLocalInput(startsAt), endsAt: fromLocalInput(endsAt), scanLimit, password: passwordChange },
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setPassword("");
      await router.invalidate();
      setSaved(true);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "";
      setError(message.includes("after the start") ? "The end must come after the start." : message.includes("4 characters") ? "Use at least 4 characters for the password." : "Couldn't save the rules. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-5 pt-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="rule-start">Opens</Label>
            <Input id="rule-start" data-testid="rule-start" type="datetime-local" value={startsAt} onChange={edit(setStartsAt)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rule-end">Closes</Label>
            <Input id="rule-end" data-testid="rule-end" type="datetime-local" value={endsAt} onChange={edit(setEndsAt)} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rule-limit">Scan limit</Label>
          <div className="flex items-center gap-2">
            <Input id="rule-limit" data-testid="rule-limit" type="number" min={1} step={1} value={limit} onChange={edit(setLimit)} className="w-32" />
            <span className="text-sm text-muted-foreground">{code.scans} counted so far</span>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rule-password">{code.hasPassword ? "New password" : "Password"}</Label>
          {code.hasPassword ? (
            <div data-testid="password-set" className="flex items-center gap-2 text-sm">
              <Lock className="size-4 text-muted-foreground" aria-hidden /> Password set
              <Button variant="ghost" size="sm" data-testid="remove-password" disabled={busy} onClick={() => void save(null)}>
                Remove
              </Button>
            </div>
          ) : null}
          <Input id="rule-password" data-testid="rule-password" type="password" autoComplete="new-password" value={password} onChange={edit(setPassword)} className="max-w-xs" />
        </div>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <div className="flex items-center gap-3">
          <Button data-testid="save-rules" pending={busy} onClick={() => void save(password ? password : undefined)}>
            Save rules
          </Button>
          {saved ? (
            <span data-testid="rules-saved" className="text-sm text-success">
              Saved
            </span>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
