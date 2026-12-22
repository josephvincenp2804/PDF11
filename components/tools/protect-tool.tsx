"use client";

import {
  Download,
  Eye,
  EyeOff,
  Lock,
  RotateCcw,
  ShieldCheck,
  Unlock,
} from "lucide-react";
import { useCallback, useState } from "react";
import { useHandoffEffect } from "@/components/providers/file-handoff-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/controls";
import { Input, Label } from "@/components/ui/input";
import { FileDropzone } from "@/components/workspace/file-dropzone";
import {
  ErrorAlert,
  ProcessingCard,
  ResultShell,
  ToolShell,
} from "@/components/workspace/tool-shell";
import { protectPdf, unlockPdf } from "@/lib/pdf";
import {
  cn,
  downloadBytes,
  formatBytes,
  sanitizeFilename,
  stripExtension,
} from "@/lib/utils";

type Mode = "protect" | "unlock";

export function ProtectTool() {
  const [mode, setMode] = useState<Mode>("protect");
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [allowPrinting, setAllowPrinting] = useState(true);
  const [allowCopying, setAllowCopying] = useState(true);
  const [allowModifying, setAllowModifying] = useState(false);

  const [stage, setStage] = useState<"upload" | "configure" | "processing" | "done">("upload");
  const [progress, setProgress] = useState({ percent: 0, label: "" });
  const [error, setError] = useState<string | null>(null);
  const [outputBytes, setOutputBytes] = useState<Uint8Array | null>(null);
  const [doneSubtitle, setDoneSubtitle] = useState("");

  const loadFile = useCallback(async (f: File) => {
    setError(null);
    setOutputBytes(null);
    const arr = new Uint8Array(await f.arrayBuffer());
    setFile(f);
    setBytes(arr);
    setPassword("");
    setConfirmPassword("");
    setStage("configure");
  }, []);

  useHandoffEffect("protect", (files) => {
    if (files[0]) void loadFile(files[0]);
  });

  const handleReset = () => {
    setFile(null);
    setBytes(null);
    setPassword("");
    setConfirmPassword("");
    setOwnerPassword("");
    setOutputBytes(null);
    setError(null);
    setStage("upload");
  };

  const handleSubmit = async () => {
    if (!bytes || !file) return;
    setError(null);

    if (mode === "protect") {
      if (password.length < 1) {
        setError("Enter a password to encrypt this PDF.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
      setStage("processing");
      setProgress({ percent: 15, label: "Encrypting PDF locally…" });
      try {
        const encrypted = await protectPdf(bytes, {
          userPassword: password,
          ownerPassword: ownerPassword || undefined,
          allowPrinting,
          allowCopying,
          allowModifying,
          onProgress: (p) => setProgress({ percent: p.percent, label: p.label }),
        });
        setOutputBytes(encrypted);
        setDoneSubtitle(
          `Encrypted with 128-bit RC4 PDF security (${formatBytes(encrypted.byteLength)}). Your password never left this browser.`
        );
        setStage("done");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Encryption failed.");
        setStage("configure");
      }
    } else {
      setStage("processing");
      setProgress({ percent: 10, label: "Unlocking PDF locally…" });
      try {
        const res = await unlockPdf(bytes, {
          password,
          onProgress: (p) => setProgress({ percent: p.percent, label: p.label }),
        });
        setOutputBytes(res.bytes);
        setDoneSubtitle(
          res.wasEncrypted
            ? `Decrypted ${res.pageCount} page${res.pageCount === 1 ? "" : "s"} and removed password protection (${formatBytes(res.bytes.byteLength)}).`
            : `This PDF was not password-protected; saved a clean copy (${formatBytes(res.bytes.byteLength)}).`
        );
        setStage("done");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Decryption failed.");
        setStage("configure");
      }
    }
  };

  const baseName = file ? sanitizeFilename(stripExtension(file.name)) : "pdf11";

  return (
    <ToolShell
      toolId="protect"
      showReset={stage !== "upload"}
      onReset={handleReset}
    >
      {/* Mode Switcher */}
      {stage !== "done" && stage !== "processing" && (
        <div className="mb-6 flex justify-center">
          <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => {
                setMode("protect");
                setError(null);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-all cursor-pointer",
                mode === "protect"
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400"
              )}
            >
              <Lock className="h-3.5 w-3.5" />
              Protect (Encrypt)
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("unlock");
                setError(null);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-all cursor-pointer",
                mode === "unlock"
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400"
              )}
            >
              <Unlock className="h-3.5 w-3.5" />
              Unlock (Decrypt)
            </button>
          </div>
        </div>
      )}

      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

      {stage === "upload" && (
        <FileDropzone
          accept="application/pdf,.pdf"
          acceptLabel="PDF"
          title={mode === "protect" ? "Drop PDF to lock" : "Drop PDF to unlock"}
          subtitle=""
          onFiles={(files) => {
            if (files[0]) void loadFile(files[0]);
          }}
        />
      )}

      {stage === "configure" && file && (
        <Card className="mx-auto max-w-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {mode === "protect" ? (
                <Lock className="h-4.5 w-4.5" />
              ) : (
                <Unlock className="h-4.5 w-4.5" />
              )}
              {mode === "protect" ? "Encrypt Document" : "Remove Password"}
            </CardTitle>
            <p className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
              {file.name} · {formatBytes(file.size)}
            </p>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="pdf-password">
                {mode === "protect" ? "Open Password" : "Current PDF Password"}
              </Label>
              <div className="relative">
                <Input
                  id="pdf-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === "protect" ? "Enter a strong password" : "Enter PDF password"
                  }
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Toggle password visibility"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {mode === "protect" && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="pdf-password-confirm">Confirm Password</Label>
                  <Input
                    id="pdf-password-confirm"
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pdf-owner-pw">
                    Owner Password <span className="text-zinc-400">(optional)</span>
                  </Label>
                  <Input
                    id="pdf-owner-pw"
                    type={showPassword ? "text" : "password"}
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    placeholder="Defaults to open password"
                  />
                </div>

                <div className="space-y-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Permissions
                  </p>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-zinc-800 dark:text-zinc-200">
                      Allow Printing
                    </span>
                    <Switch
                      checked={allowPrinting}
                      onCheckedChange={setAllowPrinting}
                      label="Allow printing"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-zinc-800 dark:text-zinc-200">
                      Allow Text &amp; Image Copying
                    </span>
                    <Switch
                      checked={allowCopying}
                      onCheckedChange={setAllowCopying}
                      label="Allow copying"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-zinc-800 dark:text-zinc-200">
                      Allow Modifying Content
                    </span>
                    <Switch
                      checked={allowModifying}
                      onCheckedChange={setAllowModifying}
                      label="Allow modifying"
                    />
                  </div>
                </div>
              </>
            )}

            {mode === "unlock" && (
              <p className="rounded-xl bg-zinc-100/80 p-3 text-xs text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
                Note: Only unlock PDFs you own or have permission to access. Decrypted
                pages are re-rendered cleanly in high resolution via pdf.js and rebuilt
                without encryption.
              </p>
            )}

            <div className="flex items-center gap-2 text-[11px] text-emerald-700 dark:text-emerald-400 pt-1">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>Your password and PDF are never sent to any server.</span>
            </div>

            <Button
              variant="accent"
              size="lg"
              className="w-full"
              onClick={() => void handleSubmit()}
            >
              {mode === "protect" ? (
                <>
                  <Lock className="h-4 w-4" />
                  Encrypt &amp; Protect PDF
                </>
              ) : (
                <>
                  <Unlock className="h-4 w-4" />
                  Unlock PDF
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {stage === "processing" && (
        <ProcessingCard percent={progress.percent} label={progress.label} />
      )}

      {stage === "done" && outputBytes && (
        <ResultShell
          title={mode === "protect" ? "PDF protected!" : "PDF unlocked!"}
          subtitle={doneSubtitle}
        >
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button
              variant="accent"
              size="lg"
              className="flex-1"
              onClick={() =>
                downloadBytes(
                  outputBytes,
                  `${baseName}-${mode === "protect" ? "protected" : "unlocked"}.pdf`
                )
              }
            >
              <Download className="h-4 w-4" />
              Download {mode === "protect" ? "Protected" : "Unlocked"} PDF
            </Button>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="mx-auto mt-4 flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Process another PDF &amp; clear memory
          </button>
        </ResultShell>
      )}
    </ToolShell>
  );
}

