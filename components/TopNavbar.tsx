"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  Database,
  Printer,
  Receipt,
  RefreshCw,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Users,
  Zap,
} from "lucide-react";
import { NAV_MENUS, type NavMenuItem } from "@/lib/navigation";
import { loadBusinessSettings } from "@/lib/business-settings";

const MENU_ICONS: Record<NavMenuItem["id"], React.ComponentType<{ className?: string }>> = {
  masters: Database,
  sales: Receipt,
  purchase: ShoppingBag,
  employees: Users,
  settings: Settings,
};

export function TopNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [openMenuId, setOpenMenuId] = useState<NavMenuItem["id"] | null>(null);
  const [logoUrl, setLogoUrl] = useState<string>("");
  const navRef = useRef<HTMLDivElement>(null);
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const syncLogo = async () => {
      const settings = await loadBusinessSettings();
      setLogoUrl(settings.logoUrl || "");
    };
    void syncLogo();

    const handleUpdated = () => {
      void syncLogo();
    };
    window.addEventListener("business-settings-updated", handleUpdated);
    return () => {
      window.removeEventListener("business-settings-updated", handleUpdated);
    };
  }, []);

  const clearCloseTimeout = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
  };

  const handleMouseEnter = (menuId: NavMenuItem["id"]) => {
    clearCloseTimeout();
    setOpenMenuId(menuId);
  };

  const handleMouseLeave = () => {
    clearCloseTimeout();
    closeTimeoutRef.current = setTimeout(() => {
      setOpenMenuId(null);
    }, 120);
  };

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenMenuId(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      clearCloseTimeout();
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  if (pathname.startsWith("/customer/")) {
    return null;
  }

  const isMenuActive = (menu: NavMenuItem) =>
    menu.items.some((item) => pathname === item.href || pathname.startsWith(item.href + "/"));

  return (
    <header
      ref={navRef}
      className="h-12 bg-white border-b border-slate-200 px-3 flex items-center justify-between sticky top-0 z-50 select-none"
    >
      {/* Left: Brand logo (no border/outline) + Main Menus */}
      <div className="flex items-center gap-1.5">
        <Link
          href="/sales/pos"
          title="F&F Retail ERP"
          className="flex items-center justify-center shrink-0 mr-1.5 outline-none border-none focus:outline-none"
        >
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt="Logo"
              className="h-8 w-auto max-w-[120px] object-contain border-0 outline-none"
            />
          ) : (
            <span className="w-8 h-8 rounded-md bg-[#EF4444] hover:bg-[#DC2626] flex items-center justify-center text-white transition-colors">
              <Zap className="w-4 h-4 fill-white" />
            </span>
          )}
        </Link>

        <nav className="flex items-center gap-1" aria-label="Main Navigation">
          {NAV_MENUS.map((menu) => {
            const Icon = MENU_ICONS[menu.id];
            const active = isMenuActive(menu);
            const isOpen = openMenuId === menu.id;

            return (
              <div
                key={menu.id}
                className="relative"
                onMouseEnter={() => handleMouseEnter(menu.id)}
                onMouseLeave={handleMouseLeave}
              >
                <button
                  type="button"
                  onClick={() => {
                    clearCloseTimeout();
                    setOpenMenuId(isOpen ? null : menu.id);
                  }}
                  aria-expanded={isOpen}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[13px] transition-colors cursor-pointer ${
                    active
                      ? "bg-[#F0F7FF] border border-[#93C5FD] text-slate-900 font-semibold"
                      : "border border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-medium"
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 ${
                      active ? "text-[#B8450E]" : "text-slate-500"
                    }`}
                  />
                  <span>{menu.label}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="absolute left-0 top-full pt-1.5 z-50">
                    <div className="w-56 bg-white border border-slate-200 rounded-lg shadow-lg py-1.5">
                      <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {menu.label}
                      </div>
                      {menu.items.map((sub) => {
                        const subActive = pathname === sub.href;
                        return (
                          <Link
                            key={sub.href}
                            href={sub.href}
                            onClick={() => {
                              clearCloseTimeout();
                              setOpenMenuId(null);
                            }}
                            className={`flex items-center justify-between px-3 py-2 text-[13px] transition-colors ${
                              subActive
                                ? "bg-[#F0F9FF] text-[#0369A1] font-semibold border-l-2 border-[#0284C7]"
                                : "text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-medium"
                            }`}
                          >
                            <span>{sub.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </div>

      {/* Right: Quick Action Icons & User Pill */}
      <div className="flex items-center gap-1.5">
        <Link
          href="/sales/pos"
          title="Open POS Terminal"
          className="w-8 h-8 rounded-md bg-[#15803D] hover:bg-[#166534] text-white flex items-center justify-center transition-colors shadow-xs"
        >
          <ShoppingCart className="w-4 h-4" />
        </Link>

        <Link
          href="/sales/list"
          title="Sales List & Drafts"
          className="w-8 h-8 rounded-md bg-[#FFF7ED] hover:bg-[#FFEDD5] border border-[#FED7AA] text-[#C2410C] flex items-center justify-center relative transition-colors"
        >
          <ShoppingBag className="w-4 h-4" />
          <span className="w-2 h-2 rounded-full bg-red-500 absolute -top-0.5 -right-0.5 ring-2 ring-white" />
        </Link>

        <button
          type="button"
          title="Print"
          onClick={() => window.print()}
          className="w-8 h-8 rounded-md bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
        >
          <Printer className="w-4 h-4" />
        </button>

        <button
          type="button"
          title="Refresh"
          onClick={() => router.refresh()}
          className="w-8 h-8 rounded-md bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
        </button>

        <div className="ml-1 flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer">
          <div className="w-6 h-6 rounded bg-[#B8450E] text-white text-xs font-bold flex items-center justify-center">
            A
          </div>
          <div className="hidden sm:flex flex-col leading-none">
            <span className="text-[12px] font-semibold text-slate-800">admin</span>
            <span className="text-[10px] text-slate-500">Admin</span>
          </div>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        </div>
      </div>
    </header>
  );
}
