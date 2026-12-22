"use client";

import { Upload, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { ToolIcon } from "@/components/layout/tool-icon";
import { useFileHandoff } from "@/components/providers/file-handoff-provider";
import { TOOLS, type ToolDefinition } from "@/lib/tools-registry";
import { cn, formatBytes } from "@/lib/utils";

function classifyFiles(files: File[]): "pdf" | "image" | "mixed" | "invalid" {
  let hasPdf = false;
  let hasImage = false;
  for (const f of files) {
    const lower = f.name.toLowerCase();
    if (f.type === "application/pdf" || lower.endsWith(".pdf")) hasPdf = true;
    else if (
      f.type.startsWith("image/") ||
      /\.(jpe?g|png|webp)$/.test(lower)
    )
      hasImage = true;
    else return "invalid";
  }
  if (hasPdf && hasImage) return "mixed";
  if (hasPdf) return "pdf";
  if (hasImage) return "image";
  return "invalid";
}

export function DashboardClient() {
  const router = useRouter();
  const { setHandoff } = useFileHandoff();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [droppedFiles, setDroppedFiles] = useState<File[] | null>(null);
  const [dropError, setDropError] = useState<string | null>(null);

  const matchingQuickTools = useMemo<ToolDefinition[]>(() => {
    if (!droppedFiles || droppedFiles.length === 0) return [];
    const kind = classifyFiles(droppedFiles);
    if (kind === "image") return TOOLS.filter((t) => t.id === "image-to-pdf");
    if (kind === "pdf") {
      if (droppedFiles.length > 1) return TOOLS.filter((t) => t.id === "merge");
      return TOOLS.filter((t) => t.accept !== "image");
    }
    return [];
  }, [droppedFiles]);

  const handleIncomingFiles = (fileList: FileList | File[]) => {
    setDropError(null);
    const arr = Array.from(fileList);
    if (arr.length === 0) return;

    const kind = classifyFiles(arr);
    if (kind === "invalid" || kind === "mixed") {
      setDropError("Drop PDFs or images.");
      return;
    }

    if (kind === "image") {
      setHandoff("image-to-pdf", arr);
      router.push("/tools/image-to-pdf");
      return;
    }
    if (kind === "pdf" && arr.length > 1) {
      setHandoff("merge", arr);
      router.push("/tools/merge");
      return;
    }

    setDroppedFiles(arr);
  };

  const launchTool = (tool: ToolDefinition) => {
    if (!droppedFiles) return;
    setHandoff(tool.id, droppedFiles);
    setDroppedFiles(null);
    router.push(tool.href);
  };

  return (
    <div
      className="relative mx-auto flex min-h-[calc(100dvh-3rem)] max-w-4xl flex-col justify-center px-4 py-8 sm:py-10"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        handleIncomingFiles(e.dataTransfer.files);
      }}
    >
      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 backdrop-blur-xs">
          <div className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-rose-500 bg-white px-8 py-5 shadow-xl dark:bg-zinc-900">
            <Upload className="h-6 w-6 text-rose-500" />
            <span className="text-sm font-semibold">Drop to open</span>
          </div>
        </div>
      )}

      {/* Minimal Quick Drop Bar */}
      <div className="mb-5">
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf,image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) handleIncomingFiles(e.target.files);
            e.target.value = "";
          }}
        />

        {!droppedFiles ? (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-dashed border-zinc-300 bg-white px-4 py-3.5 text-sm font-medium text-zinc-700 transition-colors hover:border-rose-500/60 hover:bg-rose-500/[0.02] hover:text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900/50 dark:text-zinc-300 dark:hover:border-rose-500/60 dark:hover:text-zinc-50 cursor-pointer"
          >
            <Upload className="h-4 w-4 text-zinc-500" />
            <span>Drop PDF or images</span>
          </button>
        ) : (
          <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between gap-2 pb-2.5">
              <div className="min-w-0 flex items-center gap-2">
                <span className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {droppedFiles[0].name}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                  {formatBytes(droppedFiles[0].size)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDroppedFiles(null)}
                className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                aria-label="Clear file"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {matchingQuickTools.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => launchTool(tool)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-900 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <ToolIcon id={tool.id} className={cn("h-3.5 w-3.5", tool.accentClass)} />
                  {tool.shortTitle}
                </button>
              ))}
            </div>
          </div>
        )}

        {dropError && (
          <p className="mt-2 text-center text-xs text-red-600 dark:text-red-400">
            {dropError}
          </p>
        )}
      </div>

      {/* Minimal App-Style 8-Tile Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {TOOLS.map((tool) => (
          <Link
            key={tool.id}
            href={tool.href}
            className="group relative flex flex-col items-center justify-center gap-3 rounded-2xl border border-zinc-200/80 bg-white px-3 py-6 text-center transition-all hover:border-zinc-300 hover:bg-zinc-50/70 active:scale-[0.98] dark:border-zinc-800/80 dark:bg-zinc-900/50 dark:hover:border-zinc-700 dark:hover:bg-zinc-900"
          >
            {tool.id === "compress" && (
              <span className="absolute right-2.5 top-2.5 rounded-full bg-rose-500/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-rose-600 dark:text-rose-400">
                KB
              </span>
            )}
            <span
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-xl ring-1 ring-inset transition-transform group-hover:scale-105",
                tool.iconBgClass
              )}
            >
              <ToolIcon id={tool.id} className="h-5 w-5" />
            </span>
            <span className="text-[13px] font-medium tracking-tight text-zinc-900 dark:text-zinc-100">
              {tool.shortTitle}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
