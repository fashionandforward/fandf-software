"use client";

import React, { useEffect, useState } from "react";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
} from "firebase/firestore";
import {
  AlertCircle,
  Calendar,
  CreditCard,
  Download,
  FileText,
  Loader2,
  Phone,
  Receipt,
  User,
} from "lucide-react";
import { getDb } from "@/lib/firebase";
import {
  DEFAULT_BUSINESS_SETTINGS,
  loadBusinessSettings,
  preloadImageAsDataUrl,
  type BusinessSettings,
} from "@/lib/business-settings";
import {
  downloadA4InvoicePdf,
  downloadThermalInvoicePdf,
  type InvoiceData,
  type InvoiceLine,
} from "@/lib/invoice-pdf";

function formatDateKey(dateKey: string): string {
  if (!dateKey || dateKey.length !== 8) return dateKey || "—";
  return `${dateKey.slice(0, 2)}-${dateKey.slice(2, 4)}-${dateKey.slice(4, 8)}`;
}

export function CustomerInvoiceView({ invoiceId }: { invoiceId: string }) {
  const [invoice, setInvoice] = useState<InvoiceData | null>(null);
  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_BUSINESS_SETTINGS);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<"a4" | "thermal" | null>(null);

  useEffect(() => {
    const fetchInvoice = async () => {
      const biz = await loadBusinessSettings();
      setSettings(biz);
      if (biz.logoUrl) {
        const dataUrl = await preloadImageAsDataUrl(biz.logoUrl);
        setLogoDataUrl(dataUrl);
      }

      const db = getDb();
      if (!db) {
        setErrorMsg("Database is not configured.");
        setLoading(false);
        return;
      }

      try {
        let foundData: Record<string, unknown> | null = null;

        // 1. Lookup by invoiceNo field
        const qSnap = await getDocs(
          query(
            collection(db, "sales"),
            where("invoiceNo", "==", invoiceId),
            limit(1)
          )
        );
        if (!qSnap.empty) {
          foundData = qSnap.docs[0].data();
        } else {
          // 2. Fallback lookup by Firestore document ID
          const docSnap = await getDoc(doc(db, "sales", invoiceId));
          if (docSnap.exists()) {
            foundData = docSnap.data();
          }
        }

        if (!foundData) {
          setErrorMsg(`Invoice #${invoiceId} was not found.`);
          setInvoice(null);
        } else {
          setInvoice({
            invoiceNo: String(foundData.invoiceNo ?? invoiceId),
            dateText: formatDateKey(String(foundData.dateKey ?? "")),
            customerName: String(foundData.customerName ?? "Walk-in Buyer"),
            customerPhone: String(foundData.customerPhone ?? ""),
            paymentMode: String(foundData.paymentMode ?? "Cash"),
            subTotal: Number(foundData.subTotal ?? 0),
            totalDiscount: Number(foundData.totalDiscount ?? 0),
            roundOff: Number(foundData.roundOff ?? 0),
            netAmount: Number(foundData.netAmount ?? 0),
            totalUnits: Number(foundData.totalUnits ?? 0),
            notes: foundData.notes ? String(foundData.notes) : "",
            lines: Array.isArray(foundData.lines)
              ? (foundData.lines as InvoiceLine[])
              : [],
          });
        }
      } catch (err) {
        console.error("Error loading customer invoice:", err);
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to load invoice."
        );
      } finally {
        setLoading(false);
      }
    };

    void fetchInvoice();
  }, [invoiceId]);

  const handleDownloadA4 = () => {
    if (!invoice) return;
    setDownloading("a4");
    try {
      downloadA4InvoicePdf(invoice, { settings, logoDataUrl });
    } finally {
      setDownloading(null);
    }
  };

  const handleDownloadThermal = () => {
    if (!invoice) return;
    setDownloading("thermal");
    try {
      downloadThermalInvoicePdf(invoice, { settings, logoDataUrl });
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col">
      {/* Branded Store Top Header */}
      <header className="bg-[#B8450E] text-white px-4 py-3.5 shadow-sm">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-orange-100 font-semibold">
              FASHION &amp; FORWARD
            </div>
            <h1 className="text-[18px] font-bold tracking-tight">
              Digital Invoice #{invoice?.invoiceNo ?? invoiceId}
            </h1>
          </div>

          {invoice && (
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={handleDownloadA4}
                disabled={downloading !== null}
                className="flex-1 sm:flex-none justify-center h-9 px-3.5 rounded-md bg-white hover:bg-slate-50 text-slate-900 text-[12.5px] font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
              >
                {downloading === "a4" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileText className="w-4 h-4 text-[#B8450E]" />
                )}
                <span>Download A4</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadThermal}
                disabled={downloading !== null}
                className="flex-1 sm:flex-none justify-center h-9 px-3.5 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-[12.5px] font-bold inline-flex items-center gap-1.5 shadow-xs border border-green-900/20 cursor-pointer disabled:opacity-60"
              >
                {downloading === "thermal" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>Download Thermal</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 p-4">
        <div className="max-w-3xl mx-auto">
          {loading ? (
            <div className="bg-white border border-slate-200 rounded-md p-12 text-center text-slate-500">
              <div className="inline-flex items-center gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-[#0284C7]" />
                <span>Loading your invoice...</span>
              </div>
            </div>
          ) : errorMsg || !invoice ? (
            <div className="bg-white border border-red-200 rounded-md p-8 text-center">
              <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <h2 className="text-[15px] font-bold text-slate-900 mb-1">
                Invoice Unavailable
              </h2>
              <p className="text-[13px] text-slate-600">
                {errorMsg ?? "Invoice could not be found."}
              </p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-xs">
              {/* Customer & Bill Metadata */}
              <div className="bg-[#7BC0E8] px-4 py-2 border-b border-[#63AEDB] flex items-center justify-between">
                <span className="text-[12px] font-bold uppercase tracking-wide text-slate-900 flex items-center gap-1.5">
                  <Receipt className="w-4 h-4" />
                  Invoice Summary
                </span>
                <span className="bg-white/80 text-slate-900 text-[11px] font-bold px-2 py-0.5 rounded">
                  {invoice.totalUnits} pcs
                </span>
              </div>

              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 border-b border-slate-200 text-[13px] bg-slate-50/50">
                <div className="flex items-center gap-2 text-slate-700">
                  <User className="w-4 h-4 text-[#B8450E]" />
                  <span>Customer:</span>
                  <strong className="text-slate-900">{invoice.customerName}</strong>
                </div>
                <div className="flex items-center gap-2 text-slate-700">
                  <Calendar className="w-4 h-4 text-[#B8450E]" />
                  <span>Date:</span>
                  <strong className="text-slate-900">{invoice.dateText}</strong>
                </div>
                {invoice.customerPhone && (
                  <div className="flex items-center gap-2 text-slate-700">
                    <Phone className="w-4 h-4 text-[#B8450E]" />
                    <span>Mobile:</span>
                    <strong className="text-slate-900 font-mono">
                      {invoice.customerPhone}
                    </strong>
                  </div>
                )}
                <div className="flex items-center gap-2 text-slate-700">
                  <CreditCard className="w-4 h-4 text-[#B8450E]" />
                  <span>Payment Mode:</span>
                  <strong className="text-[#15803D]">{invoice.paymentMode}</strong>
                </div>
              </div>

              {/* Items Table */}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-700">
                      <th className="py-2 px-3 w-10 text-center">#</th>
                      <th className="py-2 px-3">Item</th>
                      <th className="py-2 px-3 text-center">Qty</th>
                      <th className="py-2 px-3 text-right">MRP</th>
                      <th className="py-2 px-3 text-right">Rate</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-[13px]">
                    {invoice.lines.map((line, idx) => {
                      const gross = line.rate * line.qty;
                      const disc =
                        (gross * (line.discPercent || 0)) / 100 + (line.addDis || 0);
                      const net = Math.max(0, Math.round(gross - disc));
                      return (
                        <tr key={`${line.barcodeId}-${idx}`}>
                          <td className="py-2.5 px-3 text-center text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">
                              {line.productName}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {line.barcodeId}
                              {line.subTitle ? ` • ${line.subTitle}` : ""}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center font-semibold">
                            {line.qty}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-500">
                            ₹{line.mrp}
                          </td>
                          <td className="py-2.5 px-3 text-right font-medium text-slate-800">
                            ₹{line.rate}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-[#15803D] bg-[#DCFCE7]/50">
                            ₹{net}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Totals Footer */}
              <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col items-end gap-1.5 text-[13px]">
                <div className="w-full max-w-xs flex justify-between text-slate-600">
                  <span>Sub Total</span>
                  <span className="font-semibold">₹{Math.round(invoice.subTotal)}</span>
                </div>
                <div className="w-full max-w-xs flex justify-between text-[#15803D]">
                  <span>Total Discount Saved</span>
                  <span className="font-semibold">
                    -₹{Math.round(invoice.totalDiscount)}
                  </span>
                </div>
                <div className="w-full max-w-xs flex justify-between text-slate-500 text-[12px]">
                  <span>Round Off</span>
                  <span>{invoice.roundOff.toFixed(2)}</span>
                </div>
                <div className="w-full max-w-xs mt-1 p-2.5 rounded bg-[#DCFCE7] border border-emerald-200 flex justify-between items-center">
                  <span className="font-bold text-[#B8450E]">Net Amount</span>
                  <span className="text-[19px] font-extrabold text-[#15803D]">
                    ₹{Math.round(invoice.netAmount)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
