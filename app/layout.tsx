import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { FileHandoffProvider } from "@/components/providers/file-handoff-provider";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import {
  buildSuiteJsonLd,
  PDF_KEYWORDS,
  PHOTO_KEYWORDS,
  SITE_URL,
} from "@/lib/seo";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "PDF11 — Free Online PDF Editor, PDF Tools & Photo Tools",
    template: "%s | PDF11",
  },
  description:
    "Free, fast, zero-storage online PDF editor, PDF tools, and photo editor. Compress PDF & photos to exact KB/MB, merge, split, convert, crop, watermark, strip EXIF metadata, and protect files 100% privately in your browser.",
  manifest: "/manifest.json",
  applicationName: "PDF11",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "PDF11 & IMG11",
    title: "PDF11 — Free Online PDF Editor, PDF Tools & Photo Tools",
    description:
      "Fast, private, zero-storage browser tools for PDFs and photos. Compress to exact KB/MB, merge, split, convert, resize, crop, redact, and strip EXIF metadata with zero uploads.",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "PDF11 — Free Online PDF Editor & Photo Tools",
    description:
      "100% browser-side PDF editor, PDF tools & IMG11 photo suite. No uploads, no watermarks, zero storage.",
  },
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-192.png", sizes: "192x192" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "PDF11",
  },
  keywords: [...PDF_KEYWORDS, ...PHOTO_KEYWORDS],
  category: "utilities",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const jsonLd = buildSuiteJsonLd();

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-background text-foreground selection:bg-rose-500/20 selection:text-rose-900 dark:selection:text-rose-100">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <ThemeProvider>
          <FileHandoffProvider>
            <SiteHeader />
            <main className="flex-1">{children}</main>
            <SiteFooter />
            <ServiceWorkerRegister />
          </FileHandoffProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
