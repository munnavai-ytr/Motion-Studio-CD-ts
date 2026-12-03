import * as React from "react";
import { cn } from "@/lib/utils";

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "skeleton-pulse rounded-[10px] bg-[var(--bg-raised)]",
        className
      )}
      {...props}
    />
  );
}

export function ScreenSkeleton() {
  return (
    <div className="flex flex-col gap-5 py-2" aria-busy="true">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <Skeleton className="h-12 w-full" />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <Skeleton className="h-56 w-full rounded-[14px]" />
        <Skeleton className="h-56 w-full rounded-[14px]" />
        <Skeleton className="h-56 w-full rounded-[14px] hidden lg:block" />
      </div>
    </div>
  );
}
