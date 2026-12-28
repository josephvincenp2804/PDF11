"use client";

import { Archive, Download, Plus, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useHandoffEffect } from "@/components/providers/img-file-handoff-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/controls";
import { Input, Label, Select } from "@/components/ui/input";
import { CompareSlider } from "@/components/img/compare-slider";
import { FileDropzone } from "@/components/workspace/file-dropzone";
import {
  ErrorAlert,
  ProcessingCard,
  ResultShell,
  ToolShell,
} from "@/components/img/img-tool-shell";
import {
  compressImageFile,
  type CompressMode,
  type CompressPreset,
} from "@/lib/image/compress";
import { supportsAvifEncoding } from "@/lib/image/decode";
import type { OutputMime, ProcessedImageResult } from "@/lib/image/types";
import { downloadResultsAsZip } from "@/lib/image/zip";
import { IMAGE_ACCEPT } from "@/lib/img-tools-registry";
import { cn, downloadBlob, formatBytes, labelForMime, percentSaved } from "@/lib/utils";

const TARGET_PRESETS = [
  { label: "20 KB", kb: 20 },
  { label: "50 KB", kb: 50 },
  { label: "100 KB", kb: 100 },
  { label: "200 KB", kb: 200 },
  { label: "500 KB", kb: 500 },
  { label: "1 MB", kb: 1024 },
];

