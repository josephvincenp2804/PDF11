"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { BrandLogo } from "./brand-logo";
import { ThemeToggle } from "./theme-toggle";

export function SiteHeader() {
  const pathname = usePathname();
  const isImg = pathname === "/img" || pathname.startsWith("/img/");

  return (
    <header className="sticky top-0 z-40 w-full border-b border-zinc-200/70 bg-white/90 backdrop-blur-md dark:border-zinc-800/70 dark:bg-zinc-950/90">
      <div className="mx-auto flex h-12 max-w-4xl items-center justify-between gap-2 px-4">
        <div className="flex items-center gap-3">
          <Link
            href={isImg ? "/img" : "/"}
            className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
          >
            <BrandLogo mode={isImg ? "img" : "pdf"} />
          </Link>

          <nav
            aria-label="Suite switcher"
            className="flex items-center gap-0.5 rounded-lg border border-zinc-200/80 bg-zinc-100/80 p-0.5 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <Link
              href="/"
              className={cn(
                "rounded-md px-2.5 py-1 text-[11px] font-semibold tracking-tight transition-colors",
                !isImg
                  ? "bg-white text-rose-600 shadow-xs dark:bg-zinc-950 dark:text-rose-400"
                  : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              )}
            >
              PDF
            </Link>
            <Link
              href="/img"
              className={cn(
                "rounded-md px-2.5 py-1 text-[11px] font-semibold tracking-tight transition-colors",
                isImg
                  ? "bg-white text-sky-600 shadow-xs dark:bg-zinc-950 dark:text-sky-400"
                  : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              )}
            >
              IMG
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 text-[11px] font-medium text-zinc-500 sm:inline-flex dark:text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Local
          </span>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
