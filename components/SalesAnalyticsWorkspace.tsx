"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  Timestamp,
  where,
} from "firebase/firestore";
import {
  AlertCircle,
  BarChart3,
  Loader2,
  RefreshCw,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { getDb } from "@/lib/firebase";
import { CustomDatePicker } from "@/components/CustomDatePicker";

interface AnalyticsLineItem {
  barcodeDocId?: string;
  productId?: string;
  productName?: string;
  qty: number;
  costPerPiece?: number;
}

interface AnalyticsSaleRow {
  id: string;
  invoiceNo: string;
  dateDisplay: string;
  customerName: string;
  linesCount: number;
  totalUnits: number;
  netAmount: number;
  refundAmount: number;
  creditAmount: number;
  purchasedAmount: number;
  profitAmount: number;
}

function toIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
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

export function SalesAnalyticsWorkspace() {
  const initialDates = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    return {
      todayIso: toIsoDate(now),
      monthStartIso: toIsoDate(monthStart),
      yearStartIso: `${now.getFullYear()}-01-01`,
    };
  }, []);

  const [fromIso, setFromIso] = useState(initialDates.todayIso);
  const [toIso, setToIso] = useState(initialDates.todayIso);

  const [rows, setRows] = useState<AnalyticsSaleRow[]>([]);
  const [totalExpenses, setTotalExpenses] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchAnalytics = useCallback(async () => {
    const db = getDb();
    if (!db) {
      setErrorMsg("Firebase is not configured.");
      setLoading(false);
      return;
    }

    if (!fromIso || !toIso) return;

    const [fy, fm, fd] = fromIso.split("-").map(Number);
    const [ty, tm, td] = toIso.split("-").map(Number);
    const startDate = new Date(fy, (fm || 1) - 1, fd || 1, 0, 0, 0, 0);
    const endDate = new Date(ty, (tm || 1) - 1, td || 1, 23, 59, 59, 999);

    try {
      const startTs = Timestamp.fromDate(startDate);
      const endTs = Timestamp.fromDate(endDate);

      const [salesSnap, expensesSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, "sales"),
            where("createdAt", ">=", startTs),
            where("createdAt", "<=", endTs),
            orderBy("createdAt", "desc")
          )
        ),
        getDocs(
          query(
            collection(db, "expenses"),
            where("dateIso", ">=", fromIso),
            where("dateIso", "<=", toIso)
          )
        ),
      ]);

      // Sum expenses in range
      const expSum = expensesSnap.docs.reduce(
        (sum, d) => sum + Number(d.data().amount ?? 0),
        0
      );
      setTotalExpenses(Math.round(expSum * 100) / 100);

      // Collect missing barcode/product cost lookups (cached to avoid duplicate reads)
      const barcodeCostCache = new Map<string, number>();
      const productCostCache = new Map<string, number>();
      const missingBarcodeIds = new Set<string>();
      const missingProductIds = new Set<string>();

      const rawSales = salesSnap.docs.map((d) => ({
        id: d.id,
        data: d.data(),
      }));

      for (const s of rawSales) {
        const lines = Array.isArray(s.data.lines)
          ? (s.data.lines as AnalyticsLineItem[])
          : [];
        for (const l of lines) {
          if (l.costPerPiece === undefined || l.costPerPiece === null) {
            if (l.barcodeDocId) missingBarcodeIds.add(l.barcodeDocId);
            if (l.productId) missingProductIds.add(l.productId);
          }
        }
      }

      await Promise.all([
        ...Array.from(missingBarcodeIds).map(async (bcId) => {
          const snap = await getDoc(doc(db, "barcodes", bcId));
          if (snap.exists()) {
            barcodeCostCache.set(bcId, Number(snap.data().costPerPiece ?? 0));
          }
        }),
        ...Array.from(missingProductIds).map(async (prodId) => {
          const snap = await getDoc(doc(db, "products", prodId));
          if (snap.exists()) {
            productCostCache.set(
              prodId,
              Number(snap.data().lastPurchaseRate ?? 0)
            );
          }
        }),
      ]);

      const computedRows: AnalyticsSaleRow[] = rawSales.map(({ id, data }) => {
        const lines = Array.isArray(data.lines)
          ? (data.lines as AnalyticsLineItem[])
          : [];
        const netAmount = Number(data.netAmount ?? 0);
        const refundAmount = Math.max(
          0,
          Number(data.refundAmount ?? (netAmount < 0 ? Math.abs(netAmount) : 0))
        );
        const creditAmount = Math.max(0, Number(data.creditAmount ?? 0));

        let purchasedAmount = 0;
        for (const l of lines) {
          const qty = Number(l.qty ?? 0);
          let cost = Number(l.costPerPiece ?? NaN);
          if (Number.isNaN(cost)) {
            if (l.barcodeDocId && barcodeCostCache.has(l.barcodeDocId)) {
              cost = barcodeCostCache.get(l.barcodeDocId) ?? 0;
            } else if (l.productId && productCostCache.has(l.productId)) {
              cost = productCostCache.get(l.productId) ?? 0;
            } else {
              cost = 0;
            }
          }
          purchasedAmount += cost * qty;
        }

        const roundedPurchase = Math.round(purchasedAmount * 100) / 100;
        const profitAmount =
          Math.round((netAmount - creditAmount - roundedPurchase) * 100) / 100;

        return {
          id,
          invoiceNo: String(data.invoiceNo ?? id),
          dateDisplay: formatDateDisplay(
            String(data.dateKey ?? ""),
            (data.createdAt as Timestamp | undefined) ?? null
          ),
          customerName: String(data.customerName ?? "Walk-in Buyer"),
          linesCount: lines.length,
          totalUnits: Number(data.totalUnits ?? 0),
          netAmount,
          refundAmount,
          creditAmount,
          purchasedAmount: roundedPurchase,
          profitAmount,
        };
      });

      setErrorMsg(null);
      setRows(computedRows);
    } catch (err) {
      console.error("Failed to load sales analytics:", err);
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to load sales analytics."
      );
    } finally {
      setLoading(false);
    }
  }, [fromIso, toIso]);

  useEffect(() => {
    const init = async () => {
      await fetchAnalytics();
    };
    void init();
  }, [fetchAnalytics]);

  const totalSaleAmount = useMemo(
    () => rows.reduce((sum, r) => sum + r.netAmount, 0),
    [rows]
  );
  const totalRefundAmount = useMemo(
    () => rows.reduce((sum, r) => sum + r.refundAmount, 0),
    [rows]
  );
  const totalCreditAmount = useMemo(
    () => rows.reduce((sum, r) => sum + r.creditAmount, 0),
    [rows]
  );
  const totalPurchaseAmount = useMemo(
    () => rows.reduce((sum, r) => sum + r.purchasedAmount, 0),
    [rows]
  );

  const realizedSaleAmount = Math.max(0, totalSaleAmount - totalCreditAmount);
  const finalNet =
    Math.round(
      (totalSaleAmount - totalCreditAmount - totalPurchaseAmount - totalExpenses) * 100
    ) / 100;
  const isProfit = finalNet >= 0;
  const totalCostBase = totalPurchaseAmount + totalExpenses;
  const profitOrLossPct =
    totalCostBase > 0
      ? (Math.abs(finalNet) / totalCostBase) * 100
      : realizedSaleAmount > 0
      ? 100
      : 0;

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#F4F6F9]">
      {/* Burnt-Orange Sub-header */}
      <div className="bg-[#B8450E] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-[#9A380B]">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2 text-[11px] text-orange-100/90">
            <span>Sales</span>
            <span>/</span>
            <span className="font-semibold text-white">Sales Analytics</span>
            <span className="bg-[#8C3308] text-orange-50 text-[10px] font-semibold px-2 py-0.5 rounded border border-white/15">
              {rows.length} Bills
            </span>
          </div>
          <h1 className="text-[17px] font-bold tracking-tight text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4" />
            <span>Sales, Purchase Cost &amp; Net Profit Analytics</span>
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void fetchAnalytics();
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

      {/* Date Range Filter Strip */}
      <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <span className="text-[12px] font-semibold text-slate-700">From:</span>
            <CustomDatePicker
              value={fromIso}
              onChange={(iso) => {
                if (iso) {
                  setLoading(true);
                  setFromIso(iso);
                }
              }}
              className="w-40"
              buttonClassName="h-8 px-2.5 bg-white border-slate-300 text-[12.5px] text-slate-800"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[12px] font-semibold text-slate-700">To:</span>
            <CustomDatePicker
              value={toIso}
              onChange={(iso) => {
                if (iso) {
                  setLoading(true);
                  setToIso(iso);
                }
              }}
              className="w-40"
              buttonClassName="h-8 px-2.5 bg-white border-slate-300 text-[12.5px] text-slate-800"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setFromIso(initialDates.todayIso);
                setToIso(initialDates.todayIso);
              }}
              className="h-8 px-2.5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11.5px] font-semibold text-slate-700 cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setFromIso(initialDates.monthStartIso);
                setToIso(initialDates.todayIso);
              }}
              className="h-8 px-2.5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11.5px] font-semibold text-slate-700 cursor-pointer"
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setFromIso(initialDates.yearStartIso);
                setToIso(initialDates.todayIso);
              }}
              className="h-8 px-2.5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11.5px] font-semibold text-slate-700 cursor-pointer"
            >
              This Year
            </button>
          </div>
        </div>

        <div className="text-[12px] text-slate-600">
          Bills in Range: <strong className="text-slate-900">{rows.length}</strong>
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

        {/* Sales Profit Breakdown Table */}
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs flex-1 flex flex-col min-h-[280px]">
          <div className="flex-1 min-h-0 overflow-auto flex flex-col">
            <table className="w-full min-w-[780px] text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#7BC0E8] border-b border-[#63AEDB] text-slate-900 text-[11px] font-bold uppercase">
                  <th className="py-2 px-3 w-12 text-center">#</th>
                  <th className="py-2 px-3">BILL_NO</th>
                  <th className="py-2 px-3">DATE</th>
                  <th className="py-2 px-3">CUSTOMER</th>
                  <th className="py-2 px-3">ITEMS</th>
                  <th className="py-2 px-3 text-right">NET_SALE_AMOUNT</th>
                  <th className="py-2 px-3 text-right">REFUNDED</th>
                  <th className="py-2 px-3 text-right">CREDIT_DUE</th>
                  <th className="py-2 px-3 text-right">PURCHASED_AMOUNT</th>
                  <th className="py-2 px-3 text-right">BILL_PROFIT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[12.5px] bg-white">
                {loading ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-500">
                      <div className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                        <span>Calculating sales &amp; profit analytics...</span>
                      </div>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-500">
                      No sales recorded in this date range.
                    </td>
                  </tr>
                ) : (
                  rows.map((r, idx) => (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2 px-3 text-center text-slate-600 font-medium">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-slate-900">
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
                      <td className="py-2 px-3 text-slate-700">{r.customerName}</td>
                      <td className="py-2 px-3 text-slate-700">
                        {r.linesCount} lines ({r.totalUnits} pcs)
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-bold ${
                          r.netAmount < 0 ? "text-red-700" : "text-slate-900"
                        }`}
                      >
                        {r.netAmount < 0
                          ? `-₹${Math.abs(Math.round(r.netAmount)).toLocaleString("en-IN")}`
                          : `₹${Math.round(r.netAmount).toLocaleString("en-IN")}`}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-semibold ${
                          r.refundAmount > 0
                            ? "bg-red-50 text-red-700"
                            : "text-slate-400"
                        }`}
                      >
                        {r.refundAmount > 0
                          ? `₹${Math.round(r.refundAmount).toLocaleString("en-IN")}`
                          : "—"}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-semibold ${
                          r.creditAmount > 0
                            ? "bg-[#FEF3C7]/70 text-[#B8450E]"
                            : "text-slate-400"
                        }`}
                      >
                        {r.creditAmount > 0
                          ? `₹${Math.round(r.creditAmount).toLocaleString("en-IN")}`
                          : "—"}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-slate-700">
                        ₹{r.purchasedAmount.toLocaleString("en-IN")}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-bold ${
                          r.profitAmount >= 0
                            ? "bg-[#DCFCE7]/80 text-[#15803D]"
                            : "bg-[#FEE2E2]/80 text-[#B91C1C]"
                        }`}
                      >
                        {r.profitAmount >= 0 ? "+" : "-"}₹
                        {Math.abs(Math.round(r.profitAmount)).toLocaleString("en-IN")}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <div className="flex-1 bg-[#8D949E] border-t border-slate-300 min-h-[60px]" />
          </div>
        </div>

        {/* Bottom Financial Summary Cards (Total Sale, Refunded, Credit Due, Total Purchase, Expenses, Final Net Profit/Loss) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 shrink-0">
          <div className="bg-white border border-slate-200 rounded-md p-3.5 shadow-2xs">
            <div className="text-[11px] font-bold uppercase text-slate-500">
              Total Sale Amount
            </div>
            <div className="text-[22px] font-extrabold text-slate-900 mt-0.5">
              {totalSaleAmount < 0
                ? `-₹${Math.abs(Math.round(totalSaleAmount)).toLocaleString("en-IN")}`
                : `₹${Math.round(totalSaleAmount).toLocaleString("en-IN")}`}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Across {rows.length} bills
            </div>
          </div>

          <div className="bg-white border border-red-200 rounded-md p-3.5 shadow-2xs">
            <div className="text-[11px] font-bold uppercase text-red-700">
              Total Refunded (-)
            </div>
            <div className="text-[22px] font-extrabold text-red-700 mt-0.5">
              ₹{Math.round(totalRefundAmount).toLocaleString("en-IN")}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Customer return refunds
            </div>
          </div>

          <div className="bg-white border border-rose-200 rounded-md p-3.5 shadow-2xs">
            <div className="text-[11px] font-bold uppercase text-[#B8450E] flex items-center justify-between">
              <span>Credit Due (-)</span>
              <Link
                href="/sales/credit-analytics"
                className="text-[10px] font-semibold text-[#0369A1] hover:underline normal-case"
              >
                Collect →
              </Link>
            </div>
            <div className="text-[22px] font-extrabold text-[#B8450E] mt-0.5">
              ₹{Math.round(totalCreditAmount).toLocaleString("en-IN")}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Realized: ₹{Math.round(realizedSaleAmount).toLocaleString("en-IN")}
            </div>
          </div>

          <div className="bg-white border border-sky-200 rounded-md p-3.5 shadow-2xs">
            <div className="text-[11px] font-bold uppercase text-[#0369A1]">
              Total Purchase Amount (COGS)
            </div>
            <div className="text-[22px] font-extrabold text-slate-900 mt-0.5">
              ₹{Math.round(totalPurchaseAmount).toLocaleString("en-IN")}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Sum of item purchase cost
            </div>
          </div>

          <div className="bg-white border border-amber-200 rounded-md p-3.5 shadow-2xs">
            <div className="text-[11px] font-bold uppercase text-[#B45309]">
              Expenses (Selected Range)
            </div>
            <div className="text-[22px] font-extrabold text-[#B8450E] mt-0.5">
              ₹{Math.round(totalExpenses).toLocaleString("en-IN")}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              From {fromIso} to {toIso}
            </div>
          </div>

          <div
            className={`rounded-md p-3.5 border shadow-2xs ${
              isProfit
                ? "bg-[#DCFCE7] border-emerald-300"
                : "bg-[#FEE2E2] border-red-300"
            }`}
          >
            <div
              className={`text-[11px] font-bold uppercase flex items-center justify-between ${
                isProfit ? "text-[#15803D]" : "text-[#B91C1C]"
              }`}
            >
              <span>Final Net {isProfit ? "Profit" : "Loss"}</span>
              {isProfit ? (
                <TrendingUp className="w-4 h-4" />
              ) : (
                <TrendingDown className="w-4 h-4" />
              )}
            </div>
            <div
              className={`text-[22px] font-extrabold mt-0.5 ${
                isProfit ? "text-[#15803D]" : "text-[#B91C1C]"
              }`}
            >
              {isProfit ? "+" : "-"}₹
              {Math.abs(Math.round(finalNet)).toLocaleString("en-IN")}
            </div>
            <div
              className={`text-[12px] font-bold mt-0.5 ${
                isProfit ? "text-emerald-800" : "text-red-800"
              }`}
            >
              {profitOrLossPct.toFixed(2)}% {isProfit ? "Profit" : "Loss"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
