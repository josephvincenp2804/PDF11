"use client";

import {
  Archive,
  Check,
  Download,
  RotateCcw,
  Scissors,
} from "lucide-react";
import { useCallback, useState } from "react";
import { useHandoffEffect } from "@/components/providers/file-handoff-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { FileDropzone } from "@/components/workspace/file-dropzone";
import {
  ErrorAlert,
  ProcessingCard,
  ResultShell,
  ToolShell,
} from "@/components/workspace/tool-shell";
import {
  extractPagesToPdf,
  generateAllThumbnails,
  splitAllPagesToZip,
} from "@/lib/pdf";
import {
  cn,
  downloadBlob,
  downloadBytes,
  formatBytes,
  formatPageRanges,
  parsePageRanges,
  sanitizeFilename,
  stripExtension,
} from "@/lib/utils";

type SplitMode = "extract" | "split-all";

export function SplitTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [pageCount, setPageCount] = useState(0);

  const [mode, setMode] = useState<SplitMode>("extract");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [rangeText, setRangeText] = useState("");
  const [rangeError, setRangeError] = useState<string | null>(null);

  const [stage, setStage] = useState<"upload" | "loading" | "configure" | "processing" | "done">("upload");
  const [progress, setProgress] = useState({ percent: 0, label: "" });
  const [error, setError] = useState<string | null>(null);

  const [extractedBytes, setExtractedBytes] = useState<Uint8Array | null>(null);
  const [zipBlob, setZipBlob] = useState<Blob | null>(null);

  const loadFile = useCallback(async (f: File) => {
    setError(null);
    setExtractedBytes(null);
    setZipBlob(null);
    setStage("loading");
    setProgress({ percent: 5, label: "Loading PDF pages…" });

    try {
      const arr = new Uint8Array(await f.arrayBuffer());
      const { thumbnails: thumbs, pageCount: count } = await generateAllThumbnails(
        arr,
        210,
        (p) => setProgress({ percent: p.percent, label: p.label })
      );
      setFile(f);
      setBytes(arr);
      setThumbnails(thumbs);
      setPageCount(count);
      const initial = new Set<number>([0]);
      setSelected(initial);
      setRangeText("1");
      setRangeError(null);
      setStage("configure");
    } catch {
      setError("Could not read this PDF. Ensure it is valid and not password-protected.");
      setStage("upload");
    }
  }, []);

  useHandoffEffect("split", (files) => {
    if (files[0]) void loadFile(files[0]);
  });

  const togglePage = (idx: number) => {
    setRangeError(null);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      setRangeText(formatPageRanges(Array.from(next)));
      return next;
    });
  };

  const applyRangeInput = (value: string) => {
    setRangeText(value);
    if (!value.trim()) {
      setRangeError(null);
      setSelected(new Set());
      return;
    }
    try {
      const indices = parsePageRanges(value, pageCount);
      setRangeError(null);
      setSelected(new Set(indices));
    } catch (err) {
      setRangeError(err instanceof Error ? err.message : "Invalid range.");
    }
  };

  const setSelectionPreset = (kind: "all" | "none" | "odd" | "even") => {
    setRangeError(null);
    const next = new Set<number>();
    if (kind === "all") {
      for (let i = 0; i < pageCount; i++) next.add(i);
    } else if (kind === "odd") {
      for (let i = 0; i < pageCount; i += 2) next.add(i);
    } else if (kind === "even") {
      for (let i = 1; i < pageCount; i += 2) next.add(i);
    }
    setSelected(next);
    setRangeText(formatPageRanges(Array.from(next)));
  };

  const handleReset = () => {
    setFile(null);
    setBytes(null);
    setThumbnails([]);
    setPageCount(0);
    setSelected(new Set());
    setRangeText("");
    setRangeError(null);
    setExtractedBytes(null);
    setZipBlob(null);
    setError(null);
    setStage("upload");
  };

  const handleRun = async () => {
    if (!bytes || !file) return;
    setError(null);
    setExtractedBytes(null);
    setZipBlob(null);

    if (mode === "extract") {
      if (rangeError) {
        setError(rangeError);
        return;
      }
      const sorted = Array.from(selected).sort((a, b) => a - b);
      if (sorted.length === 0) {
        setError("Select at least one page to extract.");
        return;
      }
      setStage("processing");
      setProgress({ percent: 10, label: "Extracting pages…" });
      try {
        const out = await extractPagesToPdf(bytes, sorted, (p) =>
          setProgress({ percent: p.percent, label: p.label })
        );
        setExtractedBytes(out);
        setStage("done");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Extraction failed.");
        setStage("configure");
      }
    } else {
      setStage("processing");
      setProgress({ percent: 10, label: "Splitting pages…" });
      try {
        const { blob } = await splitAllPagesToZip(bytes, file.name, (p) =>
          setProgress({ percent: p.percent, label: p.label })
        );
        setZipBlob(blob);
        setStage("done");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Split failed.");
        setStage("configure");
      }
    }
  };

  const baseName = file ? sanitizeFilename(stripExtension(file.name)) : "pdf11";

  return (
    <ToolShell
      toolId="split"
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
          {/* Controls Bar */}
          <Card className="p-4 sm:p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="space-y-3 flex-1">
                <div className="inline-flex rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800/80">
                  <button
                    type="button"
                    onClick={() => setMode("extract")}
                    className={cn(
                      "rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      mode === "extract"
                        ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50"
                        : "text-zinc-600 dark:text-zinc-400"
                    )}
                  >
                    Extract Selected Pages
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("split-all")}
                    className={cn(
                      "rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      mode === "split-all"
                        ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50"
                        : "text-zinc-600 dark:text-zinc-400"
                    )}
                  >
                    Split Every Page (.zip)
                  </button>
                </div>

                {mode === "extract" ? (
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                    <div className="w-full sm:max-w-xs space-y-1">
                      <Label htmlFor="page-range-input">
                        Pages or Ranges (1–{pageCount})
                      </Label>
                      <Input
                        id="page-range-input"
                        value={rangeText}
                        onChange={(e) => applyRangeInput(e.target.value)}
                        placeholder="e.g. 1-3, 5"
                        className="font-mono"
                      />
                      {rangeError && (
                        <p className="text-[11px] text-red-600 dark:text-red-400">
                          {rangeError}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(["all", "none", "odd", "even"] as const).map((p) => (
                        <Button
                          key={p}
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectionPreset(p)}
                          className="capitalize"
                        >
                          {p}
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Every page ({pageCount} total) will be saved as an individual PDF inside a
                    single downloadable <span className="font-mono">.zip</span> archive.
                  </p>
                )}
              </div>

              <Button
                variant="accent"
                size="lg"
                onClick={() => void handleRun()}
                disabled={mode === "extract" && (selected.size === 0 || !!rangeError)}
              >
                {mode === "extract" ? (
                  <>
                    <Scissors className="h-4 w-4" />
                    Extract {selected.size} Page{selected.size === 1 ? "" : "s"}
                  </>
                ) : (
                  <>
                    <Archive className="h-4 w-4" />
                    Split All {pageCount} Pages
                  </>
                )}
              </Button>
            </div>
          </Card>

          {/* Thumbnail Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {thumbnails.map((thumb, idx) => {
              const isSelected = mode === "split-all" || selected.has(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    if (mode === "extract") togglePage(idx);
                  }}
                  className={cn(
                    "group relative flex flex-col overflow-hidden rounded-xl border bg-white p-2 text-left transition-all cursor-pointer dark:bg-zinc-900/70",
                    isSelected
                      ? "border-violet-500 ring-2 ring-violet-500/25 shadow-sm"
                      : "border-zinc-200 hover:border-zinc-300 opacity-75 hover:opacity-100 dark:border-zinc-800"
                  )}
                >
                  <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-950">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumb}
                      alt={`Page ${idx + 1}`}
                      className="h-full w-full object-contain"
                    />
                    {mode === "extract" && (
                      <span
                        className={cn(
                          "absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full border text-white transition-colors",
                          isSelected
                            ? "border-violet-600 bg-violet-600"
                            : "border-zinc-300 bg-white/90 dark:border-zinc-600 dark:bg-zinc-900/90"
                        )}
                      >
                        {isSelected && <Check className="h-3 w-3" />}
                      </span>
                    )}
                  </div>
                  <span className="mt-2 text-center font-mono text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                    Page {idx + 1}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {stage === "done" && (
        <ResultShell
          title={extractedBytes ? "Pages extracted!" : "PDF split into separate files!"}
          subtitle={
            extractedBytes
              ? `Saved ${selected.size} page${selected.size === 1 ? "" : "s"} (${formatBytes(extractedBytes.byteLength)}) locally.`
              : `Bundled all ${pageCount} single-page PDFs into a ZIP archive.`
          }
        >
          <div className="flex flex-col gap-2.5 sm:flex-row">
            {extractedBytes && (
              <Button
                variant="accent"
                size="lg"
                className="flex-1"
                onClick={() => downloadBytes(extractedBytes, `${baseName}-extracted.pdf`)}
              >
                <Download className="h-4 w-4" />
                Download Extracted PDF
              </Button>
            )}
            {zipBlob && (
              <Button
                variant="accent"
                size="lg"
                className="flex-1"
                onClick={() => downloadBlob(zipBlob, `${baseName}-split-pages.zip`)}
              >
                <Archive className="h-4 w-4" />
                Download ZIP ({formatBytes(zipBlob.size)})
              </Button>
            )}
            <Button variant="outline" size="lg" onClick={() => setStage("configure")}>
              Pick Different Pages
            </Button>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="mx-auto mt-4 flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Split another PDF &amp; clear memory
          </button>
        </ResultShell>
      )}
    </ToolShell>
  );
}

