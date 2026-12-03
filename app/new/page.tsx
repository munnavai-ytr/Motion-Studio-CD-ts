"use client";

import dynamic from "next/dynamic";
import { AppShell } from "@/components/layout/AppShell";
import { ScreenSkeleton } from "@/components/ui/Skeleton";

const NewProjectScreen = dynamic(
  () => import("@/components/screens/NewProjectScreen"),
  {
    loading: () => <ScreenSkeleton />,
  }
);

export default function NewProjectPage() {
  return (
    <AppShell>
      <NewProjectScreen />
    </AppShell>
  );
}
