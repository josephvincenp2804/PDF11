"use client";

import { Archive, Download, MapPin, ShieldCheck, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useHandoffEffect } from "@/components/providers/img-file-handoff-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FileDropzone } from "@/components/workspace/file-dropzone";
import {
  ErrorAlert,
  ProcessingCard,
  ResultShell,
  ToolShell,
} from "@/components/img/img-tool-shell";
import {
  inspectImageMetadata,
  stripImageMetadata,
  type InspectedMetadata,
} from "@/lib/image/metadata";
import type { ProcessedImageResult } from "@/lib/image/types";
import { downloadResultsAsZip } from "@/lib/image/zip";
import { IMAGE_ACCEPT } from "@/lib/img-tools-registry";
import { downloadBlob, formatBytes } from "@/lib/utils";

interface QueuedFile {
  file: File;
  meta: InspectedMetadata | null;
}

export function MetadataTool() {
  const [items, setItems] = useState<QueuedFile[]>([]);
  const [inspecting, setInspecting] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState({ percent: 0, detail: "" });
  const [results, setResults] = useState<ProcessedImageResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      results?.forEach((r) => URL.revokeObjectURL(r.previewUrl));
    };
  }, [results]);

  const addFiles = useCallback(async (incoming: File[]) => {
    setError(null);
    setResults(null);
    setInspecting(true);
    try {
      const inspected: QueuedFile[] = [];
      for (const f of incoming.slice(0, 40)) {
        const meta = await inspectImageMetadata(f);
        inspected.push({ file: f, meta });
      }
      setItems((prev) => [...prev, ...inspected].slice(0, 40));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not inspect metadata.");
    } finally {
      setInspecting(false);
    }
  }, []);

  useHandoffEffect("metadata", addFiles);

  const handleStrip = async () => {
    if (items.length === 0) return;
    setError(null);
    setProcessing(true);
    try {
      const out: ProcessedImageResult[] = [];
      for (let i = 0; i < items.length; i++) {
        setProgress({
          percent: (i / items.length) * 100,
          detail: items[i].file.name,
        });
        out.push(await stripImageMetadata(items[i].file));
      }
      setResults(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Metadata scrubbing failed.");
    } finally {
      setProcessing(false);
    }
  };

  const gpsCount = items.filter((i) => i.meta?.hasGps).length;

  return (
    <ToolShell
      toolId="metadata"
      showReset={items.length > 0 || Boolean(results)}
      onReset={() => {
        setItems([]);
        setResults(null);
        setError(null);
      }}
    >
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

      {items.length === 0 && !inspecting ? (
        <FileDropzone
          accept={IMAGE_ACCEPT}
          multiple
          title="Drop images to inspect & strip metadata"
          acceptLabel="Detect & remove GPS location, camera model, lens, and timestamps"
          onFiles={(f) => void addFiles(f)}
        />
      ) : inspecting ? (
        <ProcessingCard percent={50} label="Reading EXIF, GPS & XMP tags…" />
      ) : processing ? (
        <ProcessingCard
          percent={progress.percent}
          label="Stripping metadata…"
          detail={progress.detail}
        />
      ) : results ? (
        <ResultShell
          title={
            results.length === 1
              ? "All metadata removed"
              : `${results.length} images cleaned`
          }
          subtitle="Re-encoded locally with zero EXIF, GPS, IPTC, or XMP tags."
        >
          <div className="mb-4 max-h-60 space-y-1.5 overflow-y-auto pr-1">
            {results.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-800"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.outputName}</p>
                  <p className="font-mono text-[11px] text-zinc-500">
                    {formatBytes(r.originalSize)} → {formatBytes(r.outputSize)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge variant="success">Clean</Badge>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => downloadBlob(r.blob, r.outputName)}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            {results.length === 1 ? (
              <Button
                variant="accent"
                className="flex-1"
                onClick={() => downloadBlob(results[0].blob, results[0].outputName)}
              >
                <Download className="h-4 w-4" />
                Download clean image
              </Button>
            ) : (
              <Button
                variant="accent"
                className="flex-1"
                onClick={() => void downloadResultsAsZip(results, "img11-clean.zip")}
              >
                <Archive className="h-4 w-4" />
                Download clean ZIP ({results.length})
              </Button>
            )}
            <Button variant="outline" onClick={() => setResults(null)}>
              Back to report
            </Button>
          </div>
        </ResultShell>
      ) : (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <div>
                <p className="text-sm font-semibold">
                  {items.length} {items.length === 1 ? "image" : "images"} scanned
                </p>
                <p className="text-xs text-zinc-500">
                  {gpsCount > 0
                    ? `${gpsCount} contain embedded GPS location coordinates.`
                    : "No GPS coordinates detected. Strip to remove any remaining camera/XMP headers."}
                </p>
              </div>
            </div>
            <Button variant="accent" onClick={handleStrip}>
              <Trash2 className="h-4 w-4" />
              Strip All Metadata
            </Button>
          </Card>

          <div className="space-y-3">
            {items.map((item, idx) => (
              <Card key={`${item.file.name}-${idx}`} className="p-4">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{item.file.name}</p>
                    <p className="font-mono text-[11px] text-zinc-500">
                      {formatBytes(item.file.size)} · {item.meta?.rawCount ?? 0} tags detected
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {item.meta?.hasGps ? (
                      <Badge variant="danger">
                        <MapPin className="h-3 w-3" />
                        GPS Found
                      </Badge>
                    ) : item.meta?.hasExif ? (
                      <Badge variant="warning">Metadata Found</Badge>
                    ) : (
                      <Badge variant="success">No EXIF</Badge>
                    )}
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {item.meta && item.meta.entries.length > 0 && (
                  <div className="grid gap-1.5 border-t border-zinc-200 pt-3 sm:grid-cols-2 dark:border-zinc-800">
                    {item.meta.entries.map((entry, eIdx) => (
                      <div
                        key={eIdx}
                        className="flex items-center justify-between gap-3 rounded-lg bg-zinc-50 px-2.5 py-1.5 text-xs dark:bg-zinc-950/60"
                      >
                        <span className="text-zinc-500">{entry.label}</span>
                        <span className="truncate font-mono text-[11px] font-medium text-zinc-900 dark:text-zinc-100">
                          {entry.value}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            ))}
          </div>
        </div>
      )}
    </ToolShell>
  );
}
