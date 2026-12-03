"use client";

import dynamic from "next/dynamic";
import { AppShell } from "@/components/layout/AppShell";
import { ScreenSkeleton } from "@/components/ui/Skeleton";

const ProfileScreen = dynamic(
  () => import("@/components/screens/ProfileScreen"),
  {
    loading: () => <ScreenSkeleton />,
  }
);

export default function ProfilePage() {
  return (
    <AppShell>
      <ProfileScreen />
    </AppShell>
  );
}
