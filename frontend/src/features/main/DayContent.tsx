import type { ActionResponse, ActionType } from "@/api/types";

import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import {
  ActionList,
  AiAdviceCard,
  CardLoading,
  PlanLoading,
  ProgressRingBlock,
} from "./PlanContent";
import { AddEntrySheet } from "./AddEntrySheet";
import { DailyMacros } from "./DailyMacros";

import { SegmentToggle } from "@/ui";
import { QueryNotice } from "@/ui/QueryNotice";
import { useActions } from "@/hooks/useActions";
import { useIsEnsuringPlan, useIsRefreshingFuturePlan, usePlans } from "@/hooks/usePlans";
import { useUser } from "@/hooks/useUser";
import { getPlanProfileKey } from "@/lib/profile";
import { resolveMacroGoals } from "@/lib/nutrition";
import calendarIcon from "@/assets/icons/calendar.svg";
import foodIcon from "@/assets/icons/food.svg";
import plusIcon from "@/assets/icons/plus.svg";
import runningIcon from "@/assets/icons/running.svg";
import {
  dayRange,
  formatDateWithMonth,
  nowStartOfDay,
} from "@/lib/dates";


interface DayContentProps {
  utgid: number;
  /** How the header is labelled. */
  mode: "today" | "plan" | "history";
}

/**
 * The content body shared by the Today / Plan / History screens.
 * Handles the Food/Activity toggle, the progress ring, the AI advice and the
 * action list. Date anchoring:
 *  - today   -> start of today
 *  - plan    -> the day picked via the calendar
 *  - history -> the day picked via the calendar (or yesterday)
 */
export function DayContent({ utgid, mode }: DayContentProps) {
  const navigate = useNavigate();
  const { kind = "food" } = useParams();
  const [addOpen, setAddOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<ActionResponse>();
  const [formSession, setFormSession] = useState(0);
  const openEntry = (entry?: ActionResponse) => {
    setSelectedEntry(entry);
    setFormSession((session) => session + 1);
    setAddOpen(true);
  };
  const activityType: ActionType = kind === "activity" ? "Activity" : "Food";

  // Allow a specific day to be picked from the calendar screen.
  const stored = readDayFromStorage(utgid);
  const anchor = useMemo(() => {
    const today = nowStartOfDay();

    if (mode === "today") return today;
    if (stored && stored.mode !== "today") return stored.date;
    if (mode === "history") {
      const d = new Date(today);

      d.setDate(d.getDate() - 1);

      return d;
    }
    const d = new Date(today);

    d.setDate(d.getDate() + 1);

    return d;
  }, [mode, stored, utgid]);

  const range = useMemo(() => dayRange(anchor), [anchor]);
  const { data: actions, isLoading: actionsLoading, isError: actionsError, refetch: retryActions } = useActions(
    utgid,
    range,
    activityType,
  );
  const { data: plans, isLoading: plansLoading, isError: plansError, refetch: retryPlans } = usePlans(
    utgid,
    range,
    activityType,
  );
  const isEnsuringPlan = useIsEnsuringPlan(utgid);
  const { data: user } = useUser(utgid);
  const profileKey = getPlanProfileKey(user);
  const isRefreshingForProfile = useIsRefreshingFuturePlan(utgid, profileKey);
  const today = nowStartOfDay();
  const lastPlanDay = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 6);
  const isFuturePlanDay = anchor > today && anchor <= lastPlanDay;
  const showPlanLoading =
    plansLoading ||
    (!plans?.length && isEnsuringPlan) ||
    (isRefreshingForProfile && isFuturePlanDay);

  const target = plans?.[0]
    ? activityType === "Food"
      ? plans[0].calories_to_consume
      : plans[0].calories_to_burn
    : null;
  const consumed = actions === undefined ? null : actions.reduce((s, a) => s + a.calories, 0);
  const remaining = target === null || consumed === null ? null : activityType === "Food" ? target - consumed : Math.max(0, target - consumed);
  const recommendation = plans?.[0]?.recommendation.trim();

  const isAnchorToday =
    anchor.getFullYear() === today.getFullYear() &&
    anchor.getMonth() === today.getMonth() &&
    anchor.getDate() === today.getDate();
  const title =
    mode === "today" || (mode === "plan" && isAnchorToday)
      ? "Сегодня"
      : mode === "history"
         ? "История"
         : "План";
  const isActivity = activityType === "Activity";

  return (
    <div className="flex min-h-full flex-1 flex-col px-5 pt-6">
      <DayHeader
        date={formatDateWithMonth(anchor.getTime() / 1000)}
        kind={activityType}
        title={title}
        onCalendar={() => navigate("/calendar", { state: { kind: activityType } })}
        onKindChange={(k) =>
          navigate(`/${mode}/${k === "Food" ? "food" : "activity"}`, {
            replace: false,
          })
        }
      />

      <div className="mt-5 flex flex-1 flex-col gap-4">
        {plansError && <QueryNotice retry={() => void retryPlans()}>{plans ? "Не удалось обновить план. Показаны сохранённые данные." : "Не удалось загрузить план."}</QueryNotice>}
        <section className="rounded-card bg-card p-4">
          {showPlanLoading && !plansError ? (
            <PlanLoading />
          ) : (
            <>
              <div className="flex items-center justify-around gap-3">
                <img
                  alt=""
                  aria-hidden="true"
                  className="h-16 w-12 shrink-0 object-contain"
                  src={isActivity ? runningIcon : foodIcon}
                />
                <ProgressRingBlock
                  showConsumedProgress
                  isLoading={false}
                  remaining={remaining}
                  size={132}
                  target={target}
                  unavailableLabel={actions === undefined && target !== null ? "Нет данных о записях" : plansError ? "План недоступен" : undefined}
                />
              </div>
              {recommendation && (
                <div className="mt-2">
                  <AiAdviceCard large>{recommendation}</AiAdviceCard>
                </div>
              )}
            </>
          )}
        </section>
        {!isActivity && mode === "today" && actions !== undefined && (
          <DailyMacros actions={actions} goals={user ? resolveMacroGoals(user, target) : {}} />
        )}
        <section className="flex flex-1 flex-col rounded-card bg-card p-4">
          {actionsError && <QueryNotice retry={() => void retryActions()}>{actions ? "Не удалось обновить записи. Показаны сохранённые данные." : "Не удалось загрузить записи."}</QueryNotice>}
          {(!actionsError || actions !== undefined) && (
          <HistorySection
            compact
            actions={actions}
            actionsLoading={actionsLoading}
            onAdd={() => openEntry()}
            onEdit={openEntry}
          />
          )}
        </section>
      </div>

      <AddEntrySheet
        key={formSession}
        date={anchor}
        entry={selectedEntry}
        open={addOpen}
        type={activityType}
        utgid={utgid}
        onClose={() => setAddOpen(false)}
      />
    </div>
  );
}

