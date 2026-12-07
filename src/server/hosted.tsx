import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { Download, ExternalLink, FileText, Globe, Mail, MapPin, Phone, Smartphone, UserPlus } from "lucide-react";
import appCss from "@/client/styles/app.css?url";
import { buttonVariants } from "@/client/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/client/components/ui/card";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import type { CardContent as BusinessCard, LinksContent } from "@/lib/model";

/** Public pages scanners see. Plain server-rendered HTML with the app's stylesheet. */
function Document({ title, children, script, unlock }: { title: string; children: ReactNode; script?: string; unlock?: string }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        <title>{title}</title>
        <link rel="stylesheet" href={appCss} />
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
      </head>
      <body className="bg-background text-foreground">
        <main data-unlock={unlock} className="mx-auto w-full max-w-md space-y-6 px-4 py-10">
          {children}
        </main>
        {script ? <script dangerouslySetInnerHTML={{ __html: script }} /> : null}
      </body>
    </html>
  );
}

export function html(node: ReactNode, status = 200) {
  return new Response(`<!doctype html>${renderToString(node)}`, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    },
  });
}

function Notice({ testId, title, children }: { testId: string; title: string; children?: ReactNode }) {
  return (
    <Card data-testid={testId}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {children ? <CardDescription>{children}</CardDescription> : null}
      </CardHeader>
    </Card>
  );
}

export function inactivePage(status: 404 | 410) {
  return html(
    <Document title="Not active">
      <Notice testId="inactive" title="This QR code isn't active" />
    </Document>,
    status,
  );
}

export function notYetPage(startsAt: string) {
  const when = new Date(startsAt).toUTCString().replace(":00 GMT", " UTC");
  return html(
    <Document title="Not active yet">
      <Notice testId="not-yet" title="This QR code isn't active yet">
        It opens {when}.
      </Notice>
    </Document>,
    403,
  );
}

const SIX_HOURS = 6 * 60 * 60 * 1000;

/** Sends a remembered unlock back with the request, so the form is skipped. */
function rememberedScript(slug: string) {
  return `try{var k="unlock:${slug}",v=JSON.parse(localStorage.getItem(k)||"null");if(v&&v.e>Date.now()&&location.search.indexOf("t=")<0){location.replace(location.pathname+"?t="+encodeURIComponent(v.t))}}catch(e){}`;
}

function rememberScript(slug: string, token: string, then?: string) {
  const go = then ? `location.replace(${JSON.stringify(then).replace(/</g, "\\u003c")});` : "";
  return `try{localStorage.setItem("unlock:${slug}",JSON.stringify({t:"${token}",e:Date.now()+${SIX_HOURS - 60_000}}))}catch(e){}${go}`;
}

export function passwordPage(slug: string, wrong: boolean) {
  return html(
    <Document title="Password required" script={rememberedScript(slug)}>
      <Card>
        <CardHeader>
          <CardTitle>Enter the password</CardTitle>
        </CardHeader>
        <CardContent>
          <form method="post" action={`/s/${slug}`} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" type="password" required autoFocus autoComplete="off" aria-invalid={wrong || undefined} />
              {wrong ? (
                <p data-testid="password-error" className="text-sm text-destructive">
                  Wrong password.
                </p>
              ) : null}
            </div>
            <button type="submit" className={buttonVariants({ className: "w-full" })}>
              Open
            </button>
          </form>
        </CardContent>
      </Card>
    </Document>,
    401,
  );
}

export function unlockedRedirect(slug: string, token: string, url: string) {
  return html(
    <Document title="Opening" script={rememberScript(slug, token, url)} unlock={token}>
      <Card>
        <CardHeader>
          <CardTitle>Opening the link</CardTitle>
        </CardHeader>
        <CardContent>
          <a href={url} rel="noopener noreferrer" className={buttonVariants({ className: "w-full" })}>
            Continue
          </a>
        </CardContent>
      </Card>
    </Document>,
  );
}

const withToken = (path: string, token: string | null, extra?: string) => {
  const params = new URLSearchParams();
  if (token) params.set("t", token);
  if (extra) params.set(extra, "1");
  const query = params.toString();
  return query ? `${path}?${query}` : path;
};

function remember(slug: string, token: string | null, fresh: boolean) {
  return fresh && token ? rememberScript(slug, token) : undefined;
}

