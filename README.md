<div align="center">

<img src="public/icons/icon.svg" alt="PDF11 Logo" width="72" height="72" />

# PDF11

**Fast, minimalist, zero-storage PDF suite that runs 100% inside your browser.**

Compress PDFs to an exact KB/MB target, merge, split, convert, organize, watermark, and protect PDFs — without uploading a single byte to any server.

[**Live Demo → pdf11-gilt.vercel.app**](https://pdf11-gilt.vercel.app)

![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![PWA Ready](https://img.shields.io/badge/PWA-Ready-e11d48?style=flat-square)
![Zero Storage](https://img.shields.io/badge/Privacy-Zero_Storage-10b981?style=flat-square)
[![Live](https://img.shields.io/badge/Vercel-Live-000000?style=flat-square&logo=vercel)](https://pdf11-gilt.vercel.app)

</div>

---

## Screenshots

| Light Mode | Dark Mode |
| :---: | :---: |
| ![PDF11 Home — Light Mode](docs/screenshots/home-light.png) | ![PDF11 Home — Dark Mode](docs/screenshots/home-dark.png) |

### Smart PDF Compressor (Target KB/MB)

![Smart PDF Compressor](docs/screenshots/compress.png)

| Protect & Unlock (Dark) | Mobile App Layout |
| :---: | :---: |
| ![Protect & Unlock — Dark Mode](docs/screenshots/protect-dark.png) | <img src="docs/screenshots/home-mobile.png" alt="PDF11 Mobile Layout" width="280" /> |

---

## Tools Included

| Tool | Route | What It Does |
| :--- | :--- | :--- |
| **Smart PDF Compressor** | `/tools/compress` | Presets (`Extreme`, `Recommended`, `Low`) + **exact Target KB/MB** iterative compression, grayscale, metadata stripping, and cancel support. |
| **Image to PDF** | `/tools/image-to-pdf` | Convert JPG, PNG, and WebP images with drag/arrow reorder, page sizes (`A4`, `Letter`, `Fit`), orientation, margins, and optional optimization. |
| **PDF to Image** | `/tools/pdf-to-image` | Render pages to crisp PNG or JPG (`1×`–`3×` scale) and download individually or bundled as a `.zip`. |
| **Merge PDF** | `/tools/merge` | Upload multiple PDFs, preview page counts and thumbnails, reorder, and merge into a single PDF. |
| **Split & Extract** | `/tools/split` | Select pages visually, type custom ranges (`1-3, 5`), or split every page into separate PDFs in a `.zip`. |
| **Organize Pages** | `/tools/organize` | Drag-and-drop reorder, rotate individual or all pages (`90° CW/CCW`), and delete/restore unwanted pages. |
| **Watermark** | `/tools/watermark` | Stamp custom text watermarks (diagonal, center, tiled, top, bottom) and auto-numbered headers/footers with live Page 1 preview. |
| **Protect & Unlock** | `/tools/protect` | Encrypt PDFs with 128-bit RC4 password & permission controls, or decrypt password-protected PDFs locally in the browser. |

---

## Why Zero-Storage ("Give & Take")?

- **100% Client-Side:** All PDF parsing, rasterizing, compression, merging, and encryption execute in browser memory via `pdf-lib`, `pdfjs-dist` (WebAssembly worker), `jszip`, `browser-image-compression`, and `@pdfsmaller/pdf-encrypt-lite`.
- **No Server Uploads:** No database, no S3 bucket, no temporary disk retention.
- **No 4.5 MB Serverless Limit:** Bypasses Vercel's request payload cap completely since files never leave the user's device.
- **Instant File Handoff:** Drop PDFs or images directly on the homepage to route straight into a tool via an in-memory React ref (`FileHandoffProvider`).
- **PWA & App Ready:** Ships with `manifest.json`, offline shell Service Worker (`public/sw.js`), and responsive layout ready for mobile/desktop install or Capacitor/Tauri wrapping.

---

## How Target KB/MB Compression Works

1. Runs a fast lossless structural pass with `pdf-lib` (`useObjectStreams: true`). If it already fits under your target, it returns immediately without rasterizing.
2. Otherwise, opens the PDF with `pdfjs-dist` and walks a DPI scale ladder while caching rendered canvases (bounded by a memory budget).
3. Performs a **binary search over JPEG quality** at each scale to maximize crispness while keeping output size **≤ your target KB/MB**.
4. Gracefully reports if a target is physically smaller than the minimum readable output and still offers the smallest achievable PDF.

---

## Getting Started

```bash
# 1. Clone the repository
git clone https://github.com/josephvincenp2804/PDF11.git
cd PDF11

# 2. Install dependencies (automatically copies pdf.js worker assets to /public)
npm install

# 3. Start local dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Production Build

```bash
npm run build
npm run start
```

`scripts/copy-pdf-worker.mjs` runs automatically during `postinstall` and `prebuild`, copying `pdf.worker.min.mjs`, `cmaps`, `standard_fonts`, and `wasm` from `node_modules/pdfjs-dist` into `public/` so Vercel serves them locally with zero external CDN dependencies.

---

## Deploying to Vercel

1. Import `josephvincenp2804/PDF11` in [Vercel](https://vercel.com/new).
2. Keep the default **Next.js** framework preset — no environment variables or storage add-ons required.
3. Click **Deploy**.

---

## Project Structure

```text
├── app/
│   ├── layout.tsx              # Root shell, fonts, theme & PWA registration
│   ├── page.tsx                # Minimal 8-tile app launcher + global drop bar
│   └── tools/                  # Dedicated routes for all 8 PDF tools
├── components/
│   ├── home/                   # Launcher dashboard
│   ├── layout/                 # Header, brand logo, theme toggle, PWA footer
│   ├── providers/              # Theme & in-memory file handoff context
│   ├── pwa/                    # Service Worker registration
│   ├── tools/                  # Interactive workspace per tool
│   ├── ui/                     # Reusable minimalist UI primitives
│   └── workspace/              # Shared ToolShell, FileDropzone, ResultShell
├── docs/screenshots/           # README screenshots
├── lib/
│   ├── pdf/                    # Modular client-side PDF engine
│   ├── tools-registry.ts       # Tool metadata & routes
│   └── utils.ts                # Formatting, range parser, download helpers
├── public/                     # PWA manifest, icons, sw.js & local pdf.js assets
└── scripts/
    └── copy-pdf-worker.mjs     # Copies pdfjs-dist worker/cmaps/fonts/wasm
```

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack, Cache Components)
- **Language:** TypeScript
- **Styling:** Tailwind CSS 4 + `next-themes` (light/dark)
- **Icons:** Lucide React
- **PDF & Image Engines:** `pdf-lib`, `pdfjs-dist`, `jspdf`, `jszip`, `browser-image-compression`, `@pdfsmaller/pdf-encrypt-lite`