export function CompressTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<CompressMode>("target");
  const [preset, setPreset] = useState<CompressPreset>("recommended");
  const [targetValue, setTargetValue] = useState("100");
  const [targetUnit, setTargetUnit] = useState<"KB" | "MB">("KB");
  const [outputMime, setOutputMime] = useState<OutputMime | "auto">("auto");
  const [maxWidth, setMaxWidth] = useState("");
  const [grayscale, setGrayscale] = useState(false);
  const [allowDownscale, setAllowDownscale] = useState(true);
  const [avifSupported, setAvifSupported] = useState(false);

  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState({ percent: 0, label: "", detail: "" });
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedImageResult[] | null>(null);
  const [beforeUrl, setBeforeUrl] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    void supportsAvifEncoding().then(setAvifSupported);
  }, []);

  useEffect(() => {
    return () => {
      if (beforeUrl) URL.revokeObjectURL(beforeUrl);
    };
  }, [beforeUrl]);

  useEffect(() => {
    return () => {
      results?.forEach((r) => URL.revokeObjectURL(r.previewUrl));
    };
  }, [results]);

  const addFiles = useCallback((incoming: File[]) => {
    setError(null);
    setResults(null);
    setFiles((prev) => {
      const next = [...prev, ...incoming].slice(0, 40);
      return next;
    });
  }, []);

  useHandoffEffect("compress", addFiles);

  const resetAll = () => {
    abortRef.current?.abort();
    setFiles([]);
    setResults(null);
    setError(null);
    setProcessing(false);
    setBeforeUrl(null);
  };

  const handleCompress = async () => {
    if (files.length === 0) return;
    setError(null);
    setResults(null);

    let targetBytes: number | undefined;
    if (mode === "target") {
      const parsed = Number(targetValue);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setError("Enter a valid target size greater than 0.");
        return;
      }
      targetBytes = Math.round(parsed * (targetUnit === "MB" ? 1024 * 1024 : 1024));
    }

    const parsedMaxWidth = maxWidth.trim() ? Number(maxWidth) : undefined;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setProcessing(true);

    try {
      const out: ProcessedImageResult[] = [];
      for (let i = 0; i < files.length; i++) {
        if (ctrl.signal.aborted) throw new DOMException("Aborted", "AbortError");
        setProgress({
          percent: (i / files.length) * 100,
          label: files.length === 1 ? "Compressing image…" : `Compressing ${i + 1} of ${files.length}…`,
          detail: files[i].name,
        });

        const res = await compressImageFile(
          files[i],
          {
            mode,
            preset,
            targetBytes,
            outputMime,
            maxWidth: parsedMaxWidth && parsedMaxWidth > 0 ? parsedMaxWidth : undefined,
            grayscale,
            allowDownscale,
          },
          ctrl.signal
        );
        out.push(res);
      }

      if (files.length === 1) {
        setBeforeUrl(URL.createObjectURL(files[0]));
      } else {
        setBeforeUrl(null);
      }
      setResults(out);
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        setError(err instanceof Error ? err.message : "Compression failed.");
      }
    } finally {
      setProcessing(false);
      abortRef.current = null;
    }
  };

  const totalOrig = results?.reduce((a, r) => a + r.originalSize, 0) ?? 0;
  const totalNew = results?.reduce((a, r) => a + r.outputSize, 0) ?? 0;
  const savedPct = percentSaved(totalOrig, totalNew);
  const anyMissedTarget = results?.some((r) => r.targetHit === false) ?? false;

  return (
    <ToolShell
      toolId="compress"
      showReset={files.length > 0 || Boolean(results)}
      onReset={resetAll}
    >
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

      {files.length === 0 ? (
        <FileDropzone
          accept={IMAGE_ACCEPT}
          multiple
          title="Drop images to compress"
          acceptLabel="JPG, PNG, WebP, AVIF, HEIC · Target exact KB or MB"
          onFiles={addFiles}
        />
      ) : processing ? (
        <ProcessingCard
          percent={progress.percent}
          label={progress.label}
          detail={progress.detail}
          onCancel={() => abortRef.current?.abort()}
        />
      ) : results ? (
        <ResultShell
          tone={anyMissedTarget ? "warning" : "success"}
          title={
            results.length === 1
              ? anyMissedTarget
                ? "Compressed as small as possible"
                : "Image compressed"
              : `${results.length} images compressed`
          }
          subtitle={`${formatBytes(totalOrig)} → ${formatBytes(totalNew)} (${
            savedPct >= 0 ? `-${savedPct}%` : `+${Math.abs(savedPct)}%`
          })`}
        >
          {results.length === 1 && beforeUrl && (
            <div className="mb-4 space-y-2">
              <CompareSlider
                beforeUrl={beforeUrl}
                afterUrl={results[0].previewUrl}
                beforeLabel={`Original · ${formatBytes(results[0].originalSize)}`}
                afterLabel={`Result · ${formatBytes(results[0].outputSize)}`}
              />
              <p className="text-center font-mono text-[11px] text-zinc-500">
                {results[0].originalWidth}×{results[0].originalHeight} → {results[0].width}×{results[0].height} px · {labelForMime(results[0].mimeType)}
              </p>
              {results[0].note && (
                <p className="text-center text-xs text-amber-600 dark:text-amber-400">
                  {results[0].note}
                </p>
              )}
            </div>
          )}

          {results.length > 1 && (
            <div className="mb-4 max-h-60 space-y-1.5 overflow-y-auto pr-1">
              {results.map((r) => {
                const s = percentSaved(r.originalSize, r.outputSize);
                return (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-800"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                        {r.outputName}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-500">
                        {formatBytes(r.originalSize)} → {formatBytes(r.outputSize)} ({r.width}×{r.height})
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant={r.targetHit === false ? "warning" : "success"}>
                        {s >= 0 ? `-${s}%` : `+${Math.abs(s)}%`}
                      </Badge>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Download ${r.outputName}`}
                        onClick={() => downloadBlob(r.blob, r.outputName)}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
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
                Download {labelForMime(results[0].mimeType)}
              </Button>
            ) : (
              <Button
                variant="accent"
                className="flex-1"
                onClick={() => void downloadResultsAsZip(results, "img11-compressed.zip")}
              >
                <Archive className="h-4 w-4" />
                Download ZIP ({results.length})
              </Button>
            )}
            <Button variant="outline" onClick={() => setResults(null)}>
              Adjust settings
            </Button>
          </div>
        </ResultShell>
      ) : (
        <div className="grid gap-4 md:grid-cols-[1fr_300px]">
          {/* File list */}
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {files.length} {files.length === 1 ? "image" : "images"} ·{" "}
                <span className="font-mono font-normal text-zinc-500">
                  {formatBytes(files.reduce((a, f) => a + f.size, 0))}
                </span>
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800">
                <Plus className="h-3 w-3" />
                Add
                <input
                  type="file"
                  accept={IMAGE_ACCEPT}
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    if (e.target.files) addFiles(Array.from(e.target.files));
                    e.target.value = "";
                  }}
                />
              </label>
            </div>

            <div className="max-h-[360px] space-y-1.5 overflow-y-auto pr-1">
              {files.map((file, idx) => (
                <div
                  key={`${file.name}-${file.size}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50/60 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950/40"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                      {file.name}
                    </p>
                    <p className="font-mono text-[11px] text-zinc-500">
                      {formatBytes(file.size)}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove file"
                    onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                    className="cursor-pointer rounded p-1 text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </Card>

          {/* Settings */}
          <Card className="space-y-4 p-4">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800/80">
              {(["target", "preset"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={cn(
                    "cursor-pointer rounded-md py-1.5 text-xs font-medium transition-colors",
                    mode === m
                      ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50"
                      : "text-zinc-600 dark:text-zinc-400"
                  )}
                >
                  {m === "target" ? "Target Size" : "Preset"}
                </button>
              ))}
            </div>

            {mode === "target" ? (
              <div className="space-y-2.5">
                <Label htmlFor="target-kb">Max output size</Label>
                <div className="flex gap-2">
                  <Input
                    id="target-kb"
                    type="number"
                    min="5"
                    step="any"
                    value={targetValue}
                    onChange={(e) => setTargetValue(e.target.value)}
                    className="font-mono"
                  />
                  <Select
                    value={targetUnit}
                    onChange={(e) => setTargetUnit(e.target.value as "KB" | "MB")}
                    className="w-24 shrink-0"
                  >
                    <option value="KB">KB</option>
                    <option value="MB">MB</option>
                  </Select>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TARGET_PRESETS.map((p) => (
                    <button
                      key={p.kb}
                      type="button"
                      onClick={() => {
                        if (p.kb >= 1024) {
                          setTargetValue(String(p.kb / 1024));
                          setTargetUnit("MB");
                        } else {
                          setTargetValue(String(p.kb));
                          setTargetUnit("KB");
                        }
                      }}
                      className="cursor-pointer rounded-md border border-zinc-200 px-2 py-1 font-mono text-[11px] text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between pt-1">
                  <Label htmlFor="allow-downscale">Allow auto downscale</Label>
                  <Switch
                    id="allow-downscale"
                    checked={allowDownscale}
                    onCheckedChange={setAllowDownscale}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <Label>Compression level</Label>
                <div className="space-y-1.5">
                  {(
                    [
                      ["extreme", "Extreme", "Smallest file · max 1600px"],
                      ["recommended", "Balanced", "Best size/quality ratio"],
                      ["high", "High Quality", "Near-original sharpness"],
                    ] as const
                  ).map(([id, label, desc]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPreset(id)}
                      className={cn(
                        "w-full cursor-pointer rounded-lg border px-3 py-2 text-left transition-colors",
                        preset === id
                          ? "border-sky-500 bg-sky-500/5"
                          : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/40"
                      )}
                    >
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {label}
                      </p>
                      <p className="text-[11px] text-zinc-500">{desc}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="fmt">Output format</Label>
              <Select
                id="fmt"
                value={outputMime}
                onChange={(e) => setOutputMime(e.target.value as OutputMime | "auto")}
              >
                <option value="auto">Auto (best compression)</option>
                <option value="image/jpeg">JPG</option>
                <option value="image/webp">WebP</option>
                {avifSupported && <option value="image/avif">AVIF</option>}
                <option value="image/png">PNG (lossless)</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="max-w">Max width (optional px)</Label>
              <Input
                id="max-w"
                type="number"
                placeholder="Keep original"
                value={maxWidth}
                onChange={(e) => setMaxWidth(e.target.value)}
                className="font-mono"
              />
            </div>

            <div className="flex items-center justify-between">
              <Label htmlFor="grayscale">Grayscale</Label>
              <Switch
                id="grayscale"
                checked={grayscale}
                onCheckedChange={setGrayscale}
              />
            </div>

            <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <Button variant="accent" className="w-full" onClick={handleCompress}>
                Compress {files.length === 1 ? "Image" : `${files.length} Images`}
              </Button>
            </div>
          </Card>
        </div>
      )}

    </ToolShell>
  );
}
