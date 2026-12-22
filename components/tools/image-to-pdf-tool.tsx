"use client";

import {
  ArrowDown,
  ArrowUp,
  Download,
  GripVertical,
  ImagePlus,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useHandoffEffect } from "@/components/providers/file-handoff-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Slider, Switch } from "@/components/ui/controls";
import { Label, Select } from "@/components/ui/input";
import { FileDropzone } from "@/components/workspace/file-dropzone";
import {
  ErrorAlert,
  ProcessingCard,
  ResultShell,
  ToolShell,
} from "@/components/workspace/tool-shell";
import {
  imagesToPdf,
  readImageDimensions,
  type ImageItem,
  type MarginSize,
  type PageOrientation,
  type PageSizeOption,
} from "@/lib/pdf";
import { cn, downloadBytes, formatBytes, generateId } from "@/lib/utils";

export function ImageToPdfTool() {
  const addMoreRef = useRef<HTMLInputElement | null>(null);

  const [items, setItems] = useState<ImageItem[]>([]);
  const [pageSize, setPageSize] = useState<PageSizeOption>("a4");
  const [orientation, setOrientation] = useState<PageOrientation>("portrait");
  const [margin, setMargin] = useState<MarginSize>("small");
  const [optimizeImages, setOptimizeImages] = useState(false);
  const [imageQuality, setImageQuality] = useState(0.85);

  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [stage, setStage] = useState<"upload" | "configure" | "processing" | "done">("upload");
  const [progress, setProgress] = useState({ percent: 0, label: "", detail: "" });
  const [error, setError] = useState<string | null>(null);
  const [outputBytes, setOutputBytes] = useState<Uint8Array | null>(null);

  const revokeAll = useCallback((list: ImageItem[]) => {
    for (const item of list) {
      URL.revokeObjectURL(item.previewUrl);
    }
  }, []);

  const appendImages = useCallback(async (files: File[]) => {
    setError(null);
    const created: ImageItem[] = [];
    for (const f of files) {
      try {
        const dims = await readImageDimensions(f);
        created.push({
          id: generateId(),
          file: f,
          name: f.name,
          size: f.size,
          previewUrl: URL.createObjectURL(f),
          width: dims.width,
          height: dims.height,
        });
      } catch {
        setError(`Skipped unreadable image: ${f.name}`);
      }
    }
    if (created.length > 0) {
      setItems((prev) => [...prev, ...created]);
      setStage("configure");
    }
  }, []);

  useHandoffEffect("image-to-pdf", (files) => {
    void appendImages(files);
  });

  useEffect(() => {
    return () => {
      // Release object URLs when leaving tool
      setItems((current) => {
        revokeAll(current);
        return current;
      });
    };
  }, [revokeAll]);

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
      const target = prev.find((i) => i.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((i) => i.id !== id);
      if (next.length === 0) setStage("upload");
      return next;
    });
  };

  const handleReset = () => {
    revokeAll(items);
    setItems([]);
    setOutputBytes(null);
    setError(null);
    setStage("upload");
  };

  const handleConvert = async () => {
    setError(null);
    setStage("processing");
    setProgress({ percent: 5, label: "Preparing images…", detail: "" });
    try {
      const pdfBytes = await imagesToPdf(items, {
        pageSize,
        orientation,
        margin,
        optimizeImages,
        imageQuality,
        onProgress: (p) =>
          setProgress({ percent: p.percent, label: p.label, detail: p.detail ?? "" }),
      });
      setOutputBytes(pdfBytes);
      setStage("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create PDF.");
      setStage("configure");
    }
  };

  const totalInputSize = items.reduce((sum, i) => sum + i.size, 0);

  return (
    <ToolShell
      toolId="image-to-pdf"
      showReset={stage !== "upload"}
      onReset={handleReset}
    >
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

      {stage === "upload" && (
        <FileDropzone
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          acceptLabel="JPG · PNG · WebP"
          multiple
          title="Drop images"
          subtitle=""
          onFiles={(files) => void appendImages(files)}
        />
      )}

      {stage === "configure" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                {items.length} image{items.length === 1 ? "" : "s"}{" "}
                <span className="font-mono text-xs text-zinc-500">
                  ({formatBytes(totalInputSize)})
                </span>
              </p>
              <div>
                <input
                  ref={addMoreRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    if (e.target.files) void appendImages(Array.from(e.target.files));
                    e.target.value = "";
                  }}
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => addMoreRef.current?.click()}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add More Images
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
                    "flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-2.5 shadow-xs transition-all dark:border-zinc-800 dark:bg-zinc-900/60",
                    dragIdx === idx && "opacity-50 ring-2 ring-amber-500/40"
                  )}
                >
                  <span className="cursor-grab text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200">
                    <GripVertical className="h-4 w-4" />
                  </span>
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.previewUrl}
                      alt={item.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {idx + 1}. {item.name}
                    </p>
                    <p className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      {item.width} × {item.height} px · {formatBytes(item.size)}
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
                      aria-label="Remove image"
                      className="text-zinc-400 hover:text-red-600 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4">
            <Card className="sticky top-20">
              <CardHeader>
                <CardTitle>Page Layout</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="img-page-size">Page Size</Label>
                  <Select
                    id="img-page-size"
                    value={pageSize}
                    onChange={(e) => setPageSize(e.target.value as PageSizeOption)}
                  >
                    <option value="a4">A4 (210 × 297 mm)</option>
                    <option value="letter">US Letter (8.5 × 11 in)</option>
                    <option value="fit">Fit to Image Dimensions</option>
                  </Select>
                </div>

                {pageSize !== "fit" && (
                  <div className="space-y-1.5">
                    <Label>Orientation</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {(["portrait", "landscape"] as const).map((o) => (
                        <button
                          key={o}
                          type="button"
                          onClick={() => setOrientation(o)}
                          className={cn(
                            "rounded-lg border px-3 py-2 text-xs font-medium capitalize transition-colors cursor-pointer",
                            orientation === o
                              ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                              : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
                          )}
                        >
                          {o}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="img-margin">Margin</Label>
                  <Select
                    id="img-margin"
                    value={margin}
                    onChange={(e) => setMargin(e.target.value as MarginSize)}
                  >
                    <option value="none">None (Full Bleed)</option>
                    <option value="small">Small (18 pt)</option>
                    <option value="medium">Medium (36 pt)</option>
                    <option value="large">Large (56 pt)</option>
                  </Select>
                </div>

                <div className="border-t border-zinc-100 pt-4 dark:border-zinc-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        Optimize Image Size
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Compress heavy photos before embedding
                      </p>
                    </div>
                    <Switch
                      checked={optimizeImages}
                      onCheckedChange={setOptimizeImages}
                      label="Optimize images"
                    />
                  </div>

                  {optimizeImages && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-zinc-500">JPEG Quality</span>
                        <span className="font-mono font-medium">
                          {Math.round(imageQuality * 100)}%
                        </span>
                      </div>
                      <Slider
                        min={0.4}
                        max={0.95}
                        step={0.05}
                        value={imageQuality}
                        onChange={(e) => setImageQuality(Number(e.target.value))}
                      />
                    </div>
                  )}
                </div>

                <Button
                  size="lg"
                  className="w-full"
                  onClick={() => void handleConvert()}
                >
                  <ImagePlus className="h-4 w-4" />
                  Create PDF ({items.length} page{items.length === 1 ? "" : "s"})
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
        />
      )}

      {stage === "done" && outputBytes && (
        <ResultShell
          title="Your PDF is ready!"
          subtitle={`Combined ${items.length} image${items.length === 1 ? "" : "s"} into a ${formatBytes(outputBytes.byteLength)} PDF document.`}
        >
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button
              variant="accent"
              size="lg"
              className="flex-1"
              onClick={() => downloadBytes(outputBytes, "pdf11-images.pdf")}
            >
              <Download className="h-4 w-4" />
              Download PDF ({formatBytes(outputBytes.byteLength)})
            </Button>
            <Button variant="outline" size="lg" onClick={() => setStage("configure")}>
              Edit Order / Layout
            </Button>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="mx-auto mt-4 flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Convert new images &amp; clear memory
          </button>
        </ResultShell>
      )}
    </ToolShell>
  );
}

