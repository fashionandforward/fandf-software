"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  CreditCard,
  Loader2,
  RefreshCw,
  Search,
  ShoppingCart,
  X,
} from "lucide-react";
import { getDb } from "@/lib/firebase";
import { CustomSelect } from "@/components/CustomSelect";

interface CreditPaymentEntry {
  amount: number;
  paymentMode: string;
  note?: string;
  collectedAtIso: string;
  collectedAtMs: number;
}

interface CreditSaleRow {
  id: string;
  invoiceNo: string;
  dateDisplay: string;
  createdAtMs: number;
  customerName: string;
  customerPhone: string;
  paymentMode: string;
  netAmount: number;
  paidAmount: number;
  creditAmount: number;
  creditStatus: "pending" | "partial" | "paid";
  creditPayments: CreditPaymentEntry[];
}

function formatDateDisplay(dateKey: string, createdAt?: Timestamp | null): string {
  if (createdAt && typeof createdAt.toDate === "function") {
    const dt = createdAt.toDate();
    const dd = String(dt.getDate()).padStart(2, "0");
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const yyyy = dt.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
  if (dateKey && dateKey.length === 8) {
    return `${dateKey.slice(0, 2)}/${dateKey.slice(2, 4)}/${dateKey.slice(4, 8)}`;
  }
  return "—";
}

function todayIsoDate(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function CreditAnalyticsWorkspace() {
  const [rows, setRows] = useState<CreditSaleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"pending" | "paid" | "all">("pending");

  // Collect modal state
  const [collectTarget, setCollectTarget] = useState<CreditSaleRow | null>(null);
  const [collectAmount, setCollectAmount] = useState("");
  const [collectMode, setCollectMode] = useState("Cash");
  const [collectNote, setCollectNote] = useState("");
  const [collecting, setCollecting] = useState(false);
  const [collectError, setCollectError] = useState<string | null>(null);

  const fetchCreditBills = useCallback(async () => {
    const db = getDb();
    if (!db) {
      setErrorMsg("Firebase is not configured.");
      setLoading(false);
      return;
    }

    try {
      const snap = await getDocs(
        query(
          collection(db, "sales"),
          where("creditStatus", "in", ["pending", "partial", "paid"])
        )
      );

      const loaded: CreditSaleRow[] = snap.docs
        .map((d) => {
          const data = d.data();
          const netAmount = Number(data.netAmount ?? 0);
          const creditAmount = Math.max(0, Number(data.creditAmount ?? 0));
          const paidAmount =
            data.paidAmount !== undefined
              ? Number(data.paidAmount)
              : Math.max(0, netAmount - creditAmount);
          const createdAt = (data.createdAt as Timestamp | undefined) ?? null;
          const createdAtMs =
            createdAt && typeof createdAt.toMillis === "function"
              ? createdAt.toMillis()
              : 0;
          const rawStatus = String(data.creditStatus ?? "");
          const creditStatus: "pending" | "partial" | "paid" =
            creditAmount <= 0
              ? "paid"
              : rawStatus === "partial" || paidAmount > 0
                ? "partial"
                : "pending";

          return {
            id: d.id,
            invoiceNo: String(data.invoiceNo ?? d.id),
            dateDisplay: formatDateDisplay(String(data.dateKey ?? ""), createdAt),
            createdAtMs,
            customerName: String(data.customerName ?? "Walk-in Buyer"),
            customerPhone: String(data.customerPhone ?? ""),
            paymentMode: String(data.paymentMode ?? "Cash"),
            netAmount,
            paidAmount,
            creditAmount,
            creditStatus,
            creditPayments: Array.isArray(data.creditPayments)
              ? (data.creditPayments as CreditPaymentEntry[])
              : [],
          };
        })
        .filter((r) => r.creditAmount > 0 || r.creditPayments.length > 0)
        .sort((a, b) => b.createdAtMs - a.createdAtMs);

      setErrorMsg(null);
      setRows(loaded);
    } catch (err) {
      console.error("Failed to load credit bills:", err);
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to load credit bills."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      await fetchCreditBills();
    };
    void init();
  }, [fetchCreditBills]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter === "pending" && r.creditAmount <= 0) return false;
      if (statusFilter === "paid" && r.creditAmount > 0) return false;
      if (!q) return true;
      return (
        r.invoiceNo.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.customerPhone.toLowerCase().includes(q)
      );
    });
  }, [rows, searchTerm, statusFilter]);

  const summary = useMemo(() => {
    const pendingRows = rows.filter((r) => r.creditAmount > 0);
    return {
      pendingCount: pendingRows.length,
      totalCreditDue: pendingRows.reduce((s, r) => s + r.creditAmount, 0),
      totalCollected: rows.reduce((s, r) => s + r.paidAmount, 0),
      totalBillValue: rows.reduce((s, r) => s + r.netAmount, 0),
    };
  }, [rows]);

  const openCollectModal = (row: CreditSaleRow) => {
    setCollectError(null);
    setCollectTarget(row);
    setCollectAmount(String(row.creditAmount));
    setCollectMode("Cash");
    setCollectNote("");
  };

  const handleCollectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget) return;
    setCollectError(null);

    const amt = Number(collectAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setCollectError("Enter a valid collection amount greater than 0.");
      return;
    }
    if (amt > collectTarget.creditAmount) {
      setCollectError(
        `Collection amount cannot exceed remaining credit (₹${collectTarget.creditAmount}).`
      );
      return;
    }

    const db = getDb();
    if (!db) {
      setCollectError("Firebase is not configured.");
      return;
    }

    setCollecting(true);
    try {
      const roundedAmt = Math.round(amt * 100) / 100;
      const newPaid = Math.round((collectTarget.paidAmount + roundedAmt) * 100) / 100;
      const newCredit = Math.max(
        0,
        Math.round((collectTarget.creditAmount - roundedAmt) * 100) / 100
      );
      const newStatus: "pending" | "partial" | "paid" =
        newCredit <= 0 ? "paid" : "partial";

      const newEntry: CreditPaymentEntry = {
        amount: roundedAmt,
        paymentMode: collectMode,
        note: collectNote.trim(),
        collectedAtIso: todayIsoDate(),
        collectedAtMs: Date.now(),
      };

      await updateDoc(doc(db, "sales", collectTarget.id), {
        paidAmount: newPaid,
        amountReceived: newPaid,
        creditAmount: newCredit,
        creditStatus: newStatus,
        creditPayments: [...collectTarget.creditPayments, newEntry],
        updatedAt: serverTimestamp(),
      });

      setSuccessMsg(
        `Collected ₹${roundedAmt.toLocaleString("en-IN")} (${collectMode}) for Invoice #${collectTarget.invoiceNo}. Remaining credit: ₹${newCredit.toLocaleString("en-IN")}.`
      );
      setCollectTarget(null);
      setLoading(true);
      await fetchCreditBills();
    } catch (err) {
      console.error("Failed to collect credit payment:", err);
      setCollectError(
        err instanceof Error ? err.message : "Failed to collect payment."
      );
    } finally {
      setCollecting(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#F4F6F9]">
      {/* Burnt-Orange Sub-header */}
      <div className="bg-[#B8450E] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-[#9A380B]">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2 text-[11px] text-orange-100/90">
            <span>Sales</span>
            <span>/</span>
            <span className="font-semibold text-white">Credit Analytics</span>
            <span className="bg-[#8C3308] text-orange-50 text-[10px] font-semibold px-2 py-0.5 rounded border border-white/15">
              {summary.pendingCount} Pending Bills
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[17px] font-bold tracking-tight text-white flex items-center gap-2">
              <CreditCard className="w-4 h-4" />
              <span>Credit Analytics &amp; Collections</span>
            </h1>
            <span className="bg-white text-[#B8450E] text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-xs">
              Due: ₹{Math.round(summary.totalCreditDue).toLocaleString("en-IN")}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void fetchCreditBills();
            }}
            disabled={loading}
            className="bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-semibold px-3 py-1.5 rounded-md flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <Link
            href="/sales/pos"
            className="bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-semibold px-3.5 py-1.5 rounded-md flex items-center gap-1.5 shadow-xs border border-green-900/20"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>Open POS Terminal</span>
          </Link>
        </div>
      </div>

      {/* Filter & Summary Bar */}
      <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search bill no, customer, mobile..."
              className="w-full h-8 pl-8 pr-2.5 border border-slate-300 rounded-md text-[12.5px] bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
            />
          </div>

          <CustomSelect
            value={statusFilter}
            onChange={(val) => setStatusFilter(val as "pending" | "paid" | "all")}
            options={[
              { value: "pending", label: "Pending Credit" },
              { value: "paid", label: "Settled Credit" },
              { value: "all", label: "All Credit Bills" },
            ]}
            className="w-44"
            buttonClassName="h-8 px-2.5 bg-white border-slate-300 text-[12.5px] text-slate-800"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[12px] text-slate-600">
          <span>
            Pending Bills: <strong className="text-slate-900">{summary.pendingCount}</strong>
          </span>
          <span>
            Collected:{" "}
            <strong className="text-[#15803D]">
              ₹{Math.round(summary.totalCollected).toLocaleString("en-IN")}
            </strong>
          </span>
          <span>
            Total Credit Due:{" "}
            <strong className="text-[#B8450E]">
              ₹{Math.round(summary.totalCreditDue).toLocaleString("en-IN")}
            </strong>
          </span>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 p-4 flex flex-col gap-3 min-h-0">
        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-md text-[12.5px] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-2 rounded-md text-[12.5px] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMsg(null)}
              className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs flex-1 flex flex-col min-h-[300px]">
          <div className="flex-1 min-h-0 overflow-auto flex flex-col">
            <table className="w-full min-w-[820px] text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#7BC0E8] border-b border-[#63AEDB] text-slate-900 text-[11px] font-bold uppercase">
                  <th className="py-2 px-3 w-12 text-center">#</th>
                  <th className="py-2 px-3">BILL_NO</th>
                  <th className="py-2 px-3">DATE</th>
                  <th className="py-2 px-3">CUSTOMER</th>
                  <th className="py-2 px-3 text-right">BILL_AMOUNT</th>
                  <th className="py-2 px-3 text-right">PAID_AMOUNT</th>
                  <th className="py-2 px-3 text-right">CREDIT_DUE</th>
                  <th className="py-2 px-3 text-center">STATUS</th>
                  <th className="py-2 px-3 text-right w-32">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[12.5px] bg-white">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-500">
                      <div className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                        <span>Loading credit bills...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-slate-500">
                      No credit bills found for the selected filter.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((r, idx) => (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2 px-3 text-center text-slate-600 font-medium">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-3 font-mono font-bold">
                        <Link
                          href={`/customer/invoices/${r.invoiceNo}`}
                          target="_blank"
                          className="text-[#0369A1] hover:underline"
                        >
                          {r.invoiceNo}
                        </Link>
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-600 text-[12px]">
                        {r.dateDisplay}
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900">{r.customerName}</div>
                        {r.customerPhone && (
                          <div className="text-[11px] font-mono text-slate-500">
                            {r.customerPhone}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-slate-800">
                        ₹{Math.round(r.netAmount).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-[#15803D]">
                        ₹{Math.round(r.paidAmount).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2 px-3 text-right bg-[#FEF3C7]/60 font-bold text-[#B8450E]">
                        ₹{Math.round(r.creditAmount).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2 px-3 text-center">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                            r.creditStatus === "paid"
                              ? "bg-emerald-100 text-emerald-800"
                              : r.creditStatus === "partial"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-red-100 text-red-700"
                          }`}
                        >
                          {r.creditStatus === "paid"
                            ? "Paid"
                            : r.creditStatus === "partial"
                              ? "Partial"
                              : "Pending"}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right">
                        {r.creditAmount > 0 ? (
                          <button
                            type="button"
                            onClick={() => openCollectModal(r)}
                            className="h-7 px-2.5 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 shadow-2xs cursor-pointer"
                          >
                            <Banknote className="w-3.5 h-3.5" />
                            <span>Collect</span>
                          </button>
                        ) : (
                          <span className="text-[11px] font-semibold text-emerald-700">
                            Settled
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <div className="flex-1 bg-[#8D949E] border-t border-slate-300 min-h-[80px]" />
          </div>
        </div>
      </div>

      {/* Collect Payment Modal */}
      {collectTarget && (
        <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleCollectSubmit(e)}
            className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-md overflow-hidden"
          >
            <div className="bg-[#7BC0E8] px-4 py-2.5 flex items-center justify-between border-b border-[#63AEDB]">
              <span className="font-bold text-[13px] text-slate-900 flex items-center gap-2">
                <Banknote className="w-4 h-4" />
                <span>Collect Credit Payment</span>
              </span>
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
                className="text-slate-700 hover:text-slate-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 flex flex-col gap-3.5">
              <div className="bg-slate-50 border border-slate-200 rounded-md p-3 text-[12.5px] flex flex-col gap-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Invoice No:</span>
                  <strong className="font-mono text-slate-900">
                    #{collectTarget.invoiceNo}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Customer:</span>
                  <strong className="text-slate-900">{collectTarget.customerName}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Bill Amount:</span>
                  <span className="font-semibold text-slate-800">
                    ₹{collectTarget.netAmount.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Already Paid:</span>
                  <span className="font-semibold text-[#15803D]">
                    ₹{collectTarget.paidAmount.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200">
                  <span className="font-semibold text-[#B8450E]">Remaining Credit:</span>
                  <strong className="text-[14px] text-[#B8450E]">
                    ₹{collectTarget.creditAmount.toLocaleString("en-IN")}
                  </strong>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Collect Amount (₹) <span className="text-red-600">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  max={collectTarget.creditAmount}
                  step="0.01"
                  required
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value)}
                  className="w-full h-9 px-2.5 border border-slate-300 rounded-md text-[13px] font-bold text-slate-900 focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Payment Method <span className="text-red-600">*</span>
                </label>
                <CustomSelect
                  value={collectMode}
                  onChange={(val) => setCollectMode(val)}
                  options={[
                    { value: "Cash", label: "Cash" },
                    { value: "UPI", label: "UPI" },
                    { value: "Card", label: "Card" },
                    { value: "Bank Transfer", label: "Bank Transfer" },
                  ]}
                  buttonClassName="h-9 px-2.5 bg-white border-slate-300 text-[13px] text-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  value={collectNote}
                  onChange={(e) => setCollectNote(e.target.value)}
                  placeholder="Reference / remarks..."
                  className="w-full h-9 px-2.5 border border-slate-300 rounded-md text-[13px] text-slate-900 focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              {collectError && (
                <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-700 text-[12px] flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{collectError}</span>
                </div>
              )}
            </div>

            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
                className="h-9 px-3.5 rounded-md bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[13px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={collecting}
                className="h-9 px-4 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-[13px] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {collecting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>{collecting ? "Saving..." : "Pay & Collect"}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
