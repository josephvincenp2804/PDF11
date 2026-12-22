"use client";

import { AlertCircle, Upload } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { cn, formatBytes } from "@/lib/utils";

interface FileDropzoneProps {
  accept: string;
  multiple?: boolean;
  maxSizeMB?: number;
  maxFiles?: number;
  title?: string;
  subtitle?: string;
  acceptLabel?: string;
  compact?: boolean;
  onFiles: (files: File[]) => void;
  className?: string;
}

function matchesAccept(file: File, accept: string): boolean {
  const tokens = accept
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  if (tokens.length === 0) return true;

  const mime = file.type.toLowerCase();
  const ext = file.name.includes(".")
    ? `.${file.name.split(".").pop()!.toLowerCase()}`
    : "";

  return tokens.some((token) => {
    if (token.startsWith(".")) return ext === token;
    if (token.endsWith("/*")) {
      return mime.startsWith(token.slice(0, -1));
    }
    return mime === token;
  });
}

export function FileDropzone({
  accept,
  multiple = false,
  maxSizeMB = 150,
  maxFiles = 50,
  title = "Drop file here",
  subtitle,
  acceptLabel,
  compact = false,
  onFiles,
  className,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validateAndEmit = useCallback(
    (fileList: FileList | File[]) => {
      setError(null);
      const raw = Array.from(fileList);
      if (raw.length === 0) return;

      const accepted: File[] = [];
      let firstErr: string | null = null;

      for (const file of raw) {
        if (!matchesAccept(file, accept)) {
          firstErr ??= `"${file.name}" unsupported format.`;
          continue;
        }
        if (file.size > maxSizeMB * 1024 * 1024) {
          firstErr ??= `"${file.name}" (${formatBytes(file.size)}) exceeds ${maxSizeMB} MB.`;
          continue;
        }
        if (file.size === 0) {
          firstErr ??= `"${file.name}" is empty.`;
          continue;
        }
        accepted.push(file);
      }

      if (firstErr) setError(firstErr);
      if (accepted.length === 0) return;

      onFiles(multiple ? accepted.slice(0, maxFiles) : [accepted[0]]);
    },
    [accept, maxSizeMB, maxFiles, multiple, onFiles]
  );

  return (
    <div className={cn("w-full", className)}>
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!isDragging) setIsDragging(true);
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (!isDragging) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (e.currentTarget.contains(e.relatedTarget as Node)) return;
          setIsDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(false);
          validateAndEmit(e.dataTransfer.files);
        }}
        className={cn(
          "group flex w-full flex-col items-center justify-center rounded-2xl border border-dashed text-center transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400",
          compact ? "px-4 py-7" : "px-6 py-12 sm:py-16",
          isDragging
            ? "border-rose-500 bg-rose-500/[0.04]"
            : "border-zinc-300 bg-white hover:border-zinc-400 hover:bg-zinc-50/60 dark:border-zinc-800 dark:bg-zinc-900/40 dark:hover:border-zinc-700"
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) validateAndEmit(e.target.files);
            e.target.value = "";
          }}
        />

        <div
          className={cn(
            "mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700 transition-transform group-hover:-translate-y-0.5 dark:bg-zinc-800 dark:text-zinc-200",
            isDragging && "bg-rose-500/10 text-rose-600 dark:text-rose-400"
          )}
        >
          <Upload className="h-5 w-5" />
        </div>

        <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
          {isDragging ? "Release to load" : title}
        </p>
        {(acceptLabel || subtitle) && (
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {acceptLabel || subtitle}
          </p>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-2.5 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
