import { cn } from "@/lib/utils";

export function BrandLogo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 select-none", className)}>
      <span className="flex h-6.5 w-6.5 items-center justify-center rounded-md bg-zinc-900 dark:bg-zinc-50">
        <span className="flex items-center gap-[2.5px]">
          <span className="h-3.5 w-[3px] rounded-[1px] bg-rose-500" />
          <span className="h-3.5 w-[3px] rounded-[1px] bg-white dark:bg-zinc-900" />
        </span>
      </span>
      <span className="text-[15px] font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
        PDF<span className="text-rose-600 dark:text-rose-500">11</span>
      </span>
    </span>
  );
}
