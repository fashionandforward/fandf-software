"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  BarChart3,
  CalendarCheck,
  ChevronDown,
  ClipboardList,
  CreditCard,
  Database,
  Download,
  FileText,
  IdCard,
  LogOut,
  Menu,
  Package,
  Printer,
  Receipt,
  RefreshCw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sliders,
  Tags,
  TrendingUp,
  Truck,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { NAV_MENUS, type NavMenuItem } from "@/lib/navigation";
import { loadBusinessSettings } from "@/lib/business-settings";
import type { SessionPayload } from "@/lib/auth-crypto";
import { PrinterModal } from "@/components/PrinterModal";
import {
  getConnectedPrinter,
  tryAutoReconnectPrinter,
} from "@/lib/thermal-printer";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const MENU_ICONS: Record<NavMenuItem["id"], React.ComponentType<{ className?: string }>> = {
  masters: Database,
  sales: Receipt,
  purchase: ShoppingBag,
  expenses: Wallet,
  employees: Users,
  settings: Settings,
};

const SUBMENU_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "/masters/products": Package,
  "/masters/categories": Tags,
  "/masters/brands": Award,
  "/masters/customers": UserCheck,
  "/masters/vendors": Truck,
  "/sales/pos": ShoppingCart,
  "/sales/list": FileText,
  "/sales/analytics": BarChart3,
  "/sales/credit-analytics": CreditCard,
  "/purchase/purchases": ClipboardList,
  "/purchase/analysis": TrendingUp,
  "/expenses": Wallet,
  "/employees/add": UserPlus,
  "/employees": Users,
  "/employees/attendance": CalendarCheck,
  "/employees/id-cards": IdCard,
  "/settings/users-permissions": ShieldCheck,
  "/settings": Sliders,
};

