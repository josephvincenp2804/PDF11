"use client";

import {
  ArrowDownRight,
  Download,
  FileText,
  Gauge,
  RotateCcw,
  Sparkles,
  Target,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useHandoffEffect } from "@/components/providers/file-handoff-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/controls";
import { Input, Label, Select } from "@/components/ui/input";
import { FileDropzone } from "@/components/workspace/file-dropzone";
import {
  ErrorAlert,
  ProcessingCard,
  ResultShell,
  ToolShell,
} from "@/components/workspace/tool-shell";
import {
  compressPdf,
  renderSingleThumbnail,
  type CompressionPreset,
  type CompressionResult,
} from "@/lib/pdf";
import {
  cn,
  downloadBytes,
  formatBytes,
  sanitizeFilename,
  stripExtension,
} from "@/lib/utils";

const QUICK_TARGETS: Array<{ label: string; value: number; unit: "KB" | "MB" }> = [
  { label: "100 KB", value: 100, unit: "KB" },
  { label: "250 KB", value: 250, unit: "KB" },
  { label: "500 KB", value: 500, unit: "KB" },
  { label: "1 MB", value: 1, unit: "MB" },
  { label: "2 MB", value: 2, unit: "MB" },
];

const PRESET_CARDS: Array<{
  id: CompressionPreset;
  title: string;
}> = [
  { id: "extreme", title: "Extreme" },
  { id: "recommended", title: "Recommended" },
  { id: "low", title: "Low" },
  { id: "target", title: "Target Size" },
];

