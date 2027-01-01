import type { ReactNode } from "react";

import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, m } from "framer-motion";

import { writeDayPick } from "./DayContent";

import { AppShell, NavItem, TabBar, SegmentToggle } from "@/ui";
import { useNavigationGuard, useTelegramBack } from "@/app/Navigation";
import { easings, pageVariants } from "@/ui/motion";
import { apiErrorDetails } from "@/api/client";
import { formatDateWithMonth, nowStartOfDay } from "@/lib/dates";
import {
  CalendarIcon,
  ChatTabIcon,
  ProfileTabIcon,
} from "@/ui/icons";

interface MainLayoutProps {
  utgid: number;
  planError?: Error | null;
  retryPlan: () => void;
}

/**
 * The main app shell hosting Today/Plan/History/Chat/Profile inside a TabBar
 * (Fig. `сегодня питание` frames). Navigation targets are provided by the
 * child routes; this layout only draws the persistent chrome.
 */
export function MainLayout({ utgid, planError, retryPlan }: MainLayoutProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { requestLeave } = useNavigationGuard();

  useTelegramBack(() => requestLeave(() => navigate("/today/food")), !/^\/(today|chat|profile)$/.test(pathname) && !pathname.startsWith("/today/"));

  const chatActive = pathname.startsWith("/chat");
  const profileActive = pathname.startsWith("/profile");
  const dateActive = !chatActive && !profileActive;
  const [date, month] = formatDateWithMonth().split(" ");

  /** The date tab always opens the current day, discarding any calendar pick. */
  const openToday = () => requestLeave(() => {
    writeDayPick(utgid, nowStartOfDay(), "today");
    navigate("/today/food");
  });

  return (
    <AppShell className={chatActive ? "" : "with-tabs"}>
      <AnimatePresence>
        {planError && (
          <m.div
            key="plan-error"
            animate={{ opacity: 1, y: 0, transition: { duration: 0.24, ease: easings.out } }}
            className="fixed inset-x-0 top-[calc(var(--app-safe-top)+12px)] z-50 mx-auto w-[calc(100%-2rem)] max-w-[398px] rounded-card bg-card p-4 text-on shadow-lg"
            exit={{ opacity: 0, y: -16, transition: { duration: 0.16, ease: easings.smooth } }}
            initial={{ opacity: 0, y: -16 }} role="alert"
          >
            <p className="min-w-0 break-words text-bodySm text-danger" style={{ overflowWrap: "anywhere" }}>
              {planErrorSummary(planError)}
            </p>
            <button className="mt-3 min-h-11 rounded-card bg-accent px-4 text-bodySm font-medium" type="button" onClick={retryPlan}>
              Повторить
            </button>
            <details className="mt-2 text-caption text-on/70">
              <summary className="min-h-11 cursor-pointer content-center">Подробности ошибки</summary>
              <p className="max-h-24 overflow-y-auto break-words whitespace-pre-wrap" style={{ overflowWrap: "anywhere" }}>
                {apiErrorDetails(planError)}
              </p>
            </details>
          </m.div>
        )}
      </AnimatePresence>

      {/* Enter-only page transition keyed by screen (not by Food/Activity tab,
          so toggling the segment keeps the screen mounted and animates only
          the tab indicator + refreshed content). */}
      <m.div
        key={screenKey(pathname)}
        animate="visible"
        className="flex min-h-full flex-1 flex-col"
        initial="hidden"
        variants={pageVariants}
      >
        <Outlet />
      </m.div>

      <TabBar
        center={
          <NavItem
            active={chatActive}
            icon={<ChatTabIcon />}
            label="Чат"
            onClick={() => requestLeave(() => navigate("/chat"))}
          />
        }
        left={
          <button
            aria-current={dateActive ? "page" : undefined}
            aria-label="Открыть сегодняшний день"
            className={`flex min-h-12 min-w-[72px] flex-col items-center justify-center text-caption font-medium leading-5 active:opacity-60 ${dateActive ? "text-on" : "text-muted"}`}
            type="button"
            onClick={openToday}
          >
            <span>{date}</span>
            <span>{month}</span>
          </button>
        }
        right={
          <NavItem
            active={profileActive}
            icon={<ProfileTabIcon />}
            label="Профиль"
            onClick={() => requestLeave(() => navigate("/profile"))}
          />
        }
      />
    </AppShell>
  );
}

/**
 * Stable key for the page transition: the first path segment only, so
 * switching Food ↔ Activity inside a screen does not remount the page
 * (the tab indicator + content animate locally instead).
 */
function screenKey(pathname: string): string {
  return pathname.split("/").slice(0, 2).join("/") || "/";
}

function planErrorSummary(error: Error): string {
  // Keyword detection runs on the raw technical text: the user-facing
  // message is already translated to Russian and would hide these markers.
  const details = apiErrorDetails(error).toLowerCase();

  if (details.includes("429") || details.includes("rate limit") || details.includes("free-models-per-day")) {
    return "ИИ-сервис временно перегружен или достигнут лимит запросов. Попробуй позже.";
  }
  if (details.includes("timeout") || details.includes("timed out")) {
    return "ИИ-сервис не ответил вовремя. Попробуй ещё раз.";
  }

  return "Не удалось подготовить план. Попробуй ещё раз.";
}

/**
 * The Nutrition ↔ Activity segmented header used on Today/Plan/History.
 * Fig: title fs32 + segmented toggle (Group 9) + a calendar trigger.
 */
export function PlanHeader({
  title,
  kind,
  onKindChange,
}: {
  title: ReactNode;
  kind: "Food" | "Activity";
  onKindChange: (k: "Food" | "Activity") => void;
}) {
  const navigate = useNavigate();

  return (
    <div className="px-5 pt-6">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-h1 text-on">{title}</h1>
        <button
          aria-label="Календарь"
          className="flex h-11 w-11 items-center justify-center"
          type="button"
          onClick={() => navigate("/calendar")}
        >
          <CalendarIcon color="#f08629" size={26} />
        </button>
      </div>

      <SegmentToggle items={[{ value: "Food", label: "Питание" }, { value: "Activity", label: "Активность" }]} value={kind} onChange={onKindChange} />
    </div>
  );
}
