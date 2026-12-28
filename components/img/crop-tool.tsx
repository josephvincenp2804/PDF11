"use client";

import {
  Download,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  RotateCw,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useHandoffEffect } from "@/components/providers/img-file-handoff-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/input";
import { FileDropzone } from "@/components/workspace/file-dropzone";
import {
  ErrorAlert,
  ResultShell,
  ToolShell,
} from "@/components/img/img-tool-shell";
import { decodeImageFile } from "@/lib/image/decode";
import {
  cropAndTransformFile,
  renderTransformedCanvas,
  type NormalizedRect,
} from "@/lib/image/transform";
import type { DecodedImage, ProcessedImageResult } from "@/lib/image/types";
import { IMAGE_ACCEPT } from "@/lib/img-tools-registry";
import { cn, downloadBlob, formatBytes } from "@/lib/utils";

const ASPECT_PRESETS: Array<{ id: string; label: string; ratio: number | null }> = [
  { id: "free", label: "Free", ratio: null },
  { id: "1:1", label: "1:1", ratio: 1 },
  { id: "4:3", label: "4:3", ratio: 4 / 3 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
  { id: "3:4", label: "3:4", ratio: 3 / 4 },
  { id: "9:16", label: "9:16", ratio: 9 / 16 },
];

type DragHandle = "move" | "nw" | "ne" | "sw" | "se" | null;

export function CropTool() {
  const [file, setFile] = useState<File | null>(null);
  const [decoded, setDecoded] = useState<DecodedImage | null>(null);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [flipX, setFlipX] = useState(false);
  const [flipY, setFlipY] = useState(false);
  const [aspectId, setAspectId] = useState("free");
  const [crop, setCrop] = useState<NormalizedRect>({ x: 0.05, y: 0.05, w: 0.9, h: 0.9 });
  const [transformedUrl, setTransformedUrl] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessedImageResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    handle: DragHandle;
    startX: number;
    startY: number;
    startCrop: NormalizedRect;
  } | null>(null);

  const loadFile = useCallback(async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setResult(null);
    try {
      const dec = await decodeImageFile(f);
      setDecoded((prev) => {
        prev?.dispose();
        return dec;
      });
      setFile(f);
      setRotation(0);
      setFlipX(false);
      setFlipY(false);
      setAspectId("free");
      setCrop({ x: 0, y: 0, w: 1, h: 1 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load image.");
    }
  }, []);

  useHandoffEffect("crop", loadFile);

  useEffect(() => {
    return () => {
      decoded?.dispose();
    };
  }, [decoded]);

  const transformedDims = decoded
    ? rotation === 90 || rotation === 270
      ? { w: decoded.height, h: decoded.width }
      : { w: decoded.width, h: decoded.height }
    : { w: 1, h: 1 };

  useEffect(() => {
    if (!decoded) return;
    const canvas = renderTransformedCanvas(
      decoded.source,
      decoded.width,
      decoded.height,
      rotation,
      flipX,
      flipY
    );
    let active = true;
    let url = "";
    canvas.toBlob((blob) => {
      if (!active || !blob) return;
      url = URL.createObjectURL(blob);
      setTransformedUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
    }, "image/png");
    return () => {
      active = false;
    };
  }, [decoded, rotation, flipX, flipY]);

  useEffect(() => {
    return () => {
      if (transformedUrl) URL.revokeObjectURL(transformedUrl);
    };
  }, [transformedUrl]);

  useEffect(() => {
    return () => {
      if (result?.previewUrl) URL.revokeObjectURL(result.previewUrl);
    };
  }, [result]);

  const applyAspect = (id: string, ratio: number | null) => {
    setAspectId(id);
    if (!ratio) return;
    const imgRatio = transformedDims.w / transformedDims.h;
    let w = 0.86;
    let h = (w * imgRatio) / ratio;
    if (h > 0.86) {
      h = 0.86;
      w = (h * ratio) / imgRatio;
    }
    setCrop({
      x: (1 - w) / 2,
      y: (1 - h) / 2,
      w,
      h,
    });
  };

  const onPointerDownHandle = (e: React.PointerEvent, handle: DragHandle) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...crop },
    };
  };

  const onPointerMoveStage = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    const el = stageRef.current;
    if (!drag || !el || !drag.handle) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dx = (e.clientX - drag.startX) / rect.width;
    const dy = (e.clientY - drag.startY) / rect.height;
    const s = drag.startCrop;
    const minSize = 0.06;

    if (drag.handle === "move") {
      setCrop({
        ...s,
        x: Math.max(0, Math.min(1 - s.w, s.x + dx)),
        y: Math.max(0, Math.min(1 - s.h, s.y + dy)),
      });
      return;
    }

    let left = s.x;
    let top = s.y;
    let right = s.x + s.w;
    let bottom = s.y + s.h;

    if (drag.handle.includes("w")) left = Math.max(0, Math.min(right - minSize, s.x + dx));
    if (drag.handle.includes("e")) right = Math.min(1, Math.max(left + minSize, s.x + s.w + dx));
    if (drag.handle.includes("n")) top = Math.max(0, Math.min(bottom - minSize, s.y + dy));
    if (drag.handle.includes("s")) bottom = Math.min(1, Math.max(top + minSize, s.y + s.h + dy));

    setCrop({
      x: left,
      y: top,
      w: right - left,
      h: bottom - top,
    });
  };

  const onPointerUpStage = () => {
    dragRef.current = null;
  };

  const handleExport = async () => {
    if (!file) return;
    setError(null);
    setExporting(true);
    try {
      const res = await cropAndTransformFile(file, {
        rotation,
        flipX,
        flipY,
        crop,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Crop export failed.");
    } finally {
      setExporting(false);
    }
  };

  const cropPxW = Math.max(1, Math.round(crop.w * transformedDims.w));
  const cropPxH = Math.max(1, Math.round(crop.h * transformedDims.h));

  return (
    <ToolShell
      toolId="crop"
      showReset={Boolean(file)}
      onReset={() => {
        decoded?.dispose();
        setDecoded(null);
        setFile(null);
        setResult(null);
        setError(null);
      }}
    >
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

      {!file ? (
        <FileDropzone
          accept={IMAGE_ACCEPT}
          title="Drop an image to crop or rotate"
          acceptLabel="Interactive cropper, aspect presets, rotate 90°, flip"
          onFiles={(f) => void loadFile(f)}
        />
      ) : result ? (
        <ResultShell
          title="Crop saved"
          subtitle={`${result.width}×${result.height} px · ${formatBytes(result.outputSize)}`}
        >
          <div className="checkerboard mb-4 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={result.previewUrl}
              alt={result.outputName}
              className="mx-auto max-h-80 object-contain"
            />
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              variant="accent"
              className="flex-1"
              onClick={() => downloadBlob(result.blob, result.outputName)}
            >
              <Download className="h-4 w-4" />
              Download image
            </Button>
            <Button variant="outline" onClick={() => setResult(null)}>
              Continue editing
            </Button>
          </div>
        </ResultShell>
      ) : (
        <div className="grid gap-4 md:grid-cols-[1fr_260px]">
          <Card className="flex items-center justify-center p-4">
            {transformedUrl ? (
              <div
                ref={stageRef}
                onPointerMove={onPointerMoveStage}
                onPointerUp={onPointerUpStage}
                onPointerCancel={onPointerUpStage}
                className="checkerboard relative inline-block select-none overflow-hidden rounded-lg border border-zinc-200 touch-none dark:border-zinc-800"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={transformedUrl}
                  alt="Crop preview"
                  draggable={false}
                  className="block max-h-[440px] max-w-full object-contain pointer-events-none"
                />

                {/* Darkened overlay outside crop via box-shadow */}
                <div
                  onPointerDown={(e) => onPointerDownHandle(e, "move")}
                  style={{
                    left: `${crop.x * 100}%`,
                    top: `${crop.y * 100}%`,
                    width: `${crop.w * 100}%`,
                    height: `${crop.h * 100}%`,
                    boxShadow: "0 0 0 9999px rgba(9, 9, 11, 0.55)",
                  }}
                  className="absolute cursor-move border-2 border-white"
                >
                  {/* Rule of thirds guides */}
                  <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                    {Array.from({ length: 9 }).map((_, idx) => (
                      <div key={idx} className="border border-white/25" />
                    ))}
                  </div>

                  {/* Corner handles */}
                  {(
                    [
                      ["nw", "-left-1.5 -top-1.5 cursor-nwse-resize"],
                      ["ne", "-right-1.5 -top-1.5 cursor-nesw-resize"],
                      ["sw", "-bottom-1.5 -left-1.5 cursor-nesw-resize"],
                      ["se", "-bottom-1.5 -right-1.5 cursor-nwse-resize"],
                    ] as const
                  ).map(([handle, posClass]) => (
                    <div
                      key={handle}
                      onPointerDown={(e) => onPointerDownHandle(e, handle)}
                      className={cn(
                        "absolute h-3.5 w-3.5 rounded-sm border border-zinc-900 bg-white shadow",
                        posClass
                      )}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <p className="py-12 text-xs text-zinc-500">Loading preview…</p>
            )}
          </Card>

          <Card className="space-y-4 p-4">
            <div className="space-y-1.5">
              <Label>Aspect ratio</Label>
              <div className="grid grid-cols-3 gap-1.5">
                {ASPECT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyAspect(p.id, p.ratio)}
                    className={cn(
                      "cursor-pointer rounded-md border py-1.5 text-xs font-medium transition-colors",
                      aspectId === p.id
                        ? "border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                        : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800"
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Rotate & flip</Label>
              <div className="grid grid-cols-4 gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  aria-label="Rotate left"
                  onClick={() => {
                    setRotation((r) => (((r + 270) % 360) as 0 | 90 | 180 | 270));
                    setCrop({ x: 0, y: 0, w: 1, h: 1 });
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  aria-label="Rotate right"
                  onClick={() => {
                    setRotation((r) => (((r + 90) % 360) as 0 | 90 | 180 | 270));
                    setCrop({ x: 0, y: 0, w: 1, h: 1 });
                  }}
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant={flipX ? "secondary" : "outline"}
                  aria-label="Flip horizontal"
                  onClick={() => setFlipX((v) => !v)}
                >
                  <FlipHorizontal2 className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant={flipY ? "secondary" : "outline"}
                  aria-label="Flip vertical"
                  onClick={() => setFlipY((v) => !v)}
                >
                  <FlipVertical2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-center font-mono text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-300">
              {cropPxW} × {cropPxH} px
            </div>

            <Button
              size="sm"
              variant="ghost"
              className="w-full"
              onClick={() => {
                setAspectId("free");
                setCrop({ x: 0, y: 0, w: 1, h: 1 });
              }}
            >
              Reset crop area
            </Button>

            <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <Button
                variant="accent"
                className="w-full"
                disabled={exporting}
                onClick={handleExport}
              >
                {exporting ? "Exporting…" : "Apply & Export"}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </ToolShell>
  );
}
