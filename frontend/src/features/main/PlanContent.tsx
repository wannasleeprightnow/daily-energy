import type { ReactNode } from "react";
import type { ActionResponse } from "@/api/types";

import { m } from "framer-motion";

import { AnimatedNumber, EmptyState, ProgressRing, Spinner } from "@/ui";
import { listItemVariants } from "@/ui/motion";
import { formatClock } from "@/lib/dates";
import { MACROS } from "@/lib/nutrition";

/**
 * Shared content building blocks for the Today / Plan / History screens
 * captured from the Figma `сегодня питание` / `будущее питание` frames.
 */

const CARD_BG = "#272727";
const gramsFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });

/**
 * One horizontal action/food row — 292×40 r15 `#383838`.
 * Animates in with a capped stagger (see `listItemVariants`): the delay is
 * derived from the row index but stops growing after a few rows, so long
 * lists never wait on a long cascade.
 */
export function ActionRow({
  action,
  index = 0,
  onEdit,
}: {
  action: ActionResponse;
  compact?: boolean;
  index?: number;
  onEdit?: (action: ActionResponse) => void;
}) {
  const rowClassName = `grid min-h-12 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-card bg-surface px-3 py-3 text-left ${onEdit && action.type === "Food" ? "active:bg-surface2" : ""}`;
  const content = (
    <>
      <span className="text-caption text-muted tabular-nums">
        {formatClock(action.date)}
      </span>
      <span className="text-caption text-muted tabular-nums">
        {action.calories} ккал
      </span>
      <span className="col-span-2 min-w-0 break-words text-bodySm text-on [overflow-wrap:anywhere]">{action.activity_name}</span>
      {action.type === "Food" && (
        <span className="col-span-2 flex flex-wrap gap-x-3 gap-y-1 text-caption text-muted tabular-nums">
          {action.weight_grams != null && <span>Вес: {gramsFormat.format(action.weight_grams)} г</span>}
          {MACROS.map(({ key, label }) => (
             <span key={key}>{label}: {action[key] == null ? "—" : `${gramsFormat.format(action[key])} г`}</span>
          ))}
        </span>
      )}
    </>
  );

  return (
    <m.li animate="visible" custom={index} initial="hidden" variants={listItemVariants}>
      {action.type === "Food" && onEdit ? (
        <button
          aria-label={`Редактировать блюдо: ${action.activity_name}`}
          className={`${rowClassName} focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent`}
          type="button"
          onClick={() => onEdit(action)}
        >
          {content}
        </button>
      ) : <div className={rowClassName}>{content}</div>}
    </m.li>
  );
}

/** The action/food history list inside the content card. */
export function ActionList({
  actions,
  emptyLabel,
  compact = false,
  onEdit,
}: {
  actions?: ActionResponse[];
  emptyLabel: string;
  compact?: boolean;
  onEdit?: (action: ActionResponse) => void;
}) {
  if (!actions?.length) {
    return <EmptyState>{emptyLabel}</EmptyState>;
  }

  return (
    <ul className={`flex flex-col ${compact ? "gap-2 px-0 py-1.5" : "gap-2 p-4"}`}>
      {actions.map((a, index) => (
        <ActionRow key={a.id} action={a} compact={compact} index={index} onEdit={onEdit} />
      ))}
    </ul>
  );
}

/** Semicircular progress + "N kcal remaining" label. */
export function ProgressRingBlock({
  remaining,
  target,
  isLoading,
  size = 126,
  showConsumedProgress = false,
  mutedProgress = false,
  unavailableLabel = "План не создан",
}: {
  remaining: number | null;
  target: number | null;
  isLoading: boolean;
  size?: number;
  showConsumedProgress?: boolean;
  mutedProgress?: boolean;
  unavailableLabel?: string;
}) {
  const fraction = remaining === null || !target ? 0 : remaining / target;
  const progress = Math.max(0, Math.min(1, showConsumedProgress ? 1 - fraction : fraction));

  return (
    <ProgressRing
      lowerLabel={showConsumedProgress}
      mutedProgress={mutedProgress}
      progress={progress}
      size={size}
      thickness={6}
    >
      <span className={`text-center text-on/90 ${size < 120 ? "text-[13px] leading-[15px]" : size >= 130 ? "text-[18px] leading-[21px]" : "text-[15px] leading-[19px]"}`}>
        {isLoading ? (
          "Загрузка…"
        ) : remaining === null ? (
          unavailableLabel
        ) : (
          <>
            <AnimatedNumber value={Math.abs(remaining)} /> ккал
            <br />
            {remaining < 0 ? "сверх нормы" : "осталось"}
          </>
        )}
      </span>
    </ProgressRing>
  );
}

/** The "Совет от ИИ-помощника" card — 292×118 r15 `#d9d9d9`. */
export function AiAdviceCard({ children }: { children: ReactNode; large?: boolean }) {
  return (
    <details className="rounded-input bg-surface px-3 text-bodySm text-on">
      <summary className="min-h-12 cursor-pointer content-center font-medium text-accent">Совет Рафика</summary>
      <p className="whitespace-pre-wrap break-words pb-3 leading-relaxed [overflow-wrap:anywhere]">{children}</p>
    </details>
  );
}

/** Loading slot inside the content card. */
export function CardLoading() {
  return (
    <div className="flex items-center justify-center py-12">
      <Spinner size={24} />
    </div>
  );
}

/** Placeholder shown in the plan card until automatic generation completes. */
export function PlanLoading() {
  return (
    <div aria-live="polite" className="flex min-h-[150px] items-center justify-center gap-3 text-on/70">
      <Spinner size={28} />
      <span className="text-bodySm">Готовим план…</span>
    </div>
  );
}

export { CARD_BG };
