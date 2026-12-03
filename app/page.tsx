"use client";

import dynamic from "next/dynamic";
import { AppShell } from "@/components/layout/AppShell";
import { ScreenSkeleton } from "@/components/ui/Skeleton";

const HomeScreen = dynamic(() => import("@/components/screens/HomeScreen"), {
  loading: () => <ScreenSkeleton />,
});

export default function HomePage() {
  return (
    <AppShell>
      <HomeScreen />
    </AppShell>
  );
}