function HistorySection({
  actions,
  actionsLoading,
  onAdd,
  onEdit,
  compact = false,
}: {
  actions?: import("@/api/types").ActionResponse[];
  actionsLoading: boolean;
  onAdd: () => void;
  onEdit: (action: ActionResponse) => void;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "flex flex-1 flex-col" : "rounded-card bg-[#272727]"}>
      <div className={`flex items-center justify-between ${compact ? "px-0" : "px-4"} pt-1`}>
        <h2 className="text-h2 text-on">
          Записи
        </h2>
        <button
          aria-label="Добавить"
          className="flex min-h-12 items-center justify-center gap-2 rounded-input px-2 text-bodySm text-accent active:bg-surface"
          type="button"
          onClick={onAdd}
        >
          <img alt="" aria-hidden="true" className="h-5 w-5" src={plusIcon} />
          <span>Добавить</span>
        </button>
      </div>
      <div
        aria-label={compact ? "История за день" : undefined}
        className={compact ? "flex-1" : ""}
      >
        {actionsLoading ? (
          <CardLoading />
        ) : (
          <ActionList actions={actions} compact={compact} emptyLabel="Записей пока нет. Нажми «Добавить», чтобы начать." onEdit={onEdit} />
        )}
      </div>
    </div>
  );
}

function DayHeader({
  title,
  date,
  kind,
  onKindChange,
  onCalendar,
}: {
  title: string;
  date: string;
  kind: ActionType;
  onKindChange: (k: ActionType) => void;
  onCalendar: () => void;
}) {
  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-h1 text-on">{title}</h1>
          <p className="mt-1 text-bodySm text-muted">{date}</p>
        </div>
        <button
          aria-label="Календарь"
          className="flex h-11 w-11 shrink-0 items-center justify-center"
          type="button"
          onClick={onCalendar}
        >
          <img alt="" aria-hidden="true" className="h-7 w-7" src={calendarIcon} />
        </button>
      </div>
      <SegmentToggle items={[{ value: "Food", label: "Питание" }, { value: "Activity", label: "Активность" }]} value={kind} onChange={onKindChange} />
    </div>
  );
}

interface StoredDay {
  date: Date;
  mode: string;
}

function readDayFromStorage(utgid: number): StoredDay | null {
  try {
    const raw = window.localStorage.getItem(`daily-energy:day:${utgid}`);

    if (!raw) return null;
    const { timestamp, mode } = JSON.parse(raw) as {
      timestamp: number;
      mode: string;
    };

    return { date: new Date(timestamp * 1000), mode };
  } catch {
    return null;
  }
}

/** Store the date picked on the calendar screen so Today/Plan/History honour it. */
export function writeDayPick(
  utgid: number,
  date: Date,
  mode: "today" | "plan" | "history",
): void {
  try {
    window.localStorage.setItem(
      `daily-energy:day:${utgid}`,
      JSON.stringify({ timestamp: Math.floor(date.getTime() / 1000), mode }),
    );
  } catch {
    /* storage unavailable — ignore */
  }
}

export { formatDateWithMonth };
