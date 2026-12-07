# QR Code Studio

Design styled QR codes for websites, files, business cards, link lists and WiFi, change where they point after printing, and see how often they're scanned.

Inspired by https://qr-code-creator.org

Built with [oss.new](https://oss.new) for [EveryApp](https://github.com/every-app/every-app).

## Features

- Design a QR code for a website, a PDF or image, a business card, a link list or a WiFi network, with colours, gradient, dot and corner styles, a logo and a framed call to action.
- Download any saved code as PNG or JPG from 512 to 4096 px, or as SVG or PDF.
- Point codes at a short link on the app's own address, edit what it opens at any time, and manage your codes in a searchable library with pause, resume and delete.
- Limit a code with a start and end time, a scan limit or a password.
- See scans per code or overall for 7, 30 or 90 days by day, hour, place, device, system and browser, and export them as CSV.

Left out: accounts and sign-in, which your Gateway handles; plans and billing; link monitoring emails; extra code types such as social, event or payment; EPS export; bulk creation; public abuse reports; a separate short-link domain.

## Setup

```sh
pnpm install
pnpm dev          # try it locally
pnpm test         # unit tests
pnpm run deploy   # put it on your Gateway
```

Or install the released app with `pnpm everyapp install <repository url>`. There are no secrets or settings to fill in. The app uses a D1 database and an R2 bucket for uploads; R2 has to be enabled once on the Cloudflare account. Members open the app through the Gateway; anyone can open the short links under `/s/`.

The acceptance checks in `checks/` run against a packaged release with the controller's runtime; real deployment was not part of them.

## Limitations

- Short links live at `https://<app address>/s/<ending>`; a custom short domain isn't supported, and moving the app to another address breaks printed codes.
- Country and city come from Cloudflare's network data and show as Unknown when it has none.
- Times of day in statistics are in UTC.
- Uploads are limited to 20 MB for files and 2 MB for logos.
