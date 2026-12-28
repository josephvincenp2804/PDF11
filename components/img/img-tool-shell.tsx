"use client";

import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  RotateCcw,
  X,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ImgToolIcon } from "@/components/img/img-tool-icon";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/controls";
import { IMG_TOOL_BY_ID, type ImgToolId } from "@/lib/img-tools-registry";
import { cn } from "@/lib/utils";

export function ToolShell({
  toolId,
  children,
  onReset,
  showReset,
}: {
  toolId: ImgToolId;
  children: ReactNode;
  onReset?: () => void;
  showReset?: boolean;
}) {
  const tool = IMG_TOOL_BY_ID[toolId];

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-5 sm:py-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/img"
            aria-label="Back to IMG11 tools"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>

          <span
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset",
              tool.iconBgClass
            )}
          >
            <ImgToolIcon id={tool.id} className="h-4 w-4" />
          </span>

          <h1 className="truncate text-base font-semibold tracking-tight text-zinc-950 sm:text-lg dark:text-zinc-50">
            {tool.shortTitle}
          </h1>
        </div>

        {showReset && onReset && (
          <Button variant="ghost" size="sm" onClick={onReset}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
        )}
      </div>

      {children}
    </div>
  );
}

export function ProcessingCard({
  percent,
  label,
  detail,
  onCancel,
}: {
  percent: number;
  label: string;
  detail?: string;
  onCancel?: () => void;
}) {
  return (
    <Card className="mx-auto max-w-md p-6 text-center">
      <Loader2 className="mx-auto mb-3 h-6 w-6 animate-spin text-zinc-900 dark:text-zinc-100" />
      <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
        {label}
      </p>
      {detail && (
        <p className="mt-0.5 font-mono text-[11px] text-zinc-500">{detail}</p>
      )}
      <div className="mt-4 space-y-1.5">
        <Progress value={percent} indicatorClassName="bg-sky-600 dark:bg-sky-500" />
        <p className="font-mono text-[11px] text-zinc-500">{Math.round(percent)}%</p>
      </div>
      {onCancel && (
        <Button variant="ghost" size="sm" className="mt-4" onClick={onCancel}>
          <X className="h-3.5 w-3.5" />
          Cancel
        </Button>
      )}
    </Card>
  );
}

export function ErrorAlert({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss?: () => void;
}) {
  return (
    <div
      role="alert"
      className="mb-4 flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
    >
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="cursor-pointer rounded p-0.5 hover:bg-red-100 dark:hover:bg-red-900/40"
          aria-label="Dismiss error"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export function ResultShell({
  title,
  subtitle,
  children,
  tone = "success",
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  tone?: "success" | "warning";
}) {
  return (
    <Card className="mx-auto max-w-lg p-5 sm:p-6">
      <div className="flex flex-col items-center text-center">
        <div
          className={cn(
            "mb-3 flex h-10 w-10 items-center justify-center rounded-xl",
            tone === "success"
              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
          )}
        >
          {tone === "success" ? (
            <CheckCircle2 className="h-5 w-5" />
          ) : (
            <AlertCircle className="h-5 w-5" />
          )}
        </div>
        <h2 className="text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {subtitle}
          </p>
        )}
      </div>

      <div className="mt-5">{children}</div>
    </Card>
  );
}
