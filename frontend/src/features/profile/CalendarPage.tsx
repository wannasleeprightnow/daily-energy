import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, m } from "framer-motion";
import { useLocation } from "react-router-dom";

import { WEEKDAYS_RU } from "./labels";

import { GhostButton } from "@/ui";
import { monthVariants } from "@/ui/motion";
import {
  ArrowLeftIcon,
  CrossIcon,
} from "@/ui/icons";
import { MONTHS_RU } from "@/constants";
import { writeDayPick } from "@/features/main/DayContent";
import { haptic } from "@/lib/telegram";
import { useTelegramBack } from "@/app/Navigation";

interface CalendarPageProps {
  utgid: number;
}

/**
 * Calendar screen (Figma `28:12`).
 *
 * Header "Июль 2025" (fs27/w500) with the CalendarEvent icon (36×36, `#f08629`),
 * a close (Cross 24×24) and a month switcher (ArrowLeft / ArrowRight). The grid
 * is 316×394 r15 `#272727`: weekday headers (Пн-Вс fs22/w500) plus day cells
 * rendered as 20×20 ellipses (`#383838`, selected with an accent outline).
 *
 * Picking a day stores it through `writeDayPick()` and routes to the plan or
 * history view for that day, mirroring the Figma flow.
 */
export function CalendarPage({ utgid }: CalendarPageProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const originKind = (location.state as { kind?: string } | null)?.kind === "Activity" ? "activity" : "food";

  useTelegramBack(() => navigate(-1), true, 10);
  const today = useMemo(() => new Date(), []);
  const [view, setView] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [selected, setSelected] = useState(() => ({
    year: today.getFullYear(),
    month: today.getMonth(),
    day: today.getDate(),
  }));
  /** Slide direction of the last month switch (-1 = back, 1 = forward). */
  const [direction, setDirection] = useState(0);

  const shiftMonth = (delta: number) => {
    setDirection(delta);
    setView((v) => new Date(v.getFullYear(), v.getMonth() + delta, 1));
  };

  const days = useMemo(() => monthGrid(view), [view]);

  const pickDay = (date: Date) => {
    setSelected({
      year: date.getFullYear(),
      month: date.getMonth(),
      day: date.getDate(),
    });
    // Past or today -> history; future -> plan (matches the day-content modes).
    const isPast =
      date.getTime() <
      new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const isToday = date.getTime() === new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const mode: "today" | "history" | "plan" = isToday ? "today" : isPast ? "history" : "plan";

    writeDayPick(utgid, date, mode);
    void navigate(`/${mode}/${originKind}`);
    haptic("success");
  };

  return (
    <div className="flex flex-col px-1 pt-6">
      <div className="mb-4 flex items-center justify-between gap-2 px-4">
        <h1 className="min-w-0 text-h2 text-on">
          {MONTHS_RU[view.getMonth()]} {view.getFullYear()}
        </h1>

        <GhostButton aria-label="Закрыть" onClick={() => navigate(-1)}>
          <CrossIcon size={24} />
        </GhostButton>
      </div>

      <div className="mt-4 flex w-full flex-col rounded-card bg-card py-4">
        <div className="mb-3 grid grid-cols-7">
          {WEEKDAYS_RU.map((wd) => (
            <span
              key={wd}
              className="text-center text-caption font-medium text-muted"
            >
              {wd}
            </span>
          ))}
        </div>

        <AnimatePresence custom={direction} initial={false} mode="wait">
          <m.div
            key={`${view.getFullYear()}-${view.getMonth()}`}
            animate="center"
            className="grid grid-cols-7 gap-y-2"
            custom={direction}
            exit="exit"
            initial="enter"
            variants={monthVariants}
          >
            {days.map((cell, i) => {
              if (!cell) return <span key={`empty-${i}`} aria-hidden />;
              const isSelected =
                selected.year === cell.getFullYear() &&
                selected.month === cell.getMonth() &&
                selected.day === cell.getDate();

              return (
                <button
                  key={cell.toISOString()}
                  aria-current={cell.toDateString() === today.toDateString() ? "date" : undefined}
                  aria-label={cell.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })}
                  aria-pressed={isSelected}
                  className="flex min-h-11 min-w-0 items-center justify-center rounded-input transition-colors active:bg-surface"
                  type="button"
                  onClick={() => pickDay(cell)}
                >
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-full border text-[14px] font-medium tabular-nums ${
                      isSelected
                        ? "border-accent bg-[#383838] text-on shadow-[0_0_6px_rgba(240,134,41,0.4)]"
                        : "border-transparent bg-[#383838] text-on/70"
                    }`}
                  >
                    {cell.getDate()}
                  </span>
                </button>
              );
            })}
          </m.div>
        </AnimatePresence>

        <div className="mt-4 flex items-center justify-between px-4">
          <GhostButton aria-label="Предыдущий месяц" onClick={() => shiftMonth(-1)}>
            <ArrowLeftIcon size={27} />
          </GhostButton>
          <GhostButton
            aria-label="Следующий месяц"
            className="rotate-180"
            onClick={() => shiftMonth(1)}
          >
            <ArrowLeftIcon size={27} />
          </GhostButton>
        </div>
      </div>
    </div>
  );
}

/**
 * Build a month grid aligned to Monday-first weeks.
 * Returns nulls for the leading blanks so the grid keeps its 7 columns.
 */
export function monthGrid(view: Date): (Date | null)[] {
  const year = view.getFullYear();
  const month = view.getMonth();
  const first = new Date(year, month, 1);
  // JS: 0 = Sunday … 6 = Saturday. We want Monday-first (0 = Monday).
  const lead = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: (Date | null)[] = [];

  for (let i = 0; i < lead; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);

  return cells;
}
