import { Navigate, Route, Routes } from "react-router-dom";
import { lazy, Suspense } from "react";

import { MainLayout } from "@/features/main/MainLayout";
import { TodayPage } from "@/features/main/TodayPage";
import { PlanPage } from "@/features/plan/PlanPage";
import { HistoryPage } from "@/features/history/HistoryPage";
import { Spinner } from "@/ui";
import { ProfilePage } from "@/features/profile/ProfilePage";
import { EditProfilePage } from "@/features/profile/EditProfilePage";
import { CalendarPage } from "@/features/profile/CalendarPage";

const ChatPage = lazy(() => import("@/features/ai-chat/ChatPage").then((module) => ({ default: module.ChatPage })));

interface AppRoutesProps {
  utgid: number;
  planError?: Error | null;
  retryPlan: () => void;
}

export function AppRoutes({ utgid, planError, retryPlan }: AppRoutesProps) {
  return (
    <Routes>
      <Route element={<MainLayout planError={planError} retryPlan={retryPlan} utgid={utgid} />}>
        <Route index element={<Navigate replace to="today/food" />} />
        <Route element={<TodayPage utgid={utgid} />} path="today/:kind" />
        <Route element={<PlanPage utgid={utgid} />} path="plan/:kind" />
        <Route element={<HistoryPage utgid={utgid} />} path="history/:kind" />
        <Route element={<CalendarPage utgid={utgid} />} path="calendar" />
        <Route element={<Suspense fallback={<div aria-label="Загружаем чат" className="flex min-h-48 items-center justify-center" role="status"><Spinner /></div>}><ChatPage /></Suspense>} path="chat" />
        <Route element={<ProfilePage utgid={utgid} />} path="profile" />
        <Route element={<EditProfilePage utgid={utgid} />} path="profile/edit" />
        <Route element={<Navigate replace to="today/food" />} path="*" />
      </Route>
    </Routes>
  );
}
