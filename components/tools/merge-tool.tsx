"use client";

import {
  ArrowDown,
  ArrowUp,
  Download,
  Files,
  FileText,
  GripVertical,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { useHandoffEffect } from "@/components/providers/file-handoff-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FileDropzone } from "@/components/workspace/file-dropzone";
import {
  ErrorAlert,
  ProcessingCard,
  ResultShell,
  ToolShell,
} from "@/components/workspace/tool-shell";
import {
  mergePdfs,
  renderSingleThumbnail,
  type MergeFileItem,
} from "@/lib/pdf";
import { cn, downloadBytes, formatBytes, generateId } from "@/lib/utils";

export function MergeTool() {
  const addMoreRef = useRef<HTMLInputElement | null>(null);

  const [items, setItems] = useState<MergeFileItem[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [stage, setStage] = useState<"upload" | "configure" | "processing" | "done">("upload");
  const [progress, setProgress] = useState({ percent: 0, label: "" });
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ bytes: Uint8Array; totalPages: number } | null>(null);

  const addFiles = useCallback(async (files: File[]) => {
    setError(null);
    const added: MergeFileItem[] = [];
    for (const f of files) {
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const { dataUrl, pageCount } = await renderSingleThumbnail(bytes, 1, 140);
        added.push({
          id: generateId(),
          file: f,
          name: f.name,
          size: f.size,
          pageCount,
          thumbnailUrl: dataUrl,
        });
      } catch {
        setError(`Skipped "${f.name}" — it may be corrupted or password-protected.`);
      }
    }
    if (added.length > 0) {
      setItems((prev) => [...prev, ...added]);
      setStage("configure");
    }
  }, []);

  useHandoffEffect("merge", (files) => {
    void addFiles(files);
  });

  const moveItem = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (next.length === 0) setStage("upload");
      return next;
    });
  };

  const handleReset = () => {
    setItems([]);
    setResult(null);
    setError(null);
    setStage("upload");
  };

  const handleMerge = async () => {
    setError(null);
    if (items.length < 2) {
      setError("Add at least two PDF files to merge.");
      return;
    }
    setStage("processing");
    setProgress({ percent: 5, label: "Loading documents…" });

    try {
      const merged = await mergePdfs(items, (p) =>
        setProgress({ percent: p.percent, label: p.label })
      );
      setResult(merged);
      setStage("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Merge failed.");
      setStage("configure");
    }
  };

  const totalPages = items.reduce((sum, i) => sum + i.pageCount, 0);
  const totalSize = items.reduce((sum, i) => sum + i.size, 0);

  return (
    <ToolShell
      toolId="merge"
      showReset={stage !== "upload"}
      onReset={handleReset}
    >
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

      {stage === "upload" && (
        <FileDropzone
          accept="application/pdf,.pdf"
          acceptLabel="Multiple PDFs"
          multiple
          title="Drop PDFs to merge"
          subtitle=""
          onFiles={(files) => void addFiles(files)}
        />
      )}

      {stage === "configure" && (
        <div className="mx-auto max-w-3xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 font-mono text-xs text-zinc-500 dark:text-zinc-400">
              <span>{items.length} file{items.length === 1 ? "" : "s"}</span>
              <span>·</span>
              <span>{totalPages} total pages</span>
              <span>·</span>
              <span>{formatBytes(totalSize)}</span>
            </div>
            <div>
              <input
                ref={addMoreRef}
                type="file"
                accept="application/pdf,.pdf"
                multiple
                className="sr-only"
                onChange={(e) => {
                  if (e.target.files) void addFiles(Array.from(e.target.files));
                  e.target.value = "";
                }}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => addMoreRef.current?.click()}
              >
                <Plus className="h-3.5 w-3.5" />
                Add More PDFs
              </Button>
            </div>
          </div>

          <div className="space-y-2.5">
            {items.map((item, idx) => (
              <div
                key={item.id}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null) moveItem(dragIdx, idx);
                  setDragIdx(null);
                }}
                onDragEnd={() => setDragIdx(null)}
                className={cn(
                  "flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3 shadow-xs transition-all dark:border-zinc-800 dark:bg-zinc-900/60",
                  dragIdx === idx && "opacity-50 ring-2 ring-sky-500/40"
                )}
              >
                <span className="cursor-grab text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200">
                  <GripVertical className="h-4 w-4" />
                </span>
                <div className="flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
                  {item.thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.thumbnailUrl}
                      alt={item.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <FileText className="h-5 w-5 text-zinc-400" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {idx + 1}. {item.name}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                    {item.pageCount} page{item.pageCount === 1 ? "" : "s"} · {formatBytes(item.size)}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, idx - 1)}
                    aria-label="Move up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={idx === items.length - 1}
                    onClick={() => moveItem(idx, idx + 1)}
                    aria-label="Move down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => removeItem(item.id)}
                    aria-label="Remove file"
                    className="text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Drag rows or use the arrows to set the exact merge order.
            </p>
            <Button
              size="lg"
              disabled={items.length < 2}
              onClick={() => void handleMerge()}
            >
              <Files className="h-4 w-4" />
              Merge {items.length} PDFs ({totalPages} pages)
            </Button>
          </Card>
        </div>
      )}

      {stage === "processing" && (
        <ProcessingCard percent={progress.percent} label={progress.label} />
      )}

      {stage === "done" && result && (
        <ResultShell
          title="PDFs merged successfully!"
          subtitle={`Combined ${items.length} files into a single ${result.totalPages}-page document (${formatBytes(result.bytes.byteLength)}).`}
        >
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button
              variant="accent"
              size="lg"
              className="flex-1"
              onClick={() => downloadBytes(result.bytes, "pdf11-merged.pdf")}
            >
              <Download className="h-4 w-4" />
              Download Merged PDF
            </Button>
            <Button variant="outline" size="lg" onClick={() => setStage("configure")}>
              Change Order
            </Button>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="mx-auto mt-4 flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Merge more PDFs &amp; clear memory
          </button>
        </ResultShell>
      )}
    </ToolShell>
  );
}