export function TopNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [openMenuId, setOpenMenuId] = useState<NavMenuItem["id"] | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [printerModalOpen, setPrinterModalOpen] = useState(false);
  const [printerConnected, setPrinterConnected] = useState(false);
  const [logoUrl, setLogoUrl] = useState<string>("");
  const [sessionUser, setSessionUser] = useState<SessionPayload | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const navRef = useRef<HTMLDivElement>(null);
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    const syncLogoAndAuth = async () => {
      const [settings, authRes] = await Promise.all([
        loadBusinessSettings(),
        fetch("/api/auth/me").then((r) => r.json()).catch(() => ({ user: null })),
      ]);
      setLogoUrl(settings.logoUrl || "");
      setSessionUser((authRes as { user?: SessionPayload | null }).user ?? null);
    };
    void syncLogoAndAuth();

    const handleSettingsUpdated = () => {
      void loadBusinessSettings().then((s) => setLogoUrl(s.logoUrl || ""));
    };
    const handleAuthUpdated = () => {
      void fetch("/api/auth/me")
        .then((r) => r.json())
        .then((d: { user?: SessionPayload | null }) => setSessionUser(d.user ?? null))
        .catch(() => setSessionUser(null));
    };

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setInstallPrompt(null);
    };

    window.addEventListener("business-settings-updated", handleSettingsUpdated);
    window.addEventListener("auth-updated", handleAuthUpdated);
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    const handlePrinterChanged = () => {
      setPrinterConnected(Boolean(getConnectedPrinter()));
    };
    window.addEventListener("thermal-printer-changed", handlePrinterChanged);
    void tryAutoReconnectPrinter().then((p) => {
      if (p) setPrinterConnected(true);
    });

    return () => {
      window.removeEventListener("business-settings-updated", handleSettingsUpdated);
      window.removeEventListener("auth-updated", handleAuthUpdated);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
      window.removeEventListener("thermal-printer-changed", handlePrinterChanged);
    };
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
        setUserMenuOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenMenuId(null);
        setUserMenuOpen(false);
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

  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenuOpen]);

  const visibleMenus = useMemo(() => {
    if (!sessionUser || sessionUser.role === "admin") {
      return NAV_MENUS;
    }
    return NAV_MENUS.map((menu) => ({
      ...menu,
      items: menu.items.filter((sub) => sessionUser.allowedPaths.includes(sub.href)),
    })).filter((menu) => menu.items.length > 0);
  }, [sessionUser]);

  if (
    pathname.startsWith("/customer/") ||
    pathname === "/login" ||
    pathname === "/unauthorized"
  ) {
    return null;
  }

  const isMenuActive = (menu: NavMenuItem) =>
    menu.items.some((item) => pathname === item.href || pathname.startsWith(item.href + "/"));

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallPrompt(null);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setSessionUser(null);
    setUserMenuOpen(false);
    router.push("/login");
    router.refresh();
  };

  const displayName = sessionUser?.name || "admin";
  const displayRole = sessionUser?.role === "staff" ? "Staff" : "Admin";
  const avatarLetter = displayName.charAt(0).toUpperCase() || "A";

  return (
    <header
      ref={navRef}
      className="h-12 bg-white border-b border-slate-200 px-3 flex items-center justify-between sticky top-0 z-50 select-none"
    >
      {/* Left: Mobile Hamburger + Brand logo (no border/outline) + Desktop Menus */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label="Toggle Menu"
          className="lg:hidden w-8 h-8 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center mr-1 cursor-pointer"
        >
          {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
        </button>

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
              className="h-8 w-auto max-w-[110px] object-contain border-0 outline-none"
            />
          ) : (
            <span className="w-8 h-8 rounded-md bg-[#EF4444] hover:bg-[#DC2626] flex items-center justify-center text-white transition-colors">
              <Zap className="w-4 h-4 fill-white" />
            </span>
          )}
        </Link>

        <nav className="hidden lg:flex items-center gap-1" aria-label="Main Navigation">
          {visibleMenus.map((menu) => {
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
                        const SubIcon = SUBMENU_ICONS[sub.href] ?? FileText;
                        return (
                          <Link
                            key={sub.href}
                            href={sub.href}
                            onClick={() => {
                              clearCloseTimeout();
                              setOpenMenuId(null);
                            }}
                            className={`flex items-center gap-2 px-3 py-2 text-[13px] transition-colors ${
                              subActive
                                ? "bg-[#F0F9FF] text-[#0369A1] font-semibold border-l-2 border-[#0284C7]"
                                : "text-slate-700 hover:bg-slate-50 hover:text-slate-900 font-medium"
                            }`}
                          >
                            <SubIcon
                              className={`w-3.5 h-3.5 shrink-0 ${
                                subActive ? "text-[#0284C7]" : "text-slate-400"
                              }`}
                            />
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

      {/* Right: PWA Install, Quick Action Icons & User Pill */}
      <div className="flex items-center gap-1.5">
        {installPrompt && (
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            title="Install App"
            className="h-8 px-2.5 rounded-md bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0369A1] text-[12px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Install App</span>
          </button>
        )}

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
          title="Thermal Printer (USB / Bluetooth)"
          onClick={() => setPrinterModalOpen(true)}
          className="relative w-8 h-8 rounded-md bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          {printerConnected && (
            <span className="w-2 h-2 rounded-full bg-emerald-500 absolute -top-0.5 -right-0.5 ring-2 ring-white" />
          )}
        </button>

        <button
          type="button"
          title="Hard Reload Page"
          onClick={() => window.location.reload()}
          className="hidden sm:flex w-8 h-8 rounded-md bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 items-center justify-center transition-colors cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
        </button>

        {/* User Profile Dropdown */}
        <div className="relative ml-1">
          <button
            type="button"
            onClick={() => setUserMenuOpen((prev) => !prev)}
            className="flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer"
          >
            <div className="w-6 h-6 rounded bg-[#B8450E] text-white text-xs font-bold flex items-center justify-center">
              {avatarLetter}
            </div>
            <div className="hidden sm:flex flex-col items-start leading-none">
              <span className="text-[12px] font-semibold text-slate-800">
                {displayName}
              </span>
              <span className="text-[10px] text-slate-500">{displayRole}</span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {userMenuOpen && (
            <div className="absolute right-0 top-full mt-1.5 w-48 bg-white border border-slate-200 rounded-lg shadow-lg py-1.5 z-50">
              <div className="px-3 py-1.5 border-b border-slate-100">
                <div className="text-[12px] font-bold text-slate-900 truncate">
                  {displayName}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {sessionUser?.identifier || displayRole}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full px-3 py-2 text-left text-[12.5px] font-semibold text-red-600 hover:bg-red-50 flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile & Tablet Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-x-0 top-12 bottom-0 bg-white z-[60] overflow-y-auto overscroll-contain border-t border-slate-200 p-4 pb-10 flex flex-col gap-3">
          {visibleMenus.map((menu) => {
            const Icon = MENU_ICONS[menu.id];
            return (
              <div key={menu.id} className="border border-slate-200 rounded-lg overflow-hidden shrink-0">
                <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 flex items-center gap-2 text-[13px] font-bold text-[#B8450E]">
                  <Icon className="w-4 h-4" />
                  <span>{menu.label}</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {menu.items.map((sub) => {
                    const subActive = pathname === sub.href;
                    const SubIcon = SUBMENU_ICONS[sub.href] ?? FileText;
                    return (
                      <Link
                        key={sub.href}
                        href={sub.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] ${
                          subActive
                            ? "bg-[#F0F9FF] text-[#0369A1] font-semibold"
                            : "text-slate-700 hover:bg-slate-50 font-medium"
                        }`}
                      >
                        <SubIcon
                          className={`w-4 h-4 shrink-0 ${
                            subActive ? "text-[#0284C7]" : "text-slate-400"
                          }`}
                        />
                        <span>{sub.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {installPrompt && (
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="w-full h-10 rounded-lg bg-sky-50 border border-sky-200 text-[#0369A1] text-[13px] font-semibold flex items-center justify-center gap-2 shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Install App</span>
            </button>
          )}
        </div>
      )}
      <PrinterModal
        open={printerModalOpen}
        onClose={() => setPrinterModalOpen(false)}
      />
    </header>
  );
}
