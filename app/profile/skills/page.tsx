"use client";

import dynamic from "next/dynamic";
import { AppShell } from "@/components/layout/AppShell";
import { ScreenSkeleton } from "@/components/ui/Skeleton";

const SkillLibraryScreen = dynamic(
  () => import("@/components/skills/SkillLibraryScreen"),
  {
    loading: () => <ScreenSkeleton />,
  }
);

export default function ProfileSkillsPage() {
  return (
    <AppShell>
      <SkillLibraryScreen />
    </AppShell>
  );
}
