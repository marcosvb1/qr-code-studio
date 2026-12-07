import { defineEveryApp } from "@every-app/sdk";

export default defineEveryApp({
  id: "qr-code-studio",
  name: "QR Code Studio",
  description:
    "Design QR codes, change where they point after printing, and see who scans them.",
  icon: "/icon.svg",
  resources: {
    d1: ["DB"],
    // Uploaded PDFs and logos.
    r2: ["files"],
  },
  public: [
    // Scanners are not members: short links, their hosted pages and files.
    { path: "/s/**", methods: ["GET", "POST"] },
  ],
  // The stylesheet the hosted pages load.
  publicAssets: ["/assets/**"],
});
