import * as React from "react";
import { cn } from "@/lib/utils";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  raised?: boolean;
  padding?: "none" | "sm" | "md" | "lg";
}

export function Card({
  raised = false,
  padding = "md",
  className,
  children,
  ...props
}: CardProps) {
  const paddingMap = {
    none: "",
    sm: "p-3",
    md: "p-4 sm:p-5",
    lg: "p-5 sm:p-6",
  };

  return (
    <div
      className={cn(
        "rounded-[14px] border border-[var(--border-subtle)]",
        raised ? "bg-[var(--bg-raised)]" : "bg-[var(--bg-surface)]",
        paddingMap[padding],
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
