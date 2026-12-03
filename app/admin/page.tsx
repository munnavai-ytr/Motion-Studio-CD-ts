"use client";

import dynamic from "next/dynamic";
import { ScreenSkeleton } from "@/components/ui/Skeleton";

const AdminScreen = dynamic(
  () => import("@/components/screens/AdminScreen"),
  {
    loading: () => (
      <div className="min-h-dvh bg-[var(--bg-canvas)] px-4 py-8 max-w-[1000px] mx-auto">
        <ScreenSkeleton />
      </div>
    ),
  }
);

export default function AdminPage() {
  return <AdminScreen />;
}
