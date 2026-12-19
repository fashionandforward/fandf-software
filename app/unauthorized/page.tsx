"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { LogOut, ShieldAlert } from "lucide-react";

export default function UnauthorizedPage() {
  const router = useRouter();

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.dispatchEvent(new Event("auth-updated"));
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-lg shadow-md p-8 max-w-md w-full text-center">
        <div className="w-12 h-12 rounded-full bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="text-[18px] font-bold text-slate-900 mb-1.5">
          Access Restricted
        </h1>
        <p className="text-[13px] text-slate-600 mb-6">
          You do not have permission to access this page. Contact your store Admin to
          enable access in Users &amp; Permissions.
        </p>
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => router.back()}
            className="h-9 px-4 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-[13px] font-semibold cursor-pointer"
          >
            Go Back
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="h-9 px-4 rounded-md bg-[#B8450E] hover:bg-[#963609] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
