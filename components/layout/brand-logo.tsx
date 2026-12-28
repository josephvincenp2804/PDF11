import { cn } from "@/lib/utils";

export function BrandLogo({
  className,
  mode = "pdf",
}: {
  className?: string;
  mode?: "pdf" | "img";
}) {
  const isImg = mode === "img";
  return (
    <span className={cn("inline-flex items-center gap-2 select-none", className)}>
      <span className="flex h-6.5 w-6.5 items-center justify-center rounded-md bg-zinc-900 dark:bg-zinc-50">
        <span className="flex items-center gap-[2.5px]">
          <span
            className={cn(
              "h-3.5 w-[3px] rounded-[1px]",
              isImg ? "bg-sky-500" : "bg-rose-500"
            )}
          />
          <span className="h-3.5 w-[3px] rounded-[1px] bg-white dark:bg-zinc-900" />
        </span>
      </span>
      <span className="text-[15px] font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
        {isImg ? "IMG" : "PDF"}
        <span
          className={cn(
            isImg
              ? "text-sky-600 dark:text-sky-400"
              : "text-rose-600 dark:text-rose-500"
          )}
        >
          11
        </span>
      </span>
    </span>
  );
}
