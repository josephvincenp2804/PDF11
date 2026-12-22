"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

const emptySubscribe = () => () => {};

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const isDark = mounted && resolvedTheme === "dark";

  return (
    <Button
      variant="ghost"
      size="icon"
      type="button"
      aria-label="Toggle color theme"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="rounded-lg"
    >
      {mounted ? (
        isDark ? (
          <Sun className="h-4 w-4 text-zinc-300" />
        ) : (
          <Moon className="h-4 w-4 text-zinc-700" />
        )
      ) : (
        <span className="h-4 w-4" />
      )}
    </Button>
  );
}