export function filePage(slug: string, file: { filename: string; size: number; contentType: string }, token: string | null, fresh: boolean) {
  const kb = file.size / 1024;
  const size = kb > 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`;
  return html(
    <Document title={file.filename} script={remember(slug, token, fresh)} unlock={fresh ? (token ?? undefined) : undefined}>
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <FileText className="size-8 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0">
              <CardTitle className="truncate">{file.filename}</CardTitle>
              <CardDescription>{size}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-2">
          <a href={withToken(`/s/${slug}/file`, token)} className={buttonVariants({ className: "w-full" })}>
            <ExternalLink aria-hidden /> Open
          </a>
          <a href={withToken(`/s/${slug}/file`, token, "download")} className={buttonVariants({ variant: "outline", className: "w-full" })}>
            <Download aria-hidden /> Download
          </a>
        </CardContent>
      </Card>
    </Document>,
  );
}

export function cardPage(slug: string, card: BusinessCard, token: string | null, fresh: boolean) {
  const rows: { icon: ReactNode; label: string; href?: string }[] = [];
  if (card.phone) rows.push({ icon: <Phone aria-hidden />, label: card.phone, href: `tel:${card.phone.replace(/[^\d+]/g, "")}` });
  if (card.mobile) rows.push({ icon: <Smartphone aria-hidden />, label: card.mobile, href: `tel:${card.mobile.replace(/[^\d+]/g, "")}` });
  if (card.email) rows.push({ icon: <Mail aria-hidden />, label: card.email, href: `mailto:${card.email}` });
  if (card.website) rows.push({ icon: <Globe aria-hidden />, label: card.website.replace(/^https?:\/\//, ""), href: card.website });
  if (card.address) rows.push({ icon: <MapPin aria-hidden />, label: card.address });
  const role = [card.title, card.company].filter(Boolean).join(" · ");
  return html(
    <Document title={card.name} script={remember(slug, token, fresh)} unlock={fresh ? (token ?? undefined) : undefined}>
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{card.name}</CardTitle>
          {role ? <CardDescription>{role}</CardDescription> : null}
        </CardHeader>
        <CardContent className="space-y-4">
          <ul className="space-y-3 text-sm">
            {rows.map((row) => (
              <li key={row.label} className="flex items-center gap-3 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground">
                {row.icon}
                {row.href ? (
                  <a href={row.href} rel="noopener noreferrer" className="min-w-0 truncate text-primary hover:underline">
                    {row.label}
                  </a>
                ) : (
                  <span className="min-w-0">{row.label}</span>
                )}
              </li>
            ))}
          </ul>
          <a href={withToken(`/s/${slug}/contact.vcf`, token)} className={buttonVariants({ className: "w-full" })}>
            <UserPlus aria-hidden /> Save contact
          </a>
        </CardContent>
      </Card>
    </Document>,
  );
}

export function linksPage(slug: string, list: LinksContent, token: string | null, fresh: boolean) {
  return html(
    <Document title={list.title} script={remember(slug, token, fresh)} unlock={fresh ? (token ?? undefined) : undefined}>
      <header className="space-y-1 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">{list.title}</h1>
        {list.description ? <p className="text-sm text-muted-foreground">{list.description}</p> : null}
      </header>
      <nav className="grid gap-3">
        {list.links.map((link, index) => (
          <a
            key={`${index}-${link.url}`}
            href={link.url}
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline", size: "lg", className: "w-full" })}
          >
            {link.label}
          </a>
        ))}
      </nav>
    </Document>,
  );
}

const vcfText = (value: string) => value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");

export function vcard(card: BusinessCard) {
  const [first, ...rest] = card.name.split(" ").reverse();
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${vcfText(first ?? "")};${vcfText(rest.reverse().join(" "))};;;`,
    `FN:${vcfText(card.name)}`,
    card.company && `ORG:${vcfText(card.company)}`,
    card.title && `TITLE:${vcfText(card.title)}`,
    card.phone && `TEL;TYPE=WORK,VOICE:${vcfText(card.phone)}`,
    card.mobile && `TEL;TYPE=CELL:${vcfText(card.mobile)}`,
    card.email && `EMAIL;TYPE=INTERNET:${vcfText(card.email)}`,
    card.website && `URL:${vcfText(card.website)}`,
    card.address && `ADR;TYPE=WORK:;;${vcfText(card.address)};;;;`,
    "END:VCARD",
  ].filter(Boolean);
  const filename = card.name.replace(/[^A-Za-z0-9 _-]/g, "").trim() || "contact";
  return new Response(lines.join("\r\n") + "\r\n", {
    headers: {
      "content-type": "text/vcard; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}.vcf"`,
      "cache-control": "no-store",
    },
  });
}
