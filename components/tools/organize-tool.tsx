"use client";

import {
  ArrowLeft,
  ArrowRight,
  Download,
  Layers,
  RotateCcw,
  RotateCw,
  Trash2,
  Undo2,
} from "lucide-react";
import { useCallback, useState } from "react";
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
  applyOrganizeChanges,
  generateAllThumbnails,
  type OrganizePageItem,
} from "@/lib/pdf";
import {
  cn,
  downloadBytes,
  formatBytes,
  generateId,
  sanitizeFilename,
  stripExtension,
} from "@/lib/utils";

export function OrganizeTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [pages, setPages] = useState<OrganizePageItem[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const [stage, setStage] = useState<"upload" | "loading" | "configure" | "processing" | "done">("upload");
  const [progress, setProgress] = useState({ percent: 0, label: "" });
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ bytes: Uint8Array; pageCount: number } | null>(null);

  const loadFile = useCallback(async (f: File) => {
    setError(null);
    setResult(null);
    setStage("loading");
    setProgress({ percent: 5, label: "Loading page thumbnails…" });

    try {
      const arr = new Uint8Array(await f.arrayBuffer());
      const { thumbnails } = await generateAllThumbnails(arr, 220, (p) =>
        setProgress({ percent: p.percent, label: p.label })
      );
      setFile(f);
      setBytes(arr);
      setPages(
        thumbnails.map((thumb, idx) => ({
          id: generateId(),
          sourcePageIndex: idx,
          rotation: 0,
          deleted: false,
          thumbnailUrl: thumb,
        }))
      );
      setStage("configure");
    } catch {
      setError("Could not read this PDF. Make sure it is valid and not password-protected.");
      setStage("upload");
    }
  }, []);

  useHandoffEffect("organize", (files) => {
    if (files[0]) void loadFile(files[0]);
  });

  const movePage = (from: number, to: number) => {
    if (to < 0 || to >= pages.length || from === to) return;
    setPages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const rotatePage = (id: string, delta: number) => {
    setPages((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, rotation: (p.rotation + delta + 360) % 360 } : p
      )
    );
  };

  const rotateAll = (delta: number) => {
    setPages((prev) =>
      prev.map((p) =>
        p.deleted ? p : { ...p, rotation: (p.rotation + delta + 360) % 360 }
      )
    );
  };

  const toggleDelete = (id: string) => {
    setPages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, deleted: !p.deleted } : p))
    );
  };

  const resetEdits = () => {
    setPages((prev) =>
      [...prev]
        .sort((a, b) => a.sourcePageIndex - b.sourcePageIndex)
        .map((p) => ({ ...p, rotation: 0, deleted: false }))
    );
  };

  const handleReset = () => {
    setFile(null);
    setBytes(null);
    setPages([]);
    setResult(null);
    setError(null);
    setStage("upload");
  };

  const handleSave = async () => {
    if (!bytes) return;
    setError(null);
    setStage("processing");
    setProgress({ percent: 10, label: "Rebuilding PDF…" });
    try {
      const out = await applyOrganizeChanges(bytes, pages, (p) =>
        setProgress({ percent: p.percent, label: p.label })
      );
      setResult(out);
      setStage("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save organized PDF.");
      setStage("configure");
    }
  };

  const activeCount = pages.filter((p) => !p.deleted).length;
  const deletedCount = pages.length - activeCount;
  const baseName = file ? sanitizeFilename(stripExtension(file.name)) : "pdf11";

  return (
    <ToolShell
      toolId="organize"
      showReset={stage !== "upload"}
      onReset={handleReset}
    >
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

      {stage === "upload" && (
        <FileDropzone
          accept="application/pdf,.pdf"
          acceptLabel="PDF"
          title="Drop PDF"
          subtitle=""
          onFiles={(files) => {
            if (files[0]) void loadFile(files[0]);
          }}
        />
      )}

      {(stage === "loading" || stage === "processing") && (
        <ProcessingCard percent={progress.percent} label={progress.label} />
      )}

      {stage === "configure" && file && (
        <div className="space-y-5">
          <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-zinc-600 dark:text-zinc-300">
                {activeCount} active page{activeCount === 1 ? "" : "s"}
                {deletedCount > 0 && ` · ${deletedCount} marked deleted`}
              </span>
              <div className="flex items-center gap-1.5 ml-2">
                <Button variant="outline" size="sm" onClick={() => rotateAll(-90)}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  All CCW
                </Button>
                <Button variant="outline" size="sm" onClick={() => rotateAll(90)}>
                  <RotateCw className="h-3.5 w-3.5" />
                  All CW
                </Button>
                <Button variant="ghost" size="sm" onClick={resetEdits}>
                  Reset Edits
                </Button>
              </div>
            </div>

            <Button
              variant="accent"
              size="lg"
              disabled={activeCount === 0}
              onClick={() => void handleSave()}
            >
              <Layers className="h-4 w-4" />
              Save Organized PDF
            </Button>
          </Card>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {pages.map((page, idx) => (
              <div
                key={page.id}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null) movePage(dragIdx, idx);
                  setDragIdx(null);
                }}
                onDragEnd={() => setDragIdx(null)}
                className={cn(
                  "flex flex-col rounded-xl border bg-white p-2.5 shadow-xs transition-all dark:bg-zinc-900/70",
                  page.deleted
                    ? "border-red-300/80 bg-red-50/40 opacity-60 dark:border-red-900/50 dark:bg-red-950/20"
                    : "border-zinc-200 cursor-grab active:cursor-grabbing dark:border-zinc-800",
                  dragIdx === idx && "opacity-40 ring-2 ring-indigo-500/40"
                )}
              >
                <div className="relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-lg bg-zinc-100 p-2 dark:bg-zinc-950">
                  {page.thumbnailUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={page.thumbnailUrl}
                      alt={`Original page ${page.sourcePageIndex + 1}`}
                      style={{ transform: `rotate(${page.rotation}deg)` }}
                      className="max-h-full max-w-full rounded object-contain shadow-xs transition-transform duration-200"
                    />
                  )}
                  {page.deleted && (
                    <span className="absolute inset-0 flex items-center justify-center bg-red-950/35 text-xs font-bold uppercase tracking-wider text-white">
                      Deleted
                    </span>
                  )}
                </div>

                <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span>#{idx + 1} (orig {page.sourcePageIndex + 1})</span>
                  {page.rotation !== 0 && (
                    <span className="text-indigo-600 dark:text-indigo-400">
                      {page.rotation}°
                    </span>
                  )}
                </div>

                <div className="mt-2 flex items-center justify-between gap-1 border-t border-zinc-100 pt-2 dark:border-zinc-800">
                  <div className="flex items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      disabled={idx === 0}
                      onClick={() => movePage(idx, idx - 1)}
                      aria-label="Move left"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      disabled={idx === pages.length - 1}
                      onClick={() => movePage(idx, idx + 1)}
                      aria-label="Move right"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="flex items-center gap-0.5">
                    {!page.deleted && (
                      <>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => rotatePage(page.id, -90)}
                          aria-label="Rotate counter-clockwise"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => rotatePage(page.id, 90)}
                          aria-label="Rotate clockwise"
                        >
                          <RotateCw className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => toggleDelete(page.id)}
                      aria-label={page.deleted ? "Restore page" : "Delete page"}
                      className={
                        page.deleted
                          ? "text-emerald-600 hover:text-emerald-700"
                          : "text-zinc-400 hover:text-red-600"
                      }
                    >
                      {page.deleted ? (
                        <Undo2 className="h-3.5 w-3.5" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {stage === "done" && result && (
        <ResultShell
          title="PDF organized successfully!"
          subtitle={`Saved ${result.pageCount} page${result.pageCount === 1 ? "" : "s"} (${formatBytes(result.bytes.byteLength)}) with your exact order and rotations.`}
        >
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button
              variant="accent"
              size="lg"
              className="flex-1"
              onClick={() => downloadBytes(result.bytes, `${baseName}-organized.pdf`)}
            >
              <Download className="h-4 w-4" />
              Download Organized PDF
            </Button>
            <Button variant="outline" size="lg" onClick={() => setStage("configure")}>
              Keep Editing
            </Button>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="mx-auto mt-4 flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Organize another PDF &amp; clear memory
          </button>
        </ResultShell>
      )}
    </ToolShell>
  );
}

