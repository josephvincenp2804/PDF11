"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import type { ImgToolId } from "@/lib/img-tools-registry";

interface PendingHandoff {
  toolId: ImgToolId;
  files: File[];
}

interface ImgFileHandoffContextValue {
  setHandoff: (toolId: ImgToolId, files: File[]) => void;
  consumeHandoff: (toolId: ImgToolId) => File[] | null;
  clearHandoff: () => void;
}

const ImgFileHandoffContext = createContext<ImgFileHandoffContextValue | null>(null);

export function ImgFileHandoffProvider({ children }: { children: ReactNode }) {
  const pendingRef = useRef<PendingHandoff | null>(null);

  const setHandoff = useCallback((toolId: ImgToolId, files: File[]) => {
    pendingRef.current = { toolId, files };
  }, []);

  const consumeHandoff = useCallback((toolId: ImgToolId): File[] | null => {
    const pending = pendingRef.current;
    if (!pending || pending.toolId !== toolId) return null;
    pendingRef.current = null;
    return pending.files;
  }, []);

  const clearHandoff = useCallback(() => {
    pendingRef.current = null;
  }, []);

  return (
    <ImgFileHandoffContext.Provider value={{ setHandoff, consumeHandoff, clearHandoff }}>
      {children}
    </ImgFileHandoffContext.Provider>
  );
}

export function useImgFileHandoff(): ImgFileHandoffContextValue {
  const ctx = useContext(ImgFileHandoffContext);
  if (!ctx) {
    throw new Error("useImgFileHandoff must be used within ImgFileHandoffProvider");
  }
  return ctx;
}

export function useHandoffEffect(
  toolId: ImgToolId,
  onFiles: (files: File[]) => void | Promise<void>
): void {
  const { consumeHandoff } = useImgFileHandoff();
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
