import type { ReactNode } from "react";

import clsx from "clsx";

export interface TabItem<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

interface SegmentToggleProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/**
 * Segmented pill control for the menu / undefined-switch on plan screens,
 * plus the nutrition↔activity toggle (Group 11, 112×42 r15).
 * Active segment is outlined with the accent; inactive stays transparent.
 */
export function SegmentToggle<T extends string>({
  items,
  value,
  onChange,
  className,
}: SegmentToggleProps<T>) {
  return (
    <div aria-label="Раздел дневника" className={clsx("flex w-full rounded-card bg-surface p-1", className)} role="group">
      {items.map((item) => {
        const active = item.value === value;

        return (
          <button
            key={item.value}
            aria-pressed={active}
            className={clsx(
              "flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 px-3 text-bodySm font-medium transition-colors active:bg-surface2",
              "rounded-card border",
              active
                ? "border-accent bg-field text-on"
                : "border-transparent bg-transparent text-muted",
            )}
            type="button"
            onClick={() => onChange(item.value)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