export function CompressTool() {
  const abortRef = useRef<AbortController | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);

  const [preset, setPreset] = useState<CompressionPreset>("target");
  const [targetValue, setTargetValue] = useState<string>("250");
  const [targetUnit, setTargetUnit] = useState<"KB" | "MB">("KB");
  const [grayscale, setGrayscale] = useState(false);
  const [stripMetadata, setStripMetadata] = useState(true);

  const [stage, setStage] = useState<"upload" | "configure" | "processing" | "done">("upload");
  const [progress, setProgress] = useState({ percent: 0, label: "", detail: "" });
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CompressionResult | null>(null);

  const loadFile = useCallback(async (f: File) => {
    setError(null);
    setResult(null);
    try {
      const arr = new Uint8Array(await f.arrayBuffer());
      setFile(f);
      setBytes(arr);
      setStage("configure");

      // Smart default target: ~60% of original size keeps sharp readability
      const suggestedKB = Math.max(50, Math.round((f.size * 0.6) / 1024 / 10) * 10);
      if (suggestedKB >= 1024) {
        setTargetValue((suggestedKB / 1024).toFixed(1).replace(/\.0$/, ""));
        setTargetUnit("MB");
      } else {
        setTargetValue(String(suggestedKB));
        setTargetUnit("KB");
      }

      const preview = await renderSingleThumbnail(arr, 1, 280);
      setThumbUrl(preview.dataUrl);
      setPageCount(preview.pageCount);
    } catch {
      setError("Could not read this PDF. Make sure it is valid and not password-protected.");
      setFile(null);
      setBytes(null);
      setStage("upload");
    }
  }, []);

  useHandoffEffect("compress", (files) => {
    if (files[0]) void loadFile(files[0]);
  });

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleReset = () => {
    abortRef.current?.abort();
    setFile(null);
    setBytes(null);
    setThumbUrl(null);
    setPageCount(0);
    setResult(null);
    setError(null);
    setProgress({ percent: 0, label: "", detail: "" });
    setStage("upload");
  };

  const handleCompress = async () => {
    if (!bytes || !file) return;
    setError(null);

    let targetBytes: number | undefined;
    if (preset === "target") {
      const numeric = Number(targetValue);
      if (!Number.isFinite(numeric) || numeric <= 0) {
        setError("Enter a valid positive target file size.");
        return;
      }
      targetBytes = Math.round(
        numeric * (targetUnit === "MB" ? 1024 * 1024 : 1024)
      );
      if (targetBytes < 10 * 1024) {
        setError("Target size must be at least 10 KB.");
        return;
      }
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setStage("processing");
    setProgress({ percent: 2, label: "Starting local compressor…", detail: "" });

    try {
      const res = await compressPdf(bytes, {
        preset,
        targetBytes,
        grayscale,
        stripMetadata,
        signal: controller.signal,
        onProgress: (p) =>
          setProgress({
            percent: p.percent,
            label: p.label,
            detail: p.detail ?? "",
          }),
      });
      setResult(res);
      setStage("done");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setStage("configure");
        return;
      }
      setError(err instanceof Error ? err.message : "Compression failed.");
      setStage("configure");
    } finally {
      abortRef.current = null;
    }
  };

  const handleDownload = () => {
    if (!result || !file) return;
    const base = sanitizeFilename(stripExtension(file.name));
    downloadBytes(result.bytes, `${base}-compressed.pdf`);
  };

  const parsedTargetBytes =
    preset === "target" && Number(targetValue) > 0
      ? Number(targetValue) * (targetUnit === "MB" ? 1024 * 1024 : 1024)
      : null;

  return (
    <ToolShell
      toolId="compress"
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

      {stage === "configure" && file && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: File Preview */}
          <div className="lg:col-span-5">
            <Card className="overflow-hidden">
              <div className="flex aspect-[4/5] max-h-[420px] items-center justify-center bg-zinc-100/80 p-6 dark:bg-zinc-950/80">
                {thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={thumbUrl}
                    alt={`Preview of ${file.name}`}
                    className={cn(
                      "max-h-full w-auto rounded-lg border border-zinc-200 bg-white object-contain shadow-md dark:border-zinc-800",
                      grayscale && "grayscale"
                    )}
                  />
                ) : (
                  <FileText className="h-14 w-14 text-zinc-300 dark:text-zinc-700" />
                )}
              </div>
              <div className="border-t border-zinc-100 p-4 dark:border-zinc-800/80">
                <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  {file.name}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                  <span>Original: {formatBytes(file.size)}</span>
                  {pageCount > 0 && <span>{pageCount} page{pageCount === 1 ? "" : "s"}</span>}
                </div>
              </div>
            </Card>
          </div>

          {/* Right: Compression Options */}
          <div className="lg:col-span-7">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Gauge className="h-4 w-4 text-rose-500" />
                  Compression
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {PRESET_CARDS.map((card) => {
                    const active = preset === card.id;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => setPreset(card.id)}
                        className={cn(
                          "rounded-lg border px-2.5 py-2 text-xs font-medium transition-all cursor-pointer",
                          active
                            ? "border-rose-500 bg-rose-500 text-white"
                            : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
                        )}
                      >
                        {card.title}
                      </button>
                    );
                  })}
                </div>

                {/* Custom Target KB/MB Input */}
                {preset === "target" && (
                  <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-3.5 dark:border-rose-900/40 dark:bg-rose-950/20">
                    <Label
                      htmlFor="target-size-input"
                      className="flex items-center gap-1.5 text-zinc-900 dark:text-zinc-100"
                    >
                      <Target className="h-3.5 w-3.5 text-rose-500" />
                      Max File Size
                    </Label>

                    <div className="mt-2 flex gap-2">
                      <Input
                        id="target-size-input"
                        type="number"
                        min={10}
                        step="any"
                        value={targetValue}
                        onChange={(e) => setTargetValue(e.target.value)}
                        className="font-mono text-sm font-semibold"
                        placeholder="e.g. 250"
                      />
                      <Select
                        value={targetUnit}
                        onChange={(e) => setTargetUnit(e.target.value as "KB" | "MB")}
                        className="w-22 font-mono font-semibold"
                        aria-label="Target size unit"
                      >
                        <option value="KB">KB</option>
                        <option value="MB">MB</option>
                      </Select>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {QUICK_TARGETS.map((t) => (
                        <button
                          key={t.label}
                          type="button"
                          onClick={() => {
                            setTargetValue(String(t.value));
                            setTargetUnit(t.unit);
                          }}
                          className={cn(
                            "rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium transition-colors cursor-pointer",
                            targetValue === String(t.value) && targetUnit === t.unit
                              ? "bg-rose-600 text-white"
                              : "bg-white text-zinc-700 ring-1 ring-zinc-200 hover:bg-zinc-50 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-700"
                          )}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    {parsedTargetBytes !== null && parsedTargetBytes >= file.size && (
                      <p className="mt-2 text-[11px] text-emerald-700 dark:text-emerald-400">
                        Already under {targetValue} {targetUnit} — lossless pass first.
                      </p>
                    )}
                  </div>
                )}

                {/* Minimal Toggles */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-100 pt-3 dark:border-zinc-800/80">
                  <div className="flex items-center gap-2.5">
                    <Switch
                      checked={grayscale}
                      onCheckedChange={setGrayscale}
                      label="Grayscale"
                    />
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Grayscale
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Switch
                      checked={stripMetadata}
                      onCheckedChange={setStripMetadata}
                      label="Strip metadata"
                    />
                    <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Strip metadata
                    </span>
                  </div>
                </div>

                <Button
                  variant="accent"
                  size="lg"
                  className="w-full"
                  onClick={() => void handleCompress()}
                >
                  <Sparkles className="h-4 w-4" />
                  {preset === "target"
                    ? `Compress ≤ ${targetValue || "?"} ${targetUnit}`
                    : "Compress PDF"}
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {stage === "processing" && (
        <ProcessingCard
          percent={progress.percent}
          label={progress.label}
          detail={progress.detail}
          onCancel={() => abortRef.current?.abort()}
        />
      )}

      {stage === "done" && result && file && (
        <ResultShell
          tone={result.targetMet ? "success" : "warning"}
          title={
            result.targetBytes
              ? result.targetMet
                ? "Target size achieved!"
                : "Smallest achievable size reached"
              : "PDF compressed successfully"
          }
          subtitle={
            result.targetBytes && !result.targetMet
              ? `Even at minimum readable quality, this ${result.pageCount}-page PDF couldn't fit under ${formatBytes(result.targetBytes)}. Here is the smallest version produced.`
              : `Processed ${result.pageCount} page${result.pageCount === 1 ? "" : "s"} in ${result.attempts.length} pass${result.attempts.length === 1 ? "" : "es"} entirely on your device.`
          }
        >
          {/* Size Comparison Stats */}
          <div className="grid grid-cols-3 gap-3 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-4 text-center dark:border-zinc-800 dark:bg-zinc-950/60">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Original
              </p>
              <p className="mt-1 font-mono text-base font-bold text-zinc-900 sm:text-lg dark:text-zinc-100">
                {formatBytes(result.originalBytes)}
              </p>
            </div>
            <div className="border-x border-zinc-200 px-2 dark:border-zinc-800">
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Compressed
              </p>
              <p className="mt-1 font-mono text-base font-bold text-rose-600 sm:text-lg dark:text-rose-400">
                {formatBytes(result.compressedBytes)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Saved
              </p>
              <p className="mt-1 inline-flex items-center gap-0.5 font-mono text-base font-bold text-emerald-600 sm:text-lg dark:text-emerald-400">
                {result.savedPercent > 0 && <ArrowDownRight className="h-4 w-4" />}
                {result.savedPercent}%
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
            <span className="rounded-full bg-zinc-100 px-2.5 py-1 dark:bg-zinc-800">
              Method: {result.method === "structural" ? "Lossless vector" : result.method === "original" ? "Kept original" : `${Math.round(result.usedScale * 72)} DPI · Q${Math.round(result.usedQuality * 100)}`}
            </span>
            {result.targetBytes && (
              <span className="rounded-full bg-zinc-100 px-2.5 py-1 dark:bg-zinc-800">
                Target: {formatBytes(result.targetBytes)}
              </span>
            )}
          </div>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <Button variant="accent" size="lg" className="flex-1" onClick={handleDownload}>
              <Download className="h-4 w-4" />
              Download Compressed PDF
            </Button>
            <Button variant="outline" size="lg" onClick={() => setStage("configure")}>
              Adjust Settings
            </Button>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="mx-auto mt-4 flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Compress another PDF &amp; clear memory
          </button>
        </ResultShell>
      )}
    </ToolShell>
  );
}

