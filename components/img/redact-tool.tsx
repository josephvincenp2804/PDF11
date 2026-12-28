"use client";

import { Download, Trash2, Undo2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useHandoffEffect } from "@/components/providers/img-file-handoff-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Slider } from "@/components/ui/controls";
import { Label } from "@/components/ui/input";
import { FileDropzone } from "@/components/workspace/file-dropzone";
import {
  ErrorAlert,
  ResultShell,
  ToolShell,
} from "@/components/img/img-tool-shell";
import { decodeImageFile } from "@/lib/image/decode";
import {
  applyRedactionsToCanvas,
  exportRedactedFile,
  type RedactBox,
  type RedactStyle,
} from "@/lib/image/redact";
import type { DecodedImage, ProcessedImageResult } from "@/lib/image/types";
import { IMAGE_ACCEPT } from "@/lib/img-tools-registry";
import { cn, downloadBlob, formatBytes, generateId } from "@/lib/utils";

export function RedactTool() {
  const [file, setFile] = useState<File | null>(null);
  const [decoded, setDecoded] = useState<DecodedImage | null>(null);
  const [boxes, setBoxes] = useState<RedactBox[]>([]);
  const [style, setStyle] = useState<RedactStyle>("pixelate");
  const [strength, setStrength] = useState(14);
  const [color, setColor] = useState("#09090b");
  const [draftBox, setDraftBox] = useState<{ x: number; y: number; w: number; h: number } | null>(
    null
  );
  const [result, setResult] = useState<ProcessedImageResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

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
      setBoxes([]);
      setDraftBox(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load image.");
    }
  }, []);

  useHandoffEffect("redact", loadFile);

  useEffect(() => {
    return () => {
      decoded?.dispose();
    };
  }, [decoded]);

  useEffect(() => {
    return () => {
      if (result?.previewUrl) URL.revokeObjectURL(result.previewUrl);
    };
  }, [result]);

  // Repaint interactive preview canvas whenever image/boxes change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !decoded) return;
    const maxPreview = 1200;
    const scale = Math.min(1, maxPreview / Math.max(decoded.width, decoded.height));
    canvas.width = Math.max(1, Math.round(decoded.width * scale));
    canvas.height = Math.max(1, Math.round(decoded.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(decoded.source, 0, 0, canvas.width, canvas.height);
    applyRedactionsToCanvas(canvas, boxes);

    if (draftBox) {
      ctx.save();
      ctx.strokeStyle = "#0ea5e9";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.fillStyle = "rgba(14, 165, 233, 0.14)";
      const rx = draftBox.x * canvas.width;
      const ry = draftBox.y * canvas.height;
      const rw = draftBox.w * canvas.width;
      const rh = draftBox.h * canvas.height;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
    }
  }, [decoded, boxes, draftBox]);

  const toNormalized = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleExport = async () => {
    if (!file) return;
    setError(null);
    setExporting(true);
    try {
      const res = await exportRedactedFile(file, boxes);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <ToolShell
      toolId="redact"
      showReset={Boolean(file)}
      onReset={() => {
        decoded?.dispose();
        setDecoded(null);
        setFile(null);
        setBoxes([]);
        setResult(null);
        setError(null);
      }}
    >
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

      {!file ? (
        <FileDropzone
          accept={IMAGE_ACCEPT}
          title="Drop a screenshot or photo to redact"
          acceptLabel="Drag to draw blur, pixelate, or solid black boxes"
          onFiles={(f) => void loadFile(f)}
        />
      ) : result ? (
        <ResultShell
          title="Redacted image ready"
          subtitle={`${boxes.length} ${boxes.length === 1 ? "region" : "regions"} permanently flattened · ${formatBytes(result.outputSize)}`}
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
              Edit boxes
            </Button>
          </div>
        </ResultShell>
      ) : (
        <div className="grid gap-4 md:grid-cols-[1fr_260px]">
          <Card className="flex flex-col items-center justify-center gap-2 p-4">
            <p className="text-[11px] text-zinc-500">
              Click and drag on the image to draw a redaction box.
            </p>
            <div className="checkerboard overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
              <canvas
                ref={canvasRef}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const pt = toNormalized(e);
                  dragStartRef.current = pt;
                  setDraftBox({ x: pt.x, y: pt.y, w: 0, h: 0 });
                }}
                onPointerMove={(e) => {
                  if (!dragStartRef.current) return;
                  const pt = toNormalized(e);
                  const s = dragStartRef.current;
                  setDraftBox({
                    x: Math.min(s.x, pt.x),
                    y: Math.min(s.y, pt.y),
                    w: Math.abs(pt.x - s.x),
                    h: Math.abs(pt.y - s.y),
                  });
                }}
                onPointerUp={() => {
                  if (draftBox && draftBox.w > 0.015 && draftBox.h > 0.015) {
                    setBoxes((prev) => [
                      ...prev,
                      {
                        id: generateId(),
                        ...draftBox,
                        style,
                        strength,
                        color,
                      },
                    ]);
                  }
                  dragStartRef.current = null;
                  setDraftBox(null);
                }}
                className="block max-h-[440px] max-w-full cursor-crosshair touch-none"
              />
            </div>
          </Card>

          <Card className="space-y-4 p-4">
            <div className="space-y-1.5">
              <Label>Redaction style</Label>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800/80">
                {(
                  [
                    ["pixelate", "Pixelate"],
                    ["blur", "Blur"],
                    ["solid", "Solid"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setStyle(id)}
                    className={cn(
                      "cursor-pointer rounded-md py-1.5 text-xs font-medium transition-colors",
                      style === id
                        ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50"
                        : "text-zinc-600 dark:text-zinc-400"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {style !== "solid" ? (
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <Label htmlFor="redact-str">
                    {style === "pixelate" ? "Block size" : "Blur strength"}
                  </Label>
                  <span className="font-mono text-xs text-zinc-500">{strength}px</span>
                </div>
                <Slider
                  id="redact-str"
                  min={6}
                  max={36}
                  value={strength}
                  onChange={(e) => setStrength(Number(e.target.value))}
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="solid-color">Box color</Label>
                <div className="flex items-center gap-2">
                  <input
                    id="solid-color"
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="h-9 w-12 cursor-pointer rounded border border-zinc-200 bg-transparent p-0.5 dark:border-zinc-800"
                  />
                  <span className="font-mono text-xs text-zinc-500">{color}</span>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                disabled={boxes.length === 0}
                onClick={() => setBoxes((prev) => prev.slice(0, -1))}
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="flex-1"
                disabled={boxes.length === 0}
                onClick={() => setBoxes([])}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </Button>
            </div>

            <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <Button
                variant="accent"
                className="w-full"
                disabled={boxes.length === 0 || exporting}
                onClick={handleExport}
              >
                {exporting ? "Exporting…" : `Export (${boxes.length})`}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </ToolShell>
  );
}
