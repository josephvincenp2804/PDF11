import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { FileHandoffProvider } from "@/components/providers/file-handoff-provider";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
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
  title: {
    default: "PDF11 — Fast, Zero-Storage PDF Suite",
    template: "%s | PDF11",
  },
  description:
    "100% client-side PDF toolkit. Compress PDFs to an exact KB/MB target, merge, split, convert, organize, watermark, and protect files privately in your browser.",
  manifest: "/manifest.json",
  applicationName: "PDF11",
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
  keywords: [
    "PDF compressor",
    "compress PDF to 100KB",
    "merge PDF",
    "split PDF",
    "image to PDF",
    "PDF to JPG",
    "private PDF editor",
    "zero storage PDF",
  ],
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
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-background text-foreground selection:bg-rose-500/20 selection:text-rose-900 dark:selection:text-rose-100">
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
