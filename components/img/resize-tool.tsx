"use client";

import { Archive, Download, Plus, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useHandoffEffect } from "@/components/providers/img-file-handoff-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Slider, Switch } from "@/components/ui/controls";
import { Input, Label, Select } from "@/components/ui/input";
import { FileDropzone } from "@/components/workspace/file-dropzone";
import {
  ErrorAlert,
  ProcessingCard,
  ResultShell,
  ToolShell,
} from "@/components/img/img-tool-shell";
import { decodeImageFile } from "@/lib/image/decode";
import { resizeImageFile, type ResizeMode } from "@/lib/image/resize";
import type { OutputMime, ProcessedImageResult } from "@/lib/image/types";
import { downloadResultsAsZip } from "@/lib/image/zip";
import { IMAGE_ACCEPT } from "@/lib/img-tools-registry";
import { cn, downloadBlob, formatBytes } from "@/lib/utils";

const SOCIAL_PRESETS = [
  { label: "IG Post", w: 1080, h: 1080 },
  { label: "IG Story", w: 1080, h: 1920 },
  { label: "YT Thumb", w: 1280, h: 720 },
  { label: "X / OG", w: 1200, h: 630 },
  { label: "HD 1080p", w: 1920, h: 1080 },
];

export function ResizeTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<ResizeMode>("dimensions");
  const [width, setWidth] = useState("1200");
  const [height, setHeight] = useState("");
  const [percent, setPercent] = useState(50);
  const [maxEdge, setMaxEdge] = useState("1600");
  const [lockAspect, setLockAspect] = useState(true);
  const [fitMode, setFitMode] = useState<"stretch" | "contain" | "cover">("cover");
  const [outputMime, setOutputMime] = useState<OutputMime | "keep">("keep");
  const [firstDims, setFirstDims] = useState<{ w: number; h: number } | null>(null);

  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState({ percent: 0, detail: "" });
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedImageResult[] | null>(null);

  useEffect(() => {
    return () => {
      results?.forEach((r) => URL.revokeObjectURL(r.previewUrl));
    };
  }, [results]);

  const addFiles = useCallback(async (incoming: File[]) => {
    setError(null);
    setResults(null);
    setFiles((prev) => {
      const next = [...prev, ...incoming].slice(0, 50);
      return next;
    });

    if (files.length === 0 && incoming.length > 0) {
      try {
        const d = await decodeImageFile(incoming[0]);
        setFirstDims({ w: d.width, h: d.height });
        setWidth(String(d.width));
        setHeight(String(d.height));
        d.dispose();
      } catch {
        // ignore preview dims error
      }
    }
  }, [files.length]);

  useHandoffEffect("resize", addFiles);

  const handleWidthChange = (val: string) => {
    setWidth(val);
    if (lockAspect && firstDims && val.trim()) {
      const num = Number(val);
      if (Number.isFinite(num) && num > 0) {
        setHeight(String(Math.max(1, Math.round((firstDims.h * num) / firstDims.w))));
      }
    }
  };

  const handleHeightChange = (val: string) => {
    setHeight(val);
    if (lockAspect && firstDims && val.trim()) {
      const num = Number(val);
      if (Number.isFinite(num) && num > 0) {
        setWidth(String(Math.max(1, Math.round((firstDims.w * num) / firstDims.h))));
      }
    }
  };

  const handleResize = async () => {
    if (files.length === 0) return;
    setError(null);
    setResults(null);
    setProcessing(true);

    try {
      const out: ProcessedImageResult[] = [];
      for (let i = 0; i < files.length; i++) {
        setProgress({ percent: (i / files.length) * 100, detail: files[i].name });
        out.push(
          await resizeImageFile(files[i], {
            mode,
            width: width ? Number(width) : undefined,
            height: height ? Number(height) : undefined,
            percent,
            maxEdge: maxEdge ? Number(maxEdge) : undefined,
            lockAspect,
            fitMode,
            outputMime,
          })
        );
      }
      setResults(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Resize failed.");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <ToolShell
      toolId="resize"
      showReset={files.length > 0 || Boolean(results)}
      onReset={() => {
        setFiles([]);
        setResults(null);
        setFirstDims(null);
        setError(null);
      }}
    >
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

      {files.length === 0 ? (
        <FileDropzone
          accept={IMAGE_ACCEPT}
          multiple
          title="Drop images to resize"
          acceptLabel="Exact pixels, percentage, max edge, or social presets"
          onFiles={(f) => void addFiles(f)}
        />
      ) : processing ? (
        <ProcessingCard
          percent={progress.percent}
          label="Resizing images…"
          detail={progress.detail}
        />
      ) : results ? (
        <ResultShell
          title={results.length === 1 ? "Image resized" : `${results.length} images resized`}
          subtitle={
            results.length === 1
              ? `${results[0].originalWidth}×${results[0].originalHeight} → ${results[0].width}×${results[0].height} px`
              : `Total output: ${formatBytes(results.reduce((a, r) => a + r.outputSize, 0))}`
          }
        >
          {results.length === 1 && (
            <div className="checkerboard mb-4 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={results[0].previewUrl}
                alt={results[0].outputName}
                className="mx-auto max-h-72 object-contain"
              />
            </div>
          )}

          {results.length > 1 && (
            <div className="mb-4 max-h-60 space-y-1.5 overflow-y-auto pr-1">
              {results.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-800"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.outputName}</p>
                    <p className="font-mono text-[11px] text-zinc-500">
                      {r.width}×{r.height} px · {formatBytes(r.outputSize)}
                    </p>
                  </div>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => downloadBlob(r.blob, r.outputName)}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-2 sm:flex-row">
            {results.length === 1 ? (
              <Button
                variant="accent"
                className="flex-1"
                onClick={() => downloadBlob(results[0].blob, results[0].outputName)}
              >
                <Download className="h-4 w-4" />
                Download ({formatBytes(results[0].outputSize)})
              </Button>
            ) : (
              <Button
                variant="accent"
                className="flex-1"
                onClick={() => void downloadResultsAsZip(results, "img11-resized.zip")}
              >
                <Archive className="h-4 w-4" />
                Download ZIP ({results.length})
              </Button>
            )}
            <Button variant="outline" onClick={() => setResults(null)}>
              Adjust size
            </Button>
          </div>
        </ResultShell>
      ) : (
        <div className="grid gap-4 md:grid-cols-[1fr_300px]">
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold">
                {files.length} {files.length === 1 ? "image" : "images"}
                {firstDims && files.length === 1 && (
                  <span className="ml-2 font-mono font-normal text-zinc-500">
                    {firstDims.w}×{firstDims.h} px
                  </span>
                )}
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800">
                <Plus className="h-3 w-3" />
                Add
                <input
                  type="file"
                  accept={IMAGE_ACCEPT}
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    if (e.target.files) void addFiles(Array.from(e.target.files));
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
            <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
              {files.map((file, idx) => (
                <div
                  key={`${file.name}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50/60 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950/40"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{file.name}</p>
                    <p className="font-mono text-[11px] text-zinc-500">
                      {formatBytes(file.size)}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove file"
                    onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                    className="cursor-pointer rounded p-1 text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </Card>

          <Card className="space-y-4 p-4">
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800/80">
              {(
                [
                  ["dimensions", "Pixels"],
                  ["percent", "% Scale"],
                  ["max-edge", "Max Edge"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  className={cn(
                    "cursor-pointer rounded-md py-1.5 text-xs font-medium transition-colors",
                    mode === id
                      ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50"
                      : "text-zinc-600 dark:text-zinc-400"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {mode === "dimensions" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="resize-w">Width (px)</Label>
                    <Input
                      id="resize-w"
                      type="number"
                      min="1"
                      value={width}
                      onChange={(e) => handleWidthChange(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="resize-h">Height (px)</Label>
                    <Input
                      id="resize-h"
                      type="number"
                      min="1"
                      value={height}
                      onChange={(e) => handleHeightChange(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <Label htmlFor="lock-aspect">Lock aspect ratio</Label>
                  <Switch
                    id="lock-aspect"
                    checked={lockAspect}
                    onCheckedChange={setLockAspect}
                  />
                </div>

                {!lockAspect && (
                  <div className="space-y-1">
                    <Label htmlFor="fit-mode">Fit mode</Label>
                    <Select
                      id="fit-mode"
                      value={fitMode}
                      onChange={(e) =>
                        setFitMode(e.target.value as "stretch" | "contain" | "cover")
                      }
                    >
                      <option value="cover">Cover (smart crop center)</option>
                      <option value="contain">Contain (fit with padding)</option>
                      <option value="stretch">Stretch to exact size</option>
                    </Select>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label>Quick presets</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {SOCIAL_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setLockAspect(false);
                          setFitMode("cover");
                          setWidth(String(p.w));
                          setHeight(String(p.h));
                        }}
                        className="cursor-pointer rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {mode === "percent" && (
              <div className="space-y-2">
                <div className="flex justify-between">
                  <Label htmlFor="pct-slider">Scale percentage</Label>
                  <span className="font-mono text-xs text-zinc-500">{percent}%</span>
                </div>
                <Slider
                  id="pct-slider"
                  min={10}
                  max={200}
                  step={5}
                  value={percent}
                  onChange={(e) => setPercent(Number(e.target.value))}
                />
                <div className="flex gap-1.5 pt-1">
                  {[25, 50, 75, 150].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setPercent(v)}
                      className="flex-1 cursor-pointer rounded-md border border-zinc-200 py-1 font-mono text-[11px] hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-800"
                    >
                      {v}%
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mode === "max-edge" && (
              <div className="space-y-2">
                <Label htmlFor="max-edge">Longest side cap (px)</Label>
                <Input
                  id="max-edge"
                  type="number"
                  min="16"
                  value={maxEdge}
                  onChange={(e) => setMaxEdge(e.target.value)}
                  className="font-mono"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[800, 1200, 1600, 2048, 3840].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setMaxEdge(String(v))}
                      className="cursor-pointer rounded-md border border-zinc-200 px-2 py-1 font-mono text-[11px] hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-800"
                    >
                      {v}px
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="resize-fmt">Output format</Label>
              <Select
                id="resize-fmt"
                value={outputMime}
                onChange={(e) => setOutputMime(e.target.value as OutputMime | "keep")}
              >
                <option value="keep">Keep original format</option>
                <option value="image/jpeg">JPG</option>
                <option value="image/webp">WebP</option>
                <option value="image/png">PNG</option>
              </Select>
            </div>

            <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <Button variant="accent" className="w-full" onClick={handleResize}>
                Resize {files.length === 1 ? "Image" : `${files.length} Images`}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </ToolShell>
  );
}
