"use client";

import { Download } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useHandoffEffect } from "@/components/providers/img-file-handoff-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Slider } from "@/components/ui/controls";
import { Input, Label, Select } from "@/components/ui/input";
import { FileDropzone } from "@/components/workspace/file-dropzone";
import {
  ErrorAlert,
  ResultShell,
  ToolShell,
} from "@/components/img/img-tool-shell";
import { decodeImageFile } from "@/lib/image/decode";
import {
  generatePassportPhoto,
  PASSPORT_PRESETS,
  presetPixelSize,
  type PassportPreset,
} from "@/lib/image/passport";
import type { DecodedImage, ProcessedImageResult } from "@/lib/image/types";
import { IMAGE_ACCEPT } from "@/lib/img-tools-registry";
import { cn, downloadBlob, formatBytes } from "@/lib/utils";

export function PassportTool() {
  const [file, setFile] = useState<File | null>(null);
  const [decoded, setDecoded] = useState<DecodedImage | null>(null);
  const [preset, setPreset] = useState<PassportPreset>(PASSPORT_PRESETS[0]);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [background, setBackground] = useState("#ffffff");
  const [targetKb, setTargetKb] = useState("100");
  const [sheetMode, setSheetMode] = useState<"single" | "a4-sheet">("single");
  const [copies, setCopies] = useState("8");

  const [exporting, setExporting] = useState(false);
  const [result, setResult] = useState<ProcessedImageResult | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load image.");
    }
  }, []);

  useHandoffEffect("passport", loadFile);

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

  const handleExport = async () => {
    if (!file) return;
    setError(null);
    setExporting(true);
    try {
      const parsedKb = targetKb.trim() ? Number(targetKb) : undefined;
      const res = await generatePassportPhoto(file, {
        preset,
        zoom,
        offsetX,
        offsetY,
        background,
        targetKb: parsedKb && parsedKb > 0 ? parsedKb : undefined,
        sheetMode,
        copies: Number(copies) || 8,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate photo.");
    } finally {
      setExporting(false);
    }
  };

  const dims = presetPixelSize(preset);
  const aspect = preset.widthMm / preset.heightMm;

  return (
    <ToolShell
      toolId="passport"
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

      {!file || !decoded ? (
        <FileDropzone
          accept={IMAGE_ACCEPT}
          title="Drop a portrait or signature image"
          acceptLabel="Standard passport, visa, exam form sizes · Optional A4 print sheet"
          onFiles={(f) => void loadFile(f)}
        />
      ) : result ? (
        <ResultShell
          tone={result.targetHit === false ? "warning" : "success"}
          title={sheetMode === "a4-sheet" ? "A4 print sheet ready" : "ID photo ready"}
          subtitle={`${result.width}×${result.height} px · ${formatBytes(result.outputSize)}`}
        >
          <div className="checkerboard mb-4 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={result.previewUrl}
              alt={result.outputName}
              className="mx-auto max-h-96 object-contain"
            />
          </div>
          {result.targetHit === false && (
            <p className="mb-3 text-center text-xs text-amber-600 dark:text-amber-400">
              Minimum achievable JPEG size was {formatBytes(result.outputSize)} (above {targetKb} KB).
            </p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              variant="accent"
              className="flex-1"
              onClick={() => downloadBlob(result.blob, result.outputName)}
            >
              <Download className="h-4 w-4" />
              Download JPG
            </Button>
            <Button variant="outline" onClick={() => setResult(null)}>
              Adjust framing
            </Button>
          </div>
        </ResultShell>
      ) : (
        <div className="grid gap-4 md:grid-cols-[1fr_290px]">
          <Card className="flex flex-col items-center justify-center gap-3 p-6">
            <div
              className="relative w-full max-w-[280px] overflow-hidden rounded-lg border-2 border-zinc-300 shadow-sm dark:border-zinc-700"
              style={{
                aspectRatio: `${aspect}`,
                backgroundColor: background,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={decoded.previewUrl}
                alt="Framing preview"
                draggable={false}
                className="h-full w-full object-cover transition-transform duration-75"
                style={{
                  transform: `scale(${zoom}) translate(${-offsetX * 22}%, ${-offsetY * 22}%)`,
                }}
              />
              {/* Subtle head framing guide */}
              <div className="pointer-events-none absolute inset-0 border border-dashed border-sky-400/50">
                <div className="absolute left-1/2 top-[12%] h-[58%] w-[56%] -translate-x-1/2 rounded-full border border-dashed border-sky-400/60" />
              </div>
            </div>
            <p className="font-mono text-[11px] text-zinc-500">
              {preset.label} · {dims.width}×{dims.height} px @ {preset.dpi} DPI
            </p>
          </Card>

          <Card className="space-y-4 p-4">
            <div className="space-y-1.5">
              <Label htmlFor="pp-preset">Photo preset</Label>
              <Select
                id="pp-preset"
                value={preset.id}
                onChange={(e) => {
                  const found = PASSPORT_PRESETS.find((p) => p.id === e.target.value);
                  if (found) {
                    setPreset(found);
                    if (found.recommendedKb) setTargetKb(String(found.recommendedKb));
                  }
                }}
              >
                {PASSPORT_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} — {p.region}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-2">
              <div className="space-y-1">
                <div className="flex justify-between">
                  <Label htmlFor="pp-zoom">Zoom</Label>
                  <span className="font-mono text-xs text-zinc-500">{zoom.toFixed(2)}×</span>
                </div>
                <Slider
                  id="pp-zoom"
                  min={1}
                  max={2.4}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="pp-x">Horizontal shift</Label>
                <Slider
                  id="pp-x"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={offsetX}
                  onChange={(e) => setOffsetX(Number(e.target.value))}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="pp-y">Vertical shift</Label>
                <Slider
                  id="pp-y"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={offsetY}
                  onChange={(e) => setOffsetY(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="pp-bg">Background</Label>
              <input
                id="pp-bg"
                type="color"
                value={background}
                onChange={(e) => setBackground(e.target.value)}
                className="h-8 w-12 cursor-pointer rounded border border-zinc-200 bg-transparent p-0.5 dark:border-zinc-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800/80">
              {(
                [
                  ["single", "Single Photo"],
                  ["a4-sheet", "A4 Print Sheet"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSheetMode(id)}
                  className={cn(
                    "cursor-pointer rounded-md py-1.5 text-xs font-medium transition-colors",
                    sheetMode === id
                      ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50"
                      : "text-zinc-600 dark:text-zinc-400"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {sheetMode === "single" ? (
              <div className="space-y-1.5">
                <Label htmlFor="pp-kb">Max file size (KB, optional)</Label>
                <Input
                  id="pp-kb"
                  type="number"
                  min="5"
                  value={targetKb}
                  onChange={(e) => setTargetKb(e.target.value)}
                  className="font-mono"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="pp-copies">Copies on A4 sheet</Label>
                <Select
                  id="pp-copies"
                  value={copies}
                  onChange={(e) => setCopies(e.target.value)}
                >
                  {[4, 6, 8, 12, 16, 20].map((n) => (
                    <option key={n} value={String(n)}>
                      {n} photos
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <Button
                variant="accent"
                className="w-full"
                disabled={exporting}
                onClick={handleExport}
              >
                {exporting
                  ? "Generating…"
                  : sheetMode === "a4-sheet"
                    ? "Generate A4 Sheet"
                    : "Export ID Photo"}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </ToolShell>
  );
}
