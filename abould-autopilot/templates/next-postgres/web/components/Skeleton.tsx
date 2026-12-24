import React from "react";

export interface SkeletonProps {
  className?: string;
  width?: string | number;
  height?: string | number;
  rounded?: "sm" | "md" | "lg" | "full";
}

const RADIUS_CLASS: Record<NonNullable<SkeletonProps["rounded"]>, string> = {
  sm: "rounded-sm",
  md: "rounded-md",
  lg: "rounded-xl",
  full: "rounded-full",
};

/**
 * Layout-matched loading placeholder. Match width, height, and rounded radius
 * to the real screen elements to prevent layout shift (CLS).
 * Respects prefers-reduced-motion automatically via motion-reduce:animate-none.
 */
export function Skeleton({ className = "", width, height, rounded = "md" }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse motion-reduce:animate-none bg-neutral-200 dark:bg-neutral-800 ${RADIUS_CLASS[rounded]} ${className}`}
      style={{ width, height }}
    />
  );
}
