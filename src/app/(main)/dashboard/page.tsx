"use client";

import Link from "next/link";
import { Settings as SettingsIcon } from "lucide-react";

import { HotBoardGrid } from "@/components/dashboard/HotBoardGrid";

export default function DashboardPage() {
  return (
    <div className="space-y-4">
      <div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">热榜</h1>
          </div>
          <Link
            href="/dashboard/settings"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3.5 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
          >
            <SettingsIcon className="h-4 w-4" />
            选择热榜源
          </Link>
        </div>
      </div>
      <HotBoardGrid />
    </div>
  );
}
