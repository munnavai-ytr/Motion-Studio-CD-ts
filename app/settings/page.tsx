"use client";

import dynamic from "next/dynamic";
import { AppShell } from "@/components/layout/AppShell";
import { ScreenSkeleton } from "@/components/ui/Skeleton";
import { useApp } from "@/components/providers/AppProviders";

const SettingsScreen = dynamic(
  () => import("@/components/screens/SettingsScreen"),
  {
    loading: () => <ScreenSkeleton />,
  }
);

export default function SettingsPage() {
  const { t } = useApp();
  return (
    <AppShell pageTitle={t.settings.title}>
      <SettingsScreen />
    </AppShell>
  );
}
