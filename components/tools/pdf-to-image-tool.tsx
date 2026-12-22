"use client";

import {
  Archive,
  Download,
  FileImage,
  RotateCcw,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useHandoffEffect } from "@/components/providers/file-handoff-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Slider } from "@/components/ui/controls";
import { Label, Select } from "@/components/ui/input";
import { FileDropzone } from "@/components/workspace/file-dropzone";
import {
  ErrorAlert,
  ProcessingCard,
  ToolShell,
} from "@/components/workspace/tool-shell";
import {
  bundleImagesAsZip,
  getPdfPageCount,
  pdfToImages,
  type RenderedPageImage,
} from "@/lib/pdf";
import {
  cn,
  downloadBlob,
  formatBytes,
  sanitizeFilename,
  stripExtension,
} from "@/lib/utils";

export function PdfToImageTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [pageCount, setPageCount] = useState(0);

  const [format, setFormat] = useState<"jpeg" | "png">("png");
  const [scale, setScale] = useState<number>(2);
  const [quality, setQuality] = useState<number>(0.9);

  const [stage, setStage] = useState<"upload" | "configure" | "processing" | "done">("upload");
  const [progress, setProgress] = useState({ percent: 0, label: "" });
  const [images, setImages] = useState<RenderedPageImage[]>([]);
  const [zipBusy, setZipBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const releaseImages = useCallback((list: RenderedPageImage[]) => {
    for (const img of list) {
      URL.revokeObjectURL(img.dataUrl);
    }
  }, []);

  const loadFile = useCallback(async (f: File) => {
    setError(null);
    try {
      const arr = new Uint8Array(await f.arrayBuffer());
      const count = await getPdfPageCount(arr);
      setFile(f);
      setBytes(arr);
      setPageCount(count);
      setStage("configure");
    } catch {
      setError("Could not read this PDF. Make sure it is not password-protected.");
    }
  }, []);

  useHandoffEffect("pdf-to-image", (files) => {
    if (files[0]) void loadFile(files[0]);
  });

  useEffect(() => {
    return () => {
      setImages((curr) => {
        releaseImages(curr);
        return curr;
      });
    };
  }, [releaseImages]);

  const handleReset = () => {
    releaseImages(images);
    setImages([]);
    setFile(null);
    setBytes(null);
    setPageCount(0);
    setError(null);
    setStage("upload");
  };

  const handleConvert = async () => {
    if (!bytes || !file) return;
    setError(null);
    releaseImages(images);
    setImages([]);
    setStage("processing");
    setProgress({ percent: 5, label: "Starting page renderer…" });

    try {
      const rendered = await pdfToImages(bytes, file.name, {
        format,
        scale,
        quality,
        onProgress: (p) => setProgress({ percent: p.percent, label: p.label }),
      });
      setImages(rendered);
      setStage("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to render PDF pages.");
      setStage("configure");
    }
  };

  const handleDownloadZip = async () => {
    if (!file || images.length === 0) return;
    setZipBusy(true);
    try {
      const base = sanitizeFilename(stripExtension(file.name));
      const zipName = `${base}-images.zip`;
      const blob = await bundleImagesAsZip(images, zipName);
      downloadBlob(blob, zipName);
    } finally {
      setZipBusy(false);
    }
  };

  return (
    <ToolShell
      toolId="pdf-to-image"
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
        <Card className="mx-auto max-w-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileImage className="h-4.5 w-4.5 text-emerald-500" />
              Export Settings
            </CardTitle>
            <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
              {file.name} · {formatBytes(file.size)} · {pageCount} page{pageCount === 1 ? "" : "s"}
            </p>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <Label>Image Format</Label>
              <div className="grid grid-cols-2 gap-2">
                {(["png", "jpeg"] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setFormat(fmt)}
                    className={cn(
                      "rounded-xl border px-4 py-3 text-left transition-all cursor-pointer",
                      format === fmt
                        ? "border-emerald-500 bg-emerald-500/8 ring-1 ring-emerald-500/30"
                        : "border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950"
                    )}
                  >
                    <p className="text-sm font-semibold uppercase text-zinc-950 dark:text-zinc-50">
                      {fmt === "jpeg" ? "JPG" : "PNG"}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {fmt === "png" ? "Lossless & sharp text" : "Smaller file size"}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dpi-scale">Resolution</Label>
              <Select
                id="dpi-scale"
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
              >
                <option value={1}>Standard (1× · ~72 DPI)</option>
                <option value={1.5}>Medium (1.5× · ~108 DPI)</option>
                <option value={2}>High (2× · ~144 DPI — Recommended)</option>
                <option value={3}>Ultra (3× · ~216 DPI)</option>
              </Select>
            </div>

            {format === "jpeg" && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-500">JPG Quality</span>
                  <span className="font-mono font-medium">{Math.round(quality * 100)}%</span>
                </div>
                <Slider
                  min={0.5}
                  max={1}
                  step={0.05}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                />
              </div>
            )}

            <Button size="lg" className="w-full" onClick={() => void handleConvert()}>
              <FileImage className="h-4 w-4" />
              Convert {pageCount} Page{pageCount === 1 ? "" : "s"} to {format === "jpeg" ? "JPG" : "PNG"}
            </Button>
          </CardContent>
        </Card>
      )}

      {stage === "processing" && (
        <ProcessingCard percent={progress.percent} label={progress.label} />
      )}

      {stage === "done" && (
        <div className="space-y-6">
          <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200/80 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800 dark:bg-zinc-900/60">
            <div>
              <h2 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
                Rendered {images.length} image{images.length === 1 ? "" : "s"}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Download pages individually or grab everything bundled in one ZIP file.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="accent"
                disabled={zipBusy}
                onClick={() => void handleDownloadZip()}
              >
                <Archive className="h-4 w-4" />
                {zipBusy ? "Creating ZIP…" : "Download All (.zip)"}
              </Button>
              <Button variant="outline" onClick={() => setStage("configure")}>
                Re-render
              </Button>
              <Button variant="ghost" size="sm" onClick={handleReset}>
                <RotateCcw className="h-3.5 w-3.5" />
                New PDF
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {images.map((img) => (
              <Card key={img.pageNumber} className="overflow-hidden">
                <div className="flex aspect-[3/4] items-center justify-center bg-zinc-100/80 p-3 dark:bg-zinc-950">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.dataUrl}
                    alt={`Page ${img.pageNumber}`}
                    className="max-h-full w-auto rounded-md border border-zinc-200 bg-white object-contain shadow-xs dark:border-zinc-800"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-zinc-100 p-3 dark:border-zinc-800">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Page {img.pageNumber}
                    </p>
                    <p className="font-mono text-[10px] text-zinc-500">
                      {img.width}×{img.height} · {formatBytes(img.blob.size)}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => downloadBlob(img.blob, img.filename)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Save
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </ToolShell>
  );
}

