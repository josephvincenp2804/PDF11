"use client";

import { Archive, Download, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useHandoffEffect } from "@/components/providers/img-file-handoff-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Slider } from "@/components/ui/controls";
import { Input, Label, Select } from "@/components/ui/input";
import { FileDropzone } from "@/components/workspace/file-dropzone";
import {
  ErrorAlert,
  ProcessingCard,
  ResultShell,
  ToolShell,
} from "@/components/img/img-tool-shell";
import { decodeImageFile } from "@/lib/image/decode";
import type { DecodedImage, ProcessedImageResult } from "@/lib/image/types";
import {
  drawWatermarkOnCanvas,
  watermarkImageFile,
  type WatermarkPosition,
} from "@/lib/image/watermark";
import { downloadResultsAsZip } from "@/lib/image/zip";
import { IMAGE_ACCEPT } from "@/lib/img-tools-registry";
import { cn, downloadBlob, formatBytes } from "@/lib/utils";

export function WatermarkTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [previewImg, setPreviewImg] = useState<DecodedImage | null>(null);
  const [kind, setKind] = useState<"text" | "logo">("text");
  const [text, setText] = useState("© IMG11");
  const [color, setColor] = useState("#ffffff");
  const [fontSizePct, setFontSizePct] = useState(5);
  const [opacity, setOpacity] = useState(60);
  const [position, setPosition] = useState<WatermarkPosition>("bottom-right");
  const [paddingPct, setPaddingPct] = useState(4);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoDecoded, setLogoDecoded] = useState<DecodedImage | null>(null);
  const [logoScalePct, setLogoScalePct] = useState(20);

  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState({ percent: 0, detail: "" });
  const [results, setResults] = useState<ProcessedImageResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const addFiles = useCallback(async (incoming: File[]) => {
    setError(null);
    setResults(null);
    setFiles((prev) => [...prev, ...incoming].slice(0, 40));
    if (!previewImg && incoming.length > 0) {
      try {
        const dec = await decodeImageFile(incoming[0]);
        setPreviewImg(dec);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load image.");
      }
    }
  }, [previewImg]);

  useHandoffEffect("watermark", addFiles);

  useEffect(() => {
    return () => {
      previewImg?.dispose();
    };
  }, [previewImg]);

  useEffect(() => {
    return () => {
      logoDecoded?.dispose();
    };
  }, [logoDecoded]);

  useEffect(() => {
    return () => {
      results?.forEach((r) => URL.revokeObjectURL(r.previewUrl));
    };
  }, [results]);

  // Live preview render
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !previewImg) return;
    const maxPreview = 900;
    const scale = Math.min(1, maxPreview / Math.max(previewImg.width, previewImg.height));
    canvas.width = Math.max(1, Math.round(previewImg.width * scale));
    canvas.height = Math.max(1, Math.round(previewImg.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(previewImg.source, 0, 0, canvas.width, canvas.height);
    drawWatermarkOnCanvas(
      ctx,
      canvas.width,
      canvas.height,
      {
        kind,
        text,
        color,
        fontSizePct,
        opacity: opacity / 100,
        position,
        paddingPct,
        logoFile,
        logoScalePct,
      },
      logoDecoded?.source,
      logoDecoded?.width ?? 0,
      logoDecoded?.height ?? 0
    );
  }, [previewImg, kind, text, color, fontSizePct, opacity, position, paddingPct, logoFile, logoDecoded, logoScalePct]);

  const handleLogoChange = async (file: File | null) => {
    setLogoFile(file);
    if (!file) {
      setLogoDecoded((prev) => {
        prev?.dispose();
        return null;
      });
      return;
    }
    try {
      const dec = await decodeImageFile(file);
      setLogoDecoded((prev) => {
        prev?.dispose();
        return dec;
      });
    } catch {
      setError("Could not decode logo image.");
    }
  };

  const handleApply = async () => {
    if (files.length === 0) return;
    if (kind === "logo" && !logoFile) {
      setError("Select a logo image or switch to text watermark.");
      return;
    }
    setError(null);
    setProcessing(true);
    try {
      const out: ProcessedImageResult[] = [];
      for (let i = 0; i < files.length; i++) {
        setProgress({ percent: (i / files.length) * 100, detail: files[i].name });
        out.push(
          await watermarkImageFile(files[i], {
            kind,
            text,
            color,
            fontSizePct,
            opacity: opacity / 100,
            position,
            paddingPct,
            logoFile,
            logoScalePct,
          })
        );
      }
      setResults(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Watermarking failed.");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <ToolShell
      toolId="watermark"
      showReset={files.length > 0 || Boolean(results)}
      onReset={() => {
        previewImg?.dispose();
        setPreviewImg(null);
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
          title="Drop images to watermark"
          acceptLabel="Stamp custom text or logo watermarks · Live preview · Batch ZIP"
          onFiles={(f) => void addFiles(f)}
        />
      ) : processing ? (
        <ProcessingCard
          percent={progress.percent}
          label="Applying watermark…"
          detail={progress.detail}
        />
      ) : results ? (
        <ResultShell
          title={
            results.length === 1
              ? "Watermark applied"
              : `${results.length} images watermarked`
          }
          subtitle={`Total output: ${formatBytes(
            results.reduce((a, r) => a + r.outputSize, 0)
          )}`}
        >
          {results.length === 1 && (
            <div className="checkerboard mb-4 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={results[0].previewUrl}
                alt={results[0].outputName}
                className="mx-auto max-h-80 object-contain"
              />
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
                Download image
              </Button>
            ) : (
              <Button
                variant="accent"
                className="flex-1"
                onClick={() => void downloadResultsAsZip(results, "img11-watermarked.zip")}
              >
                <Archive className="h-4 w-4" />
                Download ZIP ({results.length})
              </Button>
            )}
            <Button variant="outline" onClick={() => setResults(null)}>
              Adjust watermark
            </Button>
          </div>
        </ResultShell>
      ) : (
        <div className="grid gap-4 md:grid-cols-[1fr_290px]">
          <Card className="flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">
                Live preview ({files.length} {files.length === 1 ? "image" : "images"})
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800">
                <Plus className="h-3 w-3" />
                Add more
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
            <div className="checkerboard flex items-center justify-center overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
              <canvas
                ref={previewCanvasRef}
                className="block max-h-[420px] max-w-full"
              />
            </div>
          </Card>

          <Card className="space-y-4 p-4">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800/80">
              {(["text", "logo"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  className={cn(
                    "cursor-pointer rounded-md py-1.5 text-xs font-medium transition-colors",
                    kind === k
                      ? "bg-white text-zinc-950 shadow-xs dark:bg-zinc-950 dark:text-zinc-50"
                      : "text-zinc-600 dark:text-zinc-400"
                  )}
                >
                  {k === "text" ? "Text" : "Logo"}
                </button>
              ))}
            </div>

            {kind === "text" ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="wm-text">Watermark text</Label>
                  <Input
                    id="wm-text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="© Your Name"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="wm-color">Color</Label>
                  <input
                    id="wm-color"
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="h-8 w-12 cursor-pointer rounded border border-zinc-200 bg-transparent p-0.5 dark:border-zinc-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <Label htmlFor="wm-size">Text size</Label>
                    <span className="font-mono text-xs text-zinc-500">{fontSizePct}%</span>
                  </div>
                  <Slider
                    id="wm-size"
                    min={2}
                    max={16}
                    value={fontSizePct}
                    onChange={(e) => setFontSizePct(Number(e.target.value))}
                  />
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="wm-logo">Logo image (PNG/WebP/SVG)</Label>
                  <input
                    id="wm-logo"
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleLogoChange(e.target.files?.[0] ?? null)}
                    className="block w-full text-xs text-zinc-500 file:mr-2 file:cursor-pointer file:rounded-md file:border file:border-zinc-200 file:bg-zinc-50 file:px-2.5 file:py-1.5 file:text-xs file:font-medium dark:file:border-zinc-700 dark:file:bg-zinc-800 dark:file:text-zinc-100"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <Label htmlFor="wm-logo-scale">Logo width</Label>
                    <span className="font-mono text-xs text-zinc-500">{logoScalePct}%</span>
                  </div>
                  <Slider
                    id="wm-logo-scale"
                    min={5}
                    max={60}
                    value={logoScalePct}
                    onChange={(e) => setLogoScalePct(Number(e.target.value))}
                  />
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="wm-pos">Position</Label>
              <Select
                id="wm-pos"
                value={position}
                onChange={(e) => setPosition(e.target.value as WatermarkPosition)}
              >
                <option value="bottom-right">Bottom right</option>
                <option value="bottom-left">Bottom left</option>
                <option value="top-right">Top right</option>
                <option value="top-left">Top left</option>
                <option value="center">Center</option>
                <option value="diagonal">Diagonal center</option>
                <option value="tiled">Tiled repeat</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <Label htmlFor="wm-opacity">Opacity</Label>
                <span className="font-mono text-xs text-zinc-500">{opacity}%</span>
              </div>
              <Slider
                id="wm-opacity"
                min={10}
                max={100}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between">
                <Label htmlFor="wm-pad">Edge margin</Label>
                <span className="font-mono text-xs text-zinc-500">{paddingPct}%</span>
              </div>
              <Slider
                id="wm-pad"
                min={1}
                max={12}
                value={paddingPct}
                onChange={(e) => setPaddingPct(Number(e.target.value))}
              />
            </div>

            <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <Button variant="accent" className="w-full" onClick={handleApply}>
                Apply to {files.length === 1 ? "Image" : `${files.length} Images`}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </ToolShell>
  );
}
