"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  Database,
  RefreshCw,
  ShoppingCart,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { isFirebaseConfigured } from "@/lib/firebase";
import { NAV_MENUS } from "@/lib/navigation";

interface ComingSoonPageProps {
  menuLabel: string;
  title: string;
  description: string;
  collectionName: string;
  currentHref: string;
}

export function ComingSoonPage({
  menuLabel,
  title,
  description,
  collectionName,
  currentHref,
}: ComingSoonPageProps) {
  const router = useRouter();
  const firebaseReady = isFirebaseConfigured();

  const currentMenu = NAV_MENUS.find((m) => m.label === menuLabel);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Burnt-Orange Sub-header Bar (matching reference screenshots) */}
      <div className="bg-[#B8450E] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-[#9A380B]">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2 text-[11px] text-orange-100/90">
            <span>{menuLabel}</span>
            <span>/</span>
            <span className="font-semibold text-white">{title}</span>
            <span className="bg-[#8C3308] text-orange-50 text-[10px] font-semibold px-2 py-0.5 rounded border border-white/15">
              Coming Soon
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[17px] font-bold tracking-tight text-white">
              {title}
            </h1>
            <span className="bg-white text-[#B8450E] text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-xs">
              {collectionName}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => router.refresh()}
            className="bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-semibold px-3 py-1.5 rounded-md flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-slate-600" />
            <span>Refresh</span>
          </button>

          {currentHref !== "/sales/pos" && (
            <Link
              href="/sales/pos"
              className="bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-semibold px-3.5 py-1.5 rounded-md flex items-center gap-1.5 shadow-xs border border-green-900/20 transition-colors"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>Open POS Terminal</span>
            </Link>
          )}
        </div>
      </div>

      {/* Filter / Status Strip (matching reference screenshot) */}
      <div className="bg-white border-b border-slate-200 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <div className="flex items-center gap-3 text-slate-600">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <Database className="w-3.5 h-3.5 text-[#0284C7]" />
            Firestore Collection:
            <code className="bg-slate-100 text-slate-800 px-1.5 py-0.5 rounded font-mono text-[11px]">
              {collectionName}
            </code>
          </span>
          <span className="text-slate-300">|</span>
          {firebaseReady ? (
            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Firebase Connected
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
              <AlertCircle className="w-3.5 h-3.5" />
              Add Firebase keys in .env.local
            </span>
          )}
        </div>

        <div className="text-slate-500">
          Module Status: <span className="font-semibold text-[#B8450E]">Coming Soon</span>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 p-4">
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs">
          {/* Sky-Blue Table / Section Header (matching #7BC0E8 from screenshots) */}
          <div className="bg-[#7BC0E8] px-4 py-2 flex items-center justify-between border-b border-[#63AEDB]">
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-bold uppercase tracking-wide text-slate-900">
                {title}
              </span>
              <span className="text-[11px] font-medium text-slate-700">
                {menuLabel.toLowerCase()} module
              </span>
            </div>
            <span className="text-[11px] font-semibold text-slate-800 bg-white/70 px-2 py-0.5 rounded">
              Page-by-Page Rollout
            </span>
          </div>

          {/* Center Coming Soon Empty State */}
          <div className="py-16 px-6 flex flex-col items-center justify-center text-center">
            <div className="w-12 h-12 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD] flex items-center justify-center text-[#0284C7] mb-4">
              <Clock className="w-6 h-6" />
            </div>

            <h2 className="text-[16px] font-bold text-slate-900 mb-1.5">
              {title} — Coming Soon
            </h2>
            <p className="text-[13px] text-slate-500 max-w-md mb-6">
              {description}
            </p>

            {/* Quick Navigation Pills for Sibling Pages */}
            {currentMenu && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                {currentMenu.items.map((sub) => {
                  const isCurrent = sub.href === currentHref;
                  return (
                    <Link
                      key={sub.href}
                      href={sub.href}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium border transition-colors ${
                        isCurrent
                          ? "bg-[#F0F7FF] border-[#93C5FD] text-[#0369A1] font-semibold"
                          : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700"
                      }`}
                    >
                      <span>{sub.label}</span>
                      {!isCurrent && <ArrowRight className="w-3 h-3 text-slate-400" />}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
