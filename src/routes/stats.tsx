import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { FileDown, TrendingDown, TrendingUp } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { BackToCodes } from "@/client/components/BackToCodes";
import { NotFoundCard } from "@/client/components/NotFoundCard";
import { PageHeader } from "@/client/components/PageHeader";
import { Choice } from "@/client/components/Choice";
import { Button } from "@/client/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/client/components/ui/card";
import { saveText } from "@/client/lib/qrFiles";
import type { Stats } from "@/server/scans";
import { exportScans, getStatsPage } from "@/serverFunctions/stats";

const search = z.object({
  code: z.string().optional().catch(undefined),
  days: z.union([z.literal(7), z.literal(30), z.literal(90)]).catch(30).default(30),
});

export const Route = createFileRoute("/stats")({
  validateSearch: search,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getStatsPage({ data: { codeId: deps.code ?? null, days: deps.days } }),
  head: () => ({ meta: [{ title: "Statistics" }] }),
  component: StatsPage,
});

const number = new Intl.NumberFormat("en");

function StatsPage() {
  const data = Route.useLoaderData();
  const { code, days } = Route.useSearch();
  const navigate = useNavigate({ from: "/stats" });
  const [exporting, setExporting] = useState(false);

  if (data.missing) {
    return (
      <AppShell nav={<AppNav />}>
        <NotFoundCard />
      </AppShell>
    );
  }
  const { stats } = data;

  async function exportCsv() {
    setExporting(true);
    try {
      const csv = await exportScans({ data: { codeId: code ?? null, days } });
      saveText(csv, `scans-${data.code?.slug ?? "all"}-${days}d.csv`, "text/csv");
    } finally {
      setExporting(false);
    }
  }

  return (
    <AppShell nav={<AppNav />}>
      <PageHeader
        backLink={data.code ? <BackToCodes /> : undefined}
        title={data.code ? data.code.name : "Statistics"}
        description={data.code ? `Scans of /s/${data.code.slug}` : "Scans of all your codes"}
        actions={
          <>
            <Choice
              label="Period"
              testId="range"
              value={String(days) as "7" | "30" | "90"}
              options={[
                { value: "7", label: "7 days" },
                { value: "30", label: "30 days" },
                { value: "90", label: "90 days" },
              ]}
              onChange={(value) => void navigate({ search: { code, days: Number(value) as 7 | 30 | 90 } })}
            />
            <Button variant="outline" size="sm" data-testid="export-csv" pending={exporting} onClick={() => void exportCsv()}>
              <FileDown /> CSV
            </Button>
          </>
        }
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <Metric label="Scans" testId="stat-total" value={number.format(stats.total)} />
        <Metric label="Unique scanners" testId="stat-unique" value={number.format(stats.unique)} />
        <Card size="sm">
          <CardHeader>
            <span className="text-sm text-muted-foreground">Previous {days} days</span>
          </CardHeader>
          <CardContent data-testid="stat-trend" className="flex items-center gap-2 text-2xl font-semibold tabular-nums">
            <Trend stats={stats} />
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Scans by day</CardTitle>
        </CardHeader>
        <CardContent>
          <Bars testId="chart-days" items={stats.byDay.map((d) => ({ key: d.day, value: d.value, title: `${d.day}: ${d.value}` }))} attr="data-day" />
          <div className="mt-1 flex justify-between text-xs text-muted-foreground">
            <span>{stats.byDay[0]?.day}</span>
            <span>{stats.byDay.at(-1)?.day}</span>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Time of day (UTC)</CardTitle>
        </CardHeader>
        <CardContent>
          <Bars testId="chart-hours" items={stats.byHour.map((h) => ({ key: String(h.hour), value: h.value, title: `${h.hour}:00: ${h.value}` }))} attr="data-hour" />
          <div className="mt-1 flex justify-between text-xs text-muted-foreground">
            <span>0:00</span>
            <span>12:00</span>
            <span>23:00</span>
          </div>
        </CardContent>
      </Card>
      <div className="grid gap-3 sm:grid-cols-2">
        <Breakdown title="Countries" testId="breakdown-countries" items={stats.countries} />
        <Breakdown title="Cities" testId="breakdown-cities" items={stats.cities} />
        <Breakdown title="Devices" testId="breakdown-devices" items={stats.devices} />
        <Breakdown title="Systems" testId="breakdown-os" items={stats.systems} />
        <Breakdown title="Browsers" testId="breakdown-browsers" items={stats.browsers} />
      </div>
    </AppShell>
  );
}

function Metric({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <Card size="sm">
      <CardHeader>
        <span className="text-sm text-muted-foreground">{label}</span>
      </CardHeader>
      <CardContent>
        <span data-testid={testId} className="text-2xl font-semibold tabular-nums">
          {value}
        </span>
      </CardContent>
    </Card>
  );
}

function Trend({ stats }: { stats: Stats }) {
  if (stats.trend === null) {
    return <span className="text-muted-foreground">{stats.total > 0 ? "New" : "–"}</span>;
  }
  const up = stats.trend >= 0;
  return (
    <span className={up ? "inline-flex items-center gap-1 text-success" : "inline-flex items-center gap-1 text-destructive"}>
      {up ? <TrendingUp className="size-5" /> : <TrendingDown className="size-5" />}
      {up ? "+" : ""}
      {stats.trend}%
    </span>
  );
}

function Bars({ items, testId, attr }: { items: { key: string; value: number; title: string }[]; testId: string; attr: "data-day" | "data-hour" }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div data-testid={testId} className="flex h-32 items-end gap-px">
      {items.map((item) => (
        <div key={item.key} {...{ [attr]: item.key }} title={item.title} className="flex h-full flex-1 items-end">
          <div
            className={item.value ? "w-full rounded-t-sm bg-primary" : "w-full rounded-t-sm bg-muted"}
            style={{ height: item.value ? `${Math.max(4, (item.value / max) * 100)}%` : "2px" }}
          />
        </div>
      ))}
    </div>
  );
}

function Breakdown({ title, items, testId }: { title: string; items: { label: string; value: number }[]; testId: string }) {
  const total = items.reduce((sum, i) => sum + i.value, 0);
  return (
    <Card size="sm" data-testid={testId}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No scans in this period.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {items.map((item) => (
              <li key={item.label} className="space-y-1">
                <div className="flex justify-between gap-2">
                  <span className="truncate">{item.label}</span>
                  <span className="tabular-nums text-muted-foreground">{item.value}</span>
                </div>
                <div className="h-1.5 rounded-full bg-muted">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${(item.value / total) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
