import { useNavigate } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Contact, FileText, Globe, ImagePlus, Link2, Plus, Upload, Wifi, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Choice } from "@/client/components/Choice";
import { QrPreview } from "@/client/components/QrPreview";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/client/components/ui/card";
import { Checkbox } from "@/client/components/ui/checkbox";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Switch } from "@/client/components/ui/switch";
import { Textarea } from "@/client/components/ui/textarea";
import { blobToDataUrl, rememberLogo } from "@/client/lib/qrFiles";
import {
  ACCEPTED_FILE_TYPES,
  ACCEPTED_LOGO_TYPES,
  DEFAULT_DESIGN,
  emptyContent,
  payloadFor,
  TYPE_LABELS,
  type CodeType,
  type ContentRecord,
  type Design,
} from "@/lib/model";
import { normalizeSlug, type SlugCheck } from "@/lib/slug";
import type { CodeDetail } from "@/server/codes";
import { checkSlug, saveCode } from "@/serverFunctions/codes";

type FileMeta = { id: string; filename: string; size: number; contentType: string };
type Content = ContentRecord;
type LinkItem = { label: string; url: string };

const TYPE_ICONS: Record<CodeType, ReactNode> = {
  website: <Globe />,
  pdf: <FileText />,
  card: <Contact />,
  links: <Link2 />,
  wifi: <Wifi />,
};

const SLUG_MESSAGES: Record<SlugCheck | "checking", string> = {
  checking: "Checking…",
  available: "Available",
  taken: "Already in use",
  invalid: "Use 3–32 lowercase letters, numbers and single hyphens, not at the start or end",
  reserved: "This ending is reserved",
};

async function upload(file: File, kind: "content" | "logo"): Promise<FileMeta> {
  const body = new FormData();
  body.set("file", file);
  body.set("kind", kind);
  const res = await fetch("/api/files", { method: "POST", body });
  const json = (await res.json().catch(() => ({}))) as FileMeta & { error?: string };
  if (!res.ok) throw new Error(json.error ?? "Upload failed. Try again.");
  return json;
}

