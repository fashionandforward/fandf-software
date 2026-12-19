"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Landmark,
  Loader2,
  Printer,
  Save,
  ShoppingCart,
  Upload,
} from "lucide-react";
import {
  DEFAULT_BUSINESS_SETTINGS,
  loadBusinessSettings,
  saveBusinessSettings,
  type BusinessSettings,
} from "@/lib/business-settings";
import { CustomSelect } from "@/components/CustomSelect";

type SettingsTab = "info" | "bank" | "thermal" | "a4";

export function SettingsWorkspace() {
  const [activeTab, setActiveTab] = useState<SettingsTab>("info");
  const [form, setForm] = useState<BusinessSettings>(DEFAULT_BUSINESS_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const init = async () => {
      const loaded = await loadBusinessSettings();
      setForm(loaded);
      setLogoPreviewUrl(loaded.logoUrl);
      setLoading(false);
    };
    void init();
  }, []);

  const handleLogoFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPendingLogoFile(file);
    setLogoPreviewUrl(URL.createObjectURL(file));
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSaving(true);

    try {
      let nextLogoUrl = form.logoUrl;

      if (pendingLogoFile) {
        const fd = new FormData();
        fd.append("file", pendingLogoFile);
        const res = await fetch("/api/imagekit/upload", {
          method: "POST",
          body: fd,
        });
        const json = (await res.json()) as { ok?: boolean; url?: string; error?: string };
        if (!res.ok || !json.ok || !json.url) {
          throw new Error(json.error || "Failed to upload logo to ImageKit.");
        }
        nextLogoUrl = json.url;
        setPendingLogoFile(null);
        setLogoPreviewUrl(nextLogoUrl);
      }

      const updated: BusinessSettings = {
        ...form,
        logoUrl: nextLogoUrl,
      };
      await saveBusinessSettings(updated);
      setForm(updated);
      window.dispatchEvent(new Event("business-settings-updated"));
      setSuccessMsg("Settings saved successfully!");
    } catch (err) {
      console.error("Error saving settings:", err);
      setErrorMsg(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  const tabs: {
    id: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: "info", label: "Business Info", icon: Building2 },
    { id: "bank", label: "Bank Details", icon: Landmark },
    { id: "thermal", label: "Thermal Print Settings", icon: Printer },
    { id: "a4", label: "A4 Invoice Settings", icon: FileText },
  ];

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#F4F6F9]">
      {/* Burnt-Orange Sub-header */}
      <div className="bg-[#B8450E] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-[#9A380B]">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2 text-[11px] text-orange-100/90">
            <span>Settings</span>
            <span>/</span>
            <span className="font-semibold text-white">Store &amp; Invoice Settings</span>
          </div>
          <h1 className="text-[17px] font-bold tracking-tight text-white">
            Business, Bank &amp; Print Configuration
          </h1>
        </div>

        <Link
          href="/sales/pos"
          className="bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-semibold px-3.5 py-1.5 rounded-md flex items-center gap-1.5 shadow-xs border border-green-900/20"
        >
          <ShoppingCart className="w-3.5 h-3.5" />
          <span>Open POS Terminal</span>
        </Link>
      </div>

      {/* Tabs Strip */}
      <div className="bg-white border-b border-slate-200 px-4 flex flex-wrap items-center gap-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2.5 text-[13px] font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                active
                  ? "border-[#B8450E] text-[#B8450E]"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Form Area */}
      <div className="flex-1 p-4">
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-md p-12 text-center text-slate-500 max-w-5xl">
            <div className="inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
              <span>Loading settings...</span>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSave}
            className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs max-w-5xl"
          >
            <div className="bg-[#7BC0E8] px-4 py-2 border-b border-[#63AEDB] flex items-center justify-between">
              <span className="text-[12px] font-bold uppercase tracking-wide text-slate-900">
                {tabs.find((t) => t.id === activeTab)?.label}
              </span>
              <span className="text-[11px] font-mono text-slate-800">
                Firestore: settings/business
              </span>
            </div>

            <div className="p-4">
              {/* TAB 1: BUSINESS INFO */}
              {activeTab === "info" && (
                <div className="flex flex-col gap-4">
                  {/* Logo Upload Card */}
                  <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-20 h-14 rounded bg-white border border-slate-200 flex items-center justify-center overflow-hidden p-1">
                        {logoPreviewUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={logoPreviewUrl}
                            alt="Business Logo"
                            className="max-h-full max-w-full object-contain"
                          />
                        ) : (
                          <ImageIcon className="w-6 h-6 text-slate-300" />
                        )}
                      </div>
                      <div>
                        <div className="text-[13px] font-bold text-slate-900">
                          Business Logo (ImageKit)
                        </div>
                        <div className="text-[11.5px] text-slate-500">
                          Displayed at top-left header (no border), A4 Invoice, and Thermal Receipt.
                        </div>
                        {pendingLogoFile && (
                          <div className="text-[11px] font-semibold text-[#B8450E] mt-0.5">
                            Selected: {pendingLogoFile.name} (Click Save Settings to upload)
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleLogoFilePick}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="h-8 px-3 rounded-md bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0369A1] text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Choose Logo</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Business Name <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={form.businessName}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, businessName: e.target.value }))
                        }
                        className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Tagline / Subtitle
                      </label>
                      <input
                        type="text"
                        value={form.tagline}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, tagline: e.target.value }))
                        }
                        className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        GSTIN
                      </label>
                      <input
                        type="text"
                        value={form.gstin}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            gstin: e.target.value.toUpperCase(),
                          }))
                        }
                        placeholder="e.g. 36AABCU9603R1ZM"
                        className="w-full h-9 px-2.5 text-[13px] font-mono uppercase border border-slate-300 rounded-md"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Phone / Mobile
                      </label>
                      <input
                        type="tel"
                        value={form.phone}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, phone: e.target.value }))
                        }
                        placeholder="+91 9876543210"
                        className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Email
                      </label>
                      <input
                        type="email"
                        value={form.email}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, email: e.target.value }))
                        }
                        placeholder="billing@fashionandforward.com"
                        className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Website
                      </label>
                      <input
                        type="text"
                        value={form.website}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, website: e.target.value }))
                        }
                        className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md"
                      />
                    </div>

                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Street Address
                      </label>
                      <input
                        type="text"
                        value={form.address}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, address: e.target.value }))
                        }
                        placeholder="Shop No, Building, Main Road..."
                        className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        City
                      </label>
                      <input
                        type="text"
                        value={form.city}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, city: e.target.value }))
                        }
                        className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        State
                      </label>
                      <input
                        type="text"
                        value={form.state}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, state: e.target.value }))
                        }
                        className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Pincode
                      </label>
                      <input
                        type="text"
                        value={form.pincode}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, pincode: e.target.value }))
                        }
                        className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: BANK DETAILS */}
              {activeTab === "bank" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Bank Name
                    </label>
                    <input
                      type="text"
                      value={form.bankName}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, bankName: e.target.value }))
                      }
                      placeholder="e.g. HDFC Bank"
                      className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Account Holder Name
                    </label>
                    <input
                      type="text"
                      value={form.accountHolder}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, accountHolder: e.target.value }))
                      }
                      placeholder="FASHION & FORWARD"
                      className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Account Number
                    </label>
                    <input
                      type="text"
                      value={form.accountNumber}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, accountNumber: e.target.value }))
                      }
                      placeholder="Enter account number..."
                      className="w-full h-9 px-2.5 text-[13px] font-mono border border-slate-300 rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      IFSC Code
                    </label>
                    <input
                      type="text"
                      value={form.ifscCode}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, ifscCode: e.target.value }))
                      }
                      placeholder="e.g. HDFC0001234"
                      className="w-full h-9 px-2.5 text-[13px] font-mono uppercase border border-slate-300 rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Branch
                    </label>
                    <input
                      type="text"
                      value={form.branch}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, branch: e.target.value }))
                      }
                      placeholder="Branch name..."
                      className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      UPI ID
                    </label>
                    <input
                      type="text"
                      value={form.upiId}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, upiId: e.target.value }))
                      }
                      placeholder="e.g. fashionforward@hdfcbank"
                      className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
              )}

              {/* TAB 3: THERMAL PRINT SETTINGS */}
              {activeTab === "thermal" && (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap gap-6">
                    <label className="inline-flex items-center gap-2 text-[13px] font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.thermalShowLogo}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, thermalShowLogo: e.target.checked }))
                        }
                        className="w-4 h-4 accent-[#15803D]"
                      />
                      <span>Display Business Logo on Thermal Receipt</span>
                    </label>

                    <label className="inline-flex items-center gap-2 text-[13px] font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.thermalShowGstin}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, thermalShowGstin: e.target.checked }))
                        }
                        className="w-4 h-4 accent-[#15803D]"
                      />
                      <span>Show GSTIN on Thermal Receipt</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Thermal Paper Width
                      </label>
                      <CustomSelect
                        value={form.thermalPaperWidth}
                        onChange={(val) =>
                          setForm((p) => ({
                            ...p,
                            thermalPaperWidth: val as "80" | "58",
                          }))
                        }
                        options={[
                          { value: "80", label: "80mm (Standard Retail)" },
                          { value: "58", label: "58mm (Compact)" },
                        ]}
                        buttonClassName="h-9 px-2.5 bg-white border-slate-300 text-[13px]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Header Subtitle
                      </label>
                      <input
                        type="text"
                        value={form.thermalHeaderNote}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, thermalHeaderNote: e.target.value }))
                        }
                        className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Footer Message
                      </label>
                      <textarea
                        rows={3}
                        value={form.thermalFooterNote}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, thermalFooterNote: e.target.value }))
                        }
                        className="w-full p-2.5 text-[13px] border border-slate-300 rounded-md"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: A4 INVOICE SETTINGS */}
              {activeTab === "a4" && (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap gap-6">
                    <label className="inline-flex items-center gap-2 text-[13px] font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.a4ShowLogo}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, a4ShowLogo: e.target.checked }))
                        }
                        className="w-4 h-4 accent-[#15803D]"
                      />
                      <span>Display Business Logo on A4 Invoice</span>
                    </label>

                    <label className="inline-flex items-center gap-2 text-[13px] font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.a4ShowBankDetails}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, a4ShowBankDetails: e.target.checked }))
                        }
                        className="w-4 h-4 accent-[#15803D]"
                      />
                      <span>Show Bank Details on A4 Invoice</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        A4 Invoice Title
                      </label>
                      <input
                        type="text"
                        value={form.a4Title}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, a4Title: e.target.value }))
                        }
                        placeholder="TAX INVOICE"
                        className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Authorized Signatory Label
                      </label>
                      <input
                        type="text"
                        value={form.a4Signatory}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, a4Signatory: e.target.value }))
                        }
                        placeholder="For FASHION & FORWARD"
                        className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Terms &amp; Conditions
                      </label>
                      <textarea
                        rows={4}
                        value={form.a4Terms}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, a4Terms: e.target.value }))
                        }
                        className="w-full p-2.5 text-[13px] border border-slate-300 rounded-md"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Footer Save Bar */}
              <div className="mt-5 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[12.5px]">
                  {errorMsg && (
                    <span className="inline-flex items-center gap-1 text-red-600 font-medium">
                      <AlertCircle className="w-4 h-4" />
                      {errorMsg}
                    </span>
                  )}
                  {successMsg && (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                      <CheckCircle2 className="w-4 h-4" />
                      {successMsg}
                    </span>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-5 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60 ml-auto"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>{saving ? "Saving..." : "Save Settings"}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
