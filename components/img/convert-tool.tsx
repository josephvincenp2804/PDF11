"use client";

import { Archive, Download, Plus, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useHandoffEffect } from "@/components/providers/img-file-handoff-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Slider } from "@/components/ui/controls";
import { Label, Select } from "@/components/ui/input";
import { FileDropzone } from "@/components/workspace/file-dropzone";
import {
  ErrorAlert,
  ProcessingCard,
  ResultShell,
  ToolShell,
} from "@/components/img/img-tool-shell";
import { convertImageFile } from "@/lib/image/convert";
import { supportsAvifEncoding } from "@/lib/image/decode";
import type { OutputMime, ProcessedImageResult } from "@/lib/image/types";
import { downloadResultsAsZip } from "@/lib/image/zip";
import { IMAGE_ACCEPT } from "@/lib/img-tools-registry";
import { downloadBlob, formatBytes, labelForMime, percentSaved } from "@/lib/utils";

export function ConvertTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [targetMime, setTargetMime] = useState<OutputMime>("image/webp");
  const [quality, setQuality] = useState(86);
  const [background, setBackground] = useState("#ffffff");
  const [avifSupported, setAvifSupported] = useState(false);

  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState({ percent: 0, detail: "" });
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ProcessedImageResult[] | null>(null);

  useEffect(() => {
    void supportsAvifEncoding().then(setAvifSupported);
  }, []);

  useEffect(() => {
    return () => {
      results?.forEach((r) => URL.revokeObjectURL(r.previewUrl));
    };
  }, [results]);

  const addFiles = useCallback((incoming: File[]) => {
    setError(null);
    setResults(null);
    setFiles((prev) => [...prev, ...incoming].slice(0, 50));
  }, []);

  useHandoffEffect("convert", addFiles);

  const handleConvert = async () => {
    if (files.length === 0) return;
    setError(null);
    setResults(null);
    setProcessing(true);

    try {
      const out: ProcessedImageResult[] = [];
      for (let i = 0; i < files.length; i++) {
        setProgress({
          percent: (i / files.length) * 100,
          detail: files[i].name,
        });
        out.push(
          await convertImageFile(files[i], {
            targetMime,
            quality: quality / 100,
            background,
          })
        );
      }
      setResults(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Conversion failed.");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <ToolShell
      toolId="convert"
      showReset={files.length > 0 || Boolean(results)}
      onReset={() => {
        setFiles([]);
        setResults(null);
        setError(null);
      }}
    >
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

      {files.length === 0 ? (
        <FileDropzone
          accept={IMAGE_ACCEPT}
          multiple
          title="Drop images to convert"
          acceptLabel="JPG, PNG, WebP, AVIF, HEIC, BMP · Batch conversion"
          onFiles={addFiles}
        />
      ) : processing ? (
        <ProcessingCard
          percent={progress.percent}
          label={`Converting to ${labelForMime(targetMime)}…`}
          detail={progress.detail}
        />
      ) : results ? (
        <ResultShell
          title={
            results.length === 1
              ? `Converted to ${labelForMime(targetMime)}`
              : `${results.length} images converted`
          }
          subtitle={`Total output: ${formatBytes(
            results.reduce((a, r) => a + r.outputSize, 0)
          )}`}
        >
          <div className="mb-4 max-h-64 space-y-1.5 overflow-y-auto pr-1">
            {results.map((r) => {
              const saved = percentSaved(r.originalSize, r.outputSize);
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
                      {formatBytes(r.originalSize)} → {formatBytes(r.outputSize)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge variant={saved >= 0 ? "success" : "default"}>
                      {saved >= 0 ? `-${saved}%` : `+${Math.abs(saved)}%`}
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

          <div className="flex flex-col gap-2 sm:flex-row">
            {results.length === 1 ? (
              <Button
                variant="accent"
                className="flex-1"
                onClick={() => downloadBlob(results[0].blob, results[0].outputName)}
              >
                <Download className="h-4 w-4" />
                Download {labelForMime(targetMime)}
              </Button>
            ) : (
              <Button
                variant="accent"
                className="flex-1"
                onClick={() => void downloadResultsAsZip(results, `img11-${labelForMime(targetMime).toLowerCase()}.zip`)}
              >
                <Archive className="h-4 w-4" />
                Download ZIP ({results.length})
              </Button>
            )}
            <Button variant="outline" onClick={() => setResults(null)}>
              Convert again
            </Button>
          </div>
        </ResultShell>
      ) : (
        <div className="grid gap-4 md:grid-cols-[1fr_280px]">
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold">
                {files.length} {files.length === 1 ? "image" : "images"}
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
                    if (e.target.files) addFiles(Array.from(e.target.files));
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
                      {labelForMime(file.type)} · {formatBytes(file.size)}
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
            <div className="space-y-1.5">
              <Label htmlFor="out-fmt">Convert to</Label>
              <Select
                id="out-fmt"
                value={targetMime}
                onChange={(e) => setTargetMime(e.target.value as OutputMime)}
              >
                <option value="image/webp">WebP (modern & compact)</option>
                <option value="image/jpeg">JPG (universal)</option>
                <option value="image/png">PNG (lossless & alpha)</option>
                {avifSupported && <option value="image/avif">AVIF (next-gen)</option>}
              </Select>
            </div>

            {targetMime !== "image/png" && (
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <Label htmlFor="conv-q">Quality</Label>
                  <span className="font-mono text-xs text-zinc-500">{quality}%</span>
                </div>
                <Slider
                  id="conv-q"
                  min={20}
                  max={100}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                />
              </div>
            )}

            {targetMime === "image/jpeg" && (
              <div className="space-y-1.5">
                <Label htmlFor="bg-color">Transparent area fill</Label>
                <div className="flex items-center gap-2">
                  <input
                    id="bg-color"
                    type="color"
                    value={background}
                    onChange={(e) => setBackground(e.target.value)}
                    className="h-9 w-12 cursor-pointer rounded border border-zinc-200 bg-transparent p-0.5 dark:border-zinc-800"
                  />
                  <span className="font-mono text-xs text-zinc-500">{background}</span>
                </div>
              </div>
            )}

            <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <Button variant="accent" className="w-full" onClick={handleConvert}>
                Convert to {labelForMime(targetMime)}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </ToolShell>
  );
}