function TextField({
  label,
  testId,
  value,
  onChange,
  type = "text",
  placeholder,
  multiline,
}: {
  label: string;
  testId: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  multiline?: boolean;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {multiline ? (
        <Textarea id={id} data-testid={testId} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input id={id} data-testid={testId} type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

function ColorField({ label, testId, value, onChange }: { label: string; testId: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <input
        id={id}
        type="color"
        data-testid={testId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="size-9 shrink-0 cursor-pointer rounded-md border border-border bg-card p-0.5"
      />
      <Label htmlFor={id} className="font-normal">
        {label}
      </Label>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

export function CodeEditor({ origin, code, file: initialFile }: { origin: string; code: CodeDetail | null; file: FileMeta | null }) {
  const navigate = useNavigate();
  const editing = code !== null;
  const [type, setType] = useState<CodeType>(code?.type ?? "website");
  const [name, setName] = useState(code?.name ?? "");
  const [contents, setContents] = useState<Partial<Record<CodeType, Content>>>(() =>
    code ? { [code.type]: code.content } : {},
  );
  const content = contents[type] ?? emptyContent(type);
  const [design, setDesign] = useState<Design>(code?.design ?? DEFAULT_DESIGN);
  const [slugMode, setSlugMode] = useState<"random" | "custom">("random");
  const [slug, setSlug] = useState("");
  const [slugState, setSlugState] = useState<SlugCheck | "checking" | null>(null);
  const [file, setFile] = useState<FileMeta | null>(initialFile);
  const [uploading, setUploading] = useState<"content" | "logo" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);

  const setContent = (patch: Content) => setContents((all) => ({ ...all, [type]: { ...content, ...patch } }));
  const patchDesign = (patch: Partial<Design>) => setDesign((d) => ({ ...d, ...patch }));

  useEffect(() => {
    if (slugMode !== "custom" || !slug) {
      setSlugState(null);
      return;
    }
    setSlugState("checking");
    let live = true;
    const timer = setTimeout(() => {
      void checkSlug({ data: { slug } }).then((result) => {
        if (live) setSlugState(result);
      });
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [slug, slugMode]);

  const previewSlug = code?.slug ?? (slugMode === "custom" && slug ? slug : "xxxxxx");
  const payload = payloadFor(type, content, origin, previewSlug);

  async function onUpload(kind: "content" | "logo", picked: File | undefined) {
    if (!picked) return;
    setError(null);
    setUploading(kind);
    try {
      const meta = await upload(picked, kind);
      if (kind === "logo") {
        rememberLogo(meta.id, await blobToDataUrl(picked));
        patchDesign({ logoFileId: meta.id });
      } else {
        setFile(meta);
        setContent({ fileId: meta.id });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Upload failed. Try again.");
    } finally {
      setUploading(null);
    }
  }

  async function onSave() {
    setError(null);
    setSaving(true);
    try {
      const result = await saveCode({
        data: {
          id: code?.id,
          type,
          name,
          slug: !editing && type !== "wifi" && slugMode === "custom" ? slug : null,
          content,
          design,
        },
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      await navigate({ to: "/codes/$id", params: { id: result.value.id } });
    } catch {
      setError("Couldn't save the code. Check the details and try again.");
    } finally {
      setSaving(false);
    }
  }

  const slugBlocked = !editing && type !== "wifi" && slugMode === "custom" && slugState !== "available";
  const links = (content.links as LinkItem[] | undefined) ?? [];
  const setLinks = (next: LinkItem[]) => setContent({ links: next });

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_16rem]">
      <div className="min-w-0 space-y-6">
        {!editing ? (
          <Section title="Type">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(Object.keys(TYPE_LABELS) as CodeType[]).map((t) => (
                <Button
                  key={t}
                  type="button"
                  variant="outline"
                  data-testid={`type-${t}`}
                  aria-pressed={type === t}
                  onClick={() => setType(t)}
                  className="justify-start aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary"
                >
                  {TYPE_ICONS[t]} {TYPE_LABELS[t]}
                </Button>
              ))}
            </div>
          </Section>
        ) : null}

        <Section title="Content">
          <TextField label="Name" testId="code-name" value={name} onChange={setName} placeholder="Only you see this" />
          {type === "website" ? (
            <TextField label="Web address" testId="field-url" type="url" placeholder="https://" value={String(content.url ?? "")} onChange={(url) => setContent({ url })} />
          ) : null}
          {type === "pdf" ? (
            <div className="space-y-1.5">
              <Label>File</Label>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="outline" pending={uploading === "content"} onClick={() => fileInput.current?.click()}>
                  <Upload /> {file ? "Replace file" : "Upload PDF or image"}
                </Button>
                {file ? (
                  <span data-testid="file-name" className="min-w-0 truncate text-sm">
                    {file.filename}
                  </span>
                ) : null}
              </div>
              <input
                ref={fileInput}
                data-testid="file-input"
                type="file"
                accept={ACCEPTED_FILE_TYPES.join(",")}
                className="sr-only"
                onChange={(e) => {
                  void onUpload("content", e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </div>
          ) : null}
          {type === "card" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {(
                [
                  ["name", "Full name", "text"],
                  ["title", "Job title", "text"],
                  ["company", "Company", "text"],
                  ["email", "Email", "email"],
                  ["phone", "Phone", "tel"],
                  ["mobile", "Mobile", "tel"],
                  ["website", "Website", "url"],
                  ["address", "Address", "text"],
                ] as const
              ).map(([key, label, inputType]) => (
                <TextField key={key} label={label} testId={`card-${key}`} type={inputType} value={String(content[key] ?? "")} onChange={(v) => setContent({ [key]: v })} />
              ))}
            </div>
          ) : null}
          {type === "links" ? (
            <>
              <TextField label="Title" testId="list-title" value={String(content.title ?? "")} onChange={(title) => setContent({ title })} />
              <TextField label="Description" testId="list-description" multiline value={String(content.description ?? "")} onChange={(description) => setContent({ description })} />
              <div className="space-y-2">
                <Label>Links</Label>
                {links.map((link, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                    <Input
                      aria-label={`Link ${i + 1} name`}
                      data-testid={`link-label-${i}`}
                      placeholder="Name"
                      value={link.label}
                      onChange={(e) => setLinks(links.map((l, j) => (j === i ? { ...l, label: e.target.value } : l)))}
                      className="sm:w-40"
                    />
                    <Input
                      aria-label={`Link ${i + 1} address`}
                      data-testid={`link-url-${i}`}
                      type="url"
                      placeholder="https://"
                      value={link.url}
                      onChange={(e) => setLinks(links.map((l, j) => (j === i ? { ...l, url: e.target.value } : l)))}
                    />
                    <div className="flex shrink-0">
                      <Button type="button" variant="ghost" size="icon-sm" aria-label="Move up" data-testid={`link-up-${i}`} disabled={i === 0} onClick={() => setLinks(swap(links, i, i - 1))}>
                        <ArrowUp />
                      </Button>
                      <Button type="button" variant="ghost" size="icon-sm" aria-label="Move down" data-testid={`link-down-${i}`} disabled={i === links.length - 1} onClick={() => setLinks(swap(links, i, i + 1))}>
                        <ArrowDown />
                      </Button>
                      <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove link" disabled={links.length === 1} onClick={() => setLinks(links.filter((_, j) => j !== i))}>
                        <X />
                      </Button>
                    </div>
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" data-testid="add-link" disabled={links.length >= 30} onClick={() => setLinks([...links, { label: "", url: "" }])}>
                  <Plus /> Add link
                </Button>
              </div>
            </>
          ) : null}
          {type === "wifi" ? (
            <>
              <TextField label="Network name" testId="wifi-ssid" value={String(content.ssid ?? "")} onChange={(ssid) => setContent({ ssid })} />
              <div className="space-y-1.5">
                <Label>Security</Label>
                <Choice
                  label="Security"
                  testId="wifi-enc"
                  value={content.encryption as "WPA" | "WEP" | "nopass"}
                  options={[
                    { value: "WPA", label: "WPA/WPA2/WPA3" },
                    { value: "WEP", label: "WEP" },
                    { value: "nopass", label: "None" },
                  ]}
                  onChange={(encryption) => setContent({ encryption })}
                />
              </div>
              {content.encryption !== "nopass" ? (
                <TextField label="Password" testId="wifi-password" value={String(content.password ?? "")} onChange={(password) => setContent({ password })} />
              ) : null}
              <Label className="font-normal">
                <Checkbox data-testid="wifi-hidden" checked={Boolean(content.hidden)} onCheckedChange={(hidden) => setContent({ hidden })} />
                Hidden network
              </Label>
            </>
          ) : null}
        </Section>

        {!editing && type !== "wifi" ? (
          <Section title="Short link">
            <Choice
              label="Short link ending"
              testId="slug"
              value={slugMode}
              options={[
                { value: "random", label: "Random" },
                { value: "custom", label: "Custom" },
              ]}
              onChange={setSlugMode}
            />
            {slugMode === "custom" ? (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1">
                  <span className="shrink-0 text-sm text-muted-foreground">{origin.replace(/^https?:\/\//, "")}/s/</span>
                  <Input
                    aria-label="Ending"
                    data-testid="slug"
                    value={slug}
                    maxLength={32}
                    aria-invalid={slugState !== null && slugState !== "available" && slugState !== "checking" ? true : undefined}
                    onChange={(e) => setSlug(normalizeSlug(e.target.value))}
                  />
                </div>
                {slugState ? (
                  <p
                    data-testid="slug-status"
                    data-state={slugState}
                    className={slugState === "available" ? "text-sm text-success" : slugState === "checking" ? "text-sm text-muted-foreground" : "text-sm text-destructive"}
                  >
                    {SLUG_MESSAGES[slugState]}
                  </p>
                ) : null}
              </div>
            ) : null}
          </Section>
        ) : null}

        <Section title="Design">
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            <ColorField label="Code" testId="fg-color" value={design.fg} onChange={(fg) => patchDesign({ fg })} />
            <ColorField label="Background" testId="bg-color" value={design.bg} onChange={(bg) => patchDesign({ bg })} />
          </div>
          <div className="space-y-3">
            <Label className="font-normal">
              <Switch
                data-testid="gradient-toggle"
                checked={design.gradient !== null}
                onCheckedChange={(on) => patchDesign({ gradient: on ? { to: "#2563eb", kind: "linear" } : null })}
              />
              Gradient
            </Label>
            {design.gradient ? (
              <div className="flex flex-wrap items-center gap-4">
                <ColorField label="Second colour" testId="gradient-color" value={design.gradient.to} onChange={(to) => patchDesign({ gradient: { ...design.gradient!, to } })} />
                <Choice
                  label="Gradient shape"
                  testId="gradient-kind"
                  value={design.gradient.kind}
                  options={[
                    { value: "linear", label: "Linear" },
                    { value: "radial", label: "Radial" },
                  ]}
                  onChange={(kind) => patchDesign({ gradient: { ...design.gradient!, kind } })}
                />
              </div>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label>Dots</Label>
            <Choice
              label="Dots"
              testId="dot"
              value={design.dots}
              options={[
                { value: "square", label: "Square" },
                { value: "rounded", label: "Rounded" },
                { value: "dots", label: "Dots" },
                { value: "diamond", label: "Diamond" },
                { value: "classy", label: "Leaf" },
                { value: "fluid", label: "Fluid" },
              ]}
              onChange={(dots) => patchDesign({ dots })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Corner frames</Label>
              <Choice
                label="Corner frames"
                testId="corner-square"
                value={design.cornerSquare}
                options={[
                  { value: "square", label: "Square" },
                  { value: "rounded", label: "Rounded" },
                  { value: "circle", label: "Circle" },
                ]}
                onChange={(cornerSquare) => patchDesign({ cornerSquare })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Corner centres</Label>
              <Choice
                label="Corner centres"
                testId="corner-dot"
                value={design.cornerDot}
                options={[
                  { value: "square", label: "Square" },
                  { value: "rounded", label: "Rounded" },
                  { value: "dot", label: "Dot" },
                ]}
                onChange={(cornerDot) => patchDesign({ cornerDot })}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Logo</Label>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" pending={uploading === "logo"} onClick={() => logoInput.current?.click()}>
                <ImagePlus /> {design.logoFileId ? "Replace logo" : "Add logo"}
              </Button>
              {design.logoFileId ? (
                <Button type="button" variant="ghost" size="sm" data-testid="remove-logo" onClick={() => patchDesign({ logoFileId: null })}>
                  Remove
                </Button>
              ) : null}
            </div>
            <input
              ref={logoInput}
              data-testid="logo-input"
              type="file"
              accept={ACCEPTED_LOGO_TYPES.join(",")}
              className="sr-only"
              onChange={(e) => {
                void onUpload("logo", e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
          <div className="space-y-3">
            <Label className="font-normal">
              <Switch
                data-testid="frame-toggle"
                checked={design.frame !== null}
                onCheckedChange={(on) => patchDesign({ frame: on ? { text: "Scan me" } : null })}
              />
              Frame with a call to action
            </Label>
            {design.frame ? (
              <Input
                aria-label="Call to action"
                data-testid="frame-text"
                maxLength={30}
                value={design.frame.text}
                onChange={(e) => patchDesign({ frame: { text: e.target.value } })}
              />
            ) : null}
          </div>
        </Section>
      </div>

      <div className="space-y-4 md:sticky md:top-0 md:self-start">
        <Card>
          <CardContent className="pt-4">
            <QrPreview payload={payload} design={design} />
          </CardContent>
        </Card>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <Button
          data-testid="save-code"
          className="w-full"
          pending={saving}
          disabled={slugBlocked || uploading !== null || !name.trim()}
          onClick={() => void onSave()}
        >
          {editing ? "Save changes" : "Save code"}
        </Button>
      </div>
    </div>
  );
}

function swap<T>(items: T[], a: number, b: number) {
  const next = [...items];
  [next[a], next[b]] = [next[b]!, next[a]!];
  return next;
}
