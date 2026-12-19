"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { signInWithEmailAndPassword } from "firebase/auth";
import {
  AlertCircle,
  Download,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { getFirebaseAuth } from "@/lib/firebase";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function LoginWorkspace() {
  const router = useRouter();
  const [tab, setTab] = useState<"admin" | "staff">("admin");

  // Admin fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Staff fields
  const [phone, setPhone] = useState("");
  const [mpin, setMpin] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installHint, setInstallHint] = useState<string | null>(null);
  const [isStandalone, setIsStandalone] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(display-mode: standalone)").matches
      : false
  );

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    setInstallHint(null);
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstallPrompt(null);
      }
      return;
    }

    const ua = navigator.userAgent;
    if (/iPad|iPhone|iPod/i.test(ua)) {
      setInstallHint("On iPhone/iPad: tap Share (↑) → Add to Home Screen.");
    } else {
      setInstallHint(
        "Use your browser's address bar Install icon (or menu → Install App) if prompt is not shown."
      );
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      const auth = getFirebaseAuth();
      if (!auth) {
        throw new Error("Firebase Auth is not configured.");
      }

      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const idToken = await cred.user.getIdToken();

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "admin", idToken }),
      });

      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Admin authentication failed.");
      }

      window.dispatchEvent(new Event("auth-updated"));
      router.push("/sales/pos");
      router.refresh();
    } catch (err) {
      console.error("Admin login error:", err);
      setErrorMsg(err instanceof Error ? err.message : "Invalid email or password.");
    } finally {
      setLoading(false);
    }
  };

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "staff", phone: phone.trim(), mpin: mpin.trim() }),
      });

      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        redirectTo?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Invalid mobile number or MPIN.");
      }

      window.dispatchEvent(new Event("auth-updated"));
      router.push(json.redirectTo || "/sales/pos");
      router.refresh();
    } catch (err) {
      console.error("Staff login error:", err);
      setErrorMsg(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden">
        {/* Top Burnt-Orange Brand Header */}
        <div className="bg-[#B8450E] text-white px-6 py-5 flex flex-col items-center text-center border-b border-[#9A380B]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="Fashion & Forward"
            className="h-12 w-auto object-contain mb-2 border-0 outline-none"
          />
          <h1 className="text-[18px] font-bold tracking-tight">
            FASHION &amp; FORWARD ERP
          </h1>
          <p className="text-[12px] text-orange-100/90 mt-0.5">
            Sign in to access Retail POS &amp; Store Management
          </p>
        </div>

        {/* Mode Tabs: Admin vs Staff */}
        <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={() => {
              setTab("admin");
              setErrorMsg(null);
            }}
            className={`py-3 text-[13px] font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
              tab === "admin"
                ? "bg-white border-[#B8450E] text-[#B8450E]"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Admin Login</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab("staff");
              setErrorMsg(null);
            }}
            className={`py-3 text-[13px] font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
              tab === "staff"
                ? "bg-white border-[#B8450E] text-[#B8450E]"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Staff Login</span>
          </button>
        </div>

        <div className="p-6">
          {errorMsg && (
            <div className="mb-4 px-3 py-2 rounded-md bg-red-50 border border-red-200 text-red-700 text-[12.5px] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {tab === "admin" ? (
            <form onSubmit={handleAdminLogin} className="flex flex-col gap-3.5">
              <div>
                <label className="block text-[11.5px] font-semibold text-slate-700 mb-1">
                  Admin Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@fashionandforward.com"
                    className="w-full h-10 pl-9 pr-3 text-[13px] border border-slate-300 rounded-md focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11.5px] font-semibold text-slate-700 mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter admin password..."
                    className="w-full h-10 pl-9 pr-3 text-[13px] border border-slate-300 rounded-md focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-1 h-10 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-[13.5px] font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-60"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{loading ? "Signing in..." : "Sign In as Admin"}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleStaffLogin} className="flex flex-col gap-3.5">
              <div>
                <label className="block text-[11.5px] font-semibold text-slate-700 mb-1">
                  Mobile Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Enter 10-digit mobile number..."
                    className="w-full h-10 pl-9 pr-3 text-[13px] border border-slate-300 rounded-md focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11.5px] font-semibold text-slate-700 mb-1">
                  MPIN
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    required
                    value={mpin}
                    onChange={(e) => setMpin(e.target.value)}
                    placeholder="Enter MPIN..."
                    className="w-full h-10 pl-9 pr-3 text-[13px] tracking-widest border border-slate-300 rounded-md focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="mt-1 h-10 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-[13.5px] font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-60"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{loading ? "Verifying MPIN..." : "Sign In as Staff"}</span>
              </button>
            </form>
          )}

          {!isStandalone && (
            <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => void handleInstallApp()}
                className="w-full h-9 rounded-md bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0369A1] text-[12.5px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Install App</span>
              </button>
              {installHint && (
                <p className="text-[11px] text-slate-500 text-center">{installHint}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
