"use client";

import { Download, RotateCcw, Stamp } from "lucide-react";
import { useCallback, useState } from "react";
import { useHandoffEffect } from "@/components/providers/file-handoff-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Slider, Switch } from "@/components/ui/controls";
import { Input, Label, Select } from "@/components/ui/input";
import { FileDropzone } from "@/components/workspace/file-dropzone";
import {
  ErrorAlert,
  ProcessingCard,
  ResultShell,
  ToolShell,
} from "@/components/workspace/tool-shell";
import {
  applyWatermarkAndPageNumbers,
  renderSingleThumbnail,
  type PageNumberPosition,
  type WatermarkOptions,
  type WatermarkPosition,
} from "@/lib/pdf";
import {
  downloadBytes,
  formatBytes,
  sanitizeFilename,
  stripExtension,
} from "@/lib/utils";

export function WatermarkTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);

  // Watermark options
  const [enableWatermark, setEnableWatermark] = useState(true);
  const [text, setText] = useState("CONFIDENTIAL");
  const [fontSize, setFontSize] = useState(44);
  const [opacity, setOpacity] = useState(0.25);
  const [color, setColor] = useState("#e11d48");
  const [rotation, setRotation] = useState(45);
  const [position, setPosition] = useState<WatermarkPosition>("diagonal");

  // Page Number options
  const [enablePageNumbers, setEnablePageNumbers] = useState(true);
  const [pageNumberFormat, setPageNumberFormat] = useState<
    WatermarkOptions["pageNumberFormat"]
  >("Page {n} of {total}");
  const [pageNumberPosition, setPageNumberPosition] =
    useState<PageNumberPosition>("bottom-center");
  const [pageNumberFontSize, setPageNumberFontSize] = useState(11);
  const [pageNumberColor, setPageNumberColor] = useState("#3f3f46");
  const [pageNumberMargin, setPageNumberMargin] = useState(26);
  const [startNumber, setStartNumber] = useState(1);
  const [skipFirstPage, setSkipFirstPage] = useState(false);

  const [stage, setStage] = useState<"upload" | "configure" | "processing" | "done">("upload");
  const [progress, setProgress] = useState({ percent: 0, label: "" });
  const [error, setError] = useState<string | null>(null);
  const [outputBytes, setOutputBytes] = useState<Uint8Array | null>(null);

  const loadFile = useCallback(async (f: File) => {
    setError(null);
    setOutputBytes(null);
    try {
      const arr = new Uint8Array(await f.arrayBuffer());
      const { dataUrl, pageCount: count } = await renderSingleThumbnail(arr, 1, 460);
      setFile(f);
      setBytes(arr);
      setThumbUrl(dataUrl);
      setPageCount(count);
      setStage("configure");
    } catch {
      setError("Could not read this PDF. Make sure it is valid and not password-protected.");
    }
  }, []);

  useHandoffEffect("watermark", (files) => {
    if (files[0]) void loadFile(files[0]);
  });

  const handleReset = () => {
    setFile(null);
    setBytes(null);
    setThumbUrl(null);
    setPageCount(0);
    setOutputBytes(null);
    setError(null);
    setStage("upload");
  };

  const handleApply = async () => {
    if (!bytes) return;
    setError(null);
    if (!enableWatermark && !enablePageNumbers) {
      setError("Enable either a watermark or page numbers.");
      return;
    }
    if (enableWatermark && !text.trim()) {
      setError("Enter watermark text or turn off the watermark toggle.");
      return;
    }

    setStage("processing");
    setProgress({ percent: 5, label: "Applying stamps…" });
    try {
      const out = await applyWatermarkAndPageNumbers(bytes, {
        enableWatermark,
        text,
        fontSize,
        opacity,
        color,
        rotation,
        position,
        enablePageNumbers,
        pageNumberFormat,
        pageNumberPosition,
        pageNumberFontSize,
        pageNumberColor,
        pageNumberMargin,
        startNumber,
        skipFirstPage,
        onProgress: (p) => setProgress({ percent: p.percent, label: p.label }),
      });
      setOutputBytes(out);
      setStage("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to stamp PDF.");
      setStage("configure");
    }
  };

  const baseName = file ? sanitizeFilename(stripExtension(file.name)) : "pdf11";
  const previewPageLabel = pageNumberFormat
    .replace("{n}", String(startNumber))
    .replace("{total}", String(startNumber + Math.max(pageCount, 1) - 1));

  return (
    <ToolShell
      toolId="watermark"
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
          {/* Live Page 1 Preview */}
          <div className="lg:col-span-6">
            <Card className="sticky top-20 overflow-hidden">
              <div className="border-b border-zinc-100 px-4 py-3 flex items-center justify-between dark:border-zinc-800">
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Live Preview (Page 1 of {pageCount})
                </span>
                <span className="font-mono text-[11px] text-zinc-500 truncate max-w-[180px]">
                  {file.name}
                </span>
              </div>
              <div className="flex items-center justify-center bg-zinc-100/80 p-6 dark:bg-zinc-950">
                <div className="relative overflow-hidden rounded-lg border border-zinc-200 bg-white shadow-lg dark:border-zinc-800">
                  {thumbUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumbUrl}
                      alt="Page 1 preview"
                      className="block max-h-[500px] w-auto select-none"
                    />
                  )}

                  {/* Watermark Overlay Preview */}
                  {enableWatermark && text.trim() && (
                    <div className="pointer-events-none absolute inset-0 overflow-hidden">
                      {position === "tile" ? (
                        <div className="grid h-[140%] w-[140%] -translate-x-[15%] -translate-y-[15%] grid-cols-3 grid-rows-4 place-items-center">
                          {Array.from({ length: 12 }).map((_, i) => (
                            <span
                              key={i}
                              className="whitespace-nowrap font-bold"
                              style={{
                                color,
                                opacity,
                                fontSize: `${Math.max(9, fontSize * 0.42)}px`,
                                transform: `rotate(${-rotation}deg)`,
                              }}
                            >
                              {text}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div
                          className={
                            position === "top"
                              ? "flex h-full w-full items-start justify-center pt-6"
                              : position === "bottom"
                              ? "flex h-full w-full items-end justify-center pb-6"
                              : "flex h-full w-full items-center justify-center"
                          }
                        >
                          <span
                            className="whitespace-nowrap font-bold tracking-wide"
                            style={{
                              color,
                              opacity,
                              fontSize: `${Math.max(10, fontSize * 0.55)}px`,
                              transform:
                                position === "top" || position === "bottom"
                                  ? "none"
                                  : `rotate(${-(position === "diagonal" ? rotation || 45 : rotation)}deg)`,
                            }}
                          >
                            {text}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Page Number Overlay Preview */}
                  {enablePageNumbers && !skipFirstPage && (
                    <div
                      className="pointer-events-none absolute inset-x-0 flex px-4"
                      style={{
                        top: pageNumberPosition.startsWith("top") ? "12px" : undefined,
                        bottom: pageNumberPosition.startsWith("bottom")
                          ? "12px"
                          : undefined,
                        justifyContent: pageNumberPosition.endsWith("left")
                          ? "flex-start"
                          : pageNumberPosition.endsWith("right")
                          ? "flex-end"
                          : "center",
                      }}
                    >
                      <span
                        className="font-sans"
                        style={{
                          color: pageNumberColor,
                          fontSize: `${Math.max(8, pageNumberFontSize * 0.8)}px`,
                        }}
                      >
                        {previewPageLabel}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </Card>
          </div>

          {/* Controls */}
          <div className="lg:col-span-6 space-y-5">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle>Text Watermark</CardTitle>
                <Switch
                  checked={enableWatermark}
                  onCheckedChange={setEnableWatermark}
                  label="Toggle watermark"
                />
              </CardHeader>
              {enableWatermark && (
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="wm-text">Watermark Text</Label>
                    <Input
                      id="wm-text"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      placeholder="CONFIDENTIAL"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="wm-pos">Placement</Label>
                      <Select
                        id="wm-pos"
                        value={position}
                        onChange={(e) =>
                          setPosition(e.target.value as WatermarkPosition)
                        }
                      >
                        <option value="diagonal">Center Diagonal</option>
                        <option value="center">Center Custom Angle</option>
                        <option value="tile">Tiled Pattern</option>
                        <option value="top">Top Header</option>
                        <option value="bottom">Bottom Footer</option>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="wm-color">Color</Label>
                      <div className="flex items-center gap-2">
                        <input
                          id="wm-color"
                          type="color"
                          value={color}
                          onChange={(e) => setColor(e.target.value)}
                          className="h-10 w-12 cursor-pointer rounded-lg border border-zinc-200 bg-transparent p-1 dark:border-zinc-800"
                        />
                        <Input
                          value={color}
                          onChange={(e) => setColor(e.target.value)}
                          className="font-mono text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-500">Font Size</span>
                      <span className="font-mono">{fontSize} pt</span>
                    </div>
                    <Slider
                      min={14}
                      max={96}
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value))}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-500">Opacity</span>
                      <span className="font-mono">{Math.round(opacity * 100)}%</span>
                    </div>
                    <Slider
                      min={0.05}
                      max={0.9}
                      step={0.05}
                      value={opacity}
                      onChange={(e) => setOpacity(Number(e.target.value))}
                    />
                  </div>

                  {position !== "top" && position !== "bottom" && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-zinc-500">Rotation</span>
                        <span className="font-mono">{rotation}°</span>
                      </div>
                      <Slider
                        min={-90}
                        max={90}
                        step={5}
                        value={rotation}
                        onChange={(e) => setRotation(Number(e.target.value))}
                      />
                    </div>
                  )}
                </CardContent>
              )}
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <CardTitle>Page Numbers</CardTitle>
                <Switch
                  checked={enablePageNumbers}
                  onCheckedChange={setEnablePageNumbers}
                  label="Toggle page numbers"
                />
              </CardHeader>
              {enablePageNumbers && (
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="pn-format">Format</Label>
                      <Select
                        id="pn-format"
                        value={pageNumberFormat}
                        onChange={(e) =>
                          setPageNumberFormat(
                            e.target.value as WatermarkOptions["pageNumberFormat"]
                          )
                        }
                      >
                        <option value="Page {n} of {total}">Page 1 of N</option>
                        <option value="{n} / {total}">1 / N</option>
                        <option value="{n}">1, 2, 3</option>
                        <option value="- {n} -">- 1 -</option>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="pn-pos">Position</Label>
                      <Select
                        id="pn-pos"
                        value={pageNumberPosition}
                        onChange={(e) =>
                          setPageNumberPosition(e.target.value as PageNumberPosition)
                        }
                      >
                        <option value="bottom-center">Bottom Center</option>
                        <option value="bottom-right">Bottom Right</option>
                        <option value="bottom-left">Bottom Left</option>
                        <option value="top-center">Top Center</option>
                        <option value="top-right">Top Right</option>
                        <option value="top-left">Top Left</option>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="pn-start">Start At</Label>
                      <Input
                        id="pn-start"
                        type="number"
                        min={1}
                        value={startNumber}
                        onChange={(e) =>
                          setStartNumber(Math.max(1, Number(e.target.value) || 1))
                        }
                        className="font-mono"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="pn-size">Size (pt)</Label>
                      <Input
                        id="pn-size"
                        type="number"
                        min={7}
                        max={28}
                        value={pageNumberFontSize}
                        onChange={(e) =>
                          setPageNumberFontSize(Number(e.target.value) || 11)
                        }
                        className="font-mono"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="pn-color">Color</Label>
                      <input
                        id="pn-color"
                        type="color"
                        value={pageNumberColor}
                        onChange={(e) => setPageNumberColor(e.target.value)}
                        className="h-10 w-full cursor-pointer rounded-lg border border-zinc-200 bg-transparent p-1 dark:border-zinc-800"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-zinc-500">Edge Margin</span>
                      <span className="font-mono">{pageNumberMargin} pt</span>
                    </div>
                    <Slider
                      min={12}
                      max={64}
                      value={pageNumberMargin}
                      onChange={(e) => setPageNumberMargin(Number(e.target.value))}
                    />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <div>
                      <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        Skip First Page (Cover)
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Hide page numbering on page 1
                      </p>
                    </div>
                    <Switch
                      checked={skipFirstPage}
                      onCheckedChange={setSkipFirstPage}
                      label="Skip first page"
                    />
                  </div>
                </CardContent>
              )}
            </Card>

            <Button
              variant="accent"
              size="lg"
              className="w-full"
              onClick={() => void handleApply()}
              disabled={!enableWatermark && !enablePageNumbers}
            >
              <Stamp className="h-4 w-4" />
              Apply to All {pageCount} Page{pageCount === 1 ? "" : "s"}
            </Button>
          </div>
        </div>
      )}

      {stage === "processing" && (
        <ProcessingCard percent={progress.percent} label={progress.label} />
      )}

      {stage === "done" && outputBytes && (
        <ResultShell
          title="PDF stamped successfully!"
          subtitle={`Saved updated document (${formatBytes(outputBytes.byteLength)}) with your watermark and page numbering.`}
        >
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button
              variant="accent"
              size="lg"
              className="flex-1"
              onClick={() => downloadBytes(outputBytes, `${baseName}-stamped.pdf`)}
            >
              <Download className="h-4 w-4" />
              Download PDF
            </Button>
            <Button variant="outline" size="lg" onClick={() => setStage("configure")}>
              Adjust Style
            </Button>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="mx-auto mt-4 flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Stamp another PDF &amp; clear memory
          </button>
        </ResultShell>
      )}
    </ToolShell>
  );
}

