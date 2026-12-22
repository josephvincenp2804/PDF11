"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import type { ToolId } from "@/lib/tools-registry";

interface PendingHandoff {
  toolId: ToolId;
  files: File[];
}

interface FileHandoffContextValue {
  setHandoff: (toolId: ToolId, files: File[]) => void;
  consumeHandoff: (toolId: ToolId) => File[] | null;
  clearHandoff: () => void;
}

const FileHandoffContext = createContext<FileHandoffContextValue | null>(null);

/**
 * Purely in-memory handoff allowing users to drop files on the PDF11 homepage
 * and open any tool with those files preloaded — zero disk or server storage.
 * Uses a ref so setting/consuming never triggers unnecessary tree re-renders.
 */
export function FileHandoffProvider({ children }: { children: ReactNode }) {
  const pendingRef = useRef<PendingHandoff | null>(null);

  const setHandoff = useCallback((toolId: ToolId, files: File[]) => {
    pendingRef.current = { toolId, files };
  }, []);

  const consumeHandoff = useCallback((toolId: ToolId): File[] | null => {
    const pending = pendingRef.current;
    if (!pending || pending.toolId !== toolId) return null;
    pendingRef.current = null;
    return pending.files;
  }, []);

  const clearHandoff = useCallback(() => {
    pendingRef.current = null;
  }, []);

  return (
    <FileHandoffContext.Provider value={{ setHandoff, consumeHandoff, clearHandoff }}>
      {children}
    </FileHandoffContext.Provider>
  );
}

export function useFileHandoff(): FileHandoffContextValue {
  const ctx = useContext(FileHandoffContext);
  if (!ctx) {
    throw new Error("useFileHandoff must be used within FileHandoffProvider");
  }
  return ctx;
}

export function useHandoffEffect(
  toolId: ToolId,
  onFiles: (files: File[]) => void | Promise<void>
): void {
  const { consumeHandoff } = useFileHandoff();
  const callbackRef = useRef(onFiles);

  useEffect(() => {
    callbackRef.current = onFiles;
  }, [onFiles]);

  useEffect(() => {
    const files = consumeHandoff(toolId);
    if (!files || files.length === 0) return;
    let active = true;
    queueMicrotask(() => {
      if (active) {
        void callbackRef.current(files);
      }
    });
    return () => {
      active = false;
    };
  }, [consumeHandoff, toolId]);
}
