"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  where,
  writeBatch,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type Timestamp,
} from "firebase/firestore";
import {
  Banknote,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  FileText,
  Loader2,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  ShoppingCart,
  Smartphone,
  Split,
  Trash2,
  UserCheck,
} from "lucide-react";
import { getDb } from "@/lib/firebase";
import { CustomSelect } from "@/components/CustomSelect";
import { ConfirmDeleteModal } from "@/components/ConfirmDeleteModal";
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
import { getTodayDateKey } from "@/lib/sequence";

const PAGE_SIZE = 24;

interface SaleRecord {
  id: string;
  invoiceNo: string;
  dateKey: string;
  dateDisplay: string;
  timeDisplay: string;
  customerName: string;
  customerPhone: string;
  staffCode: string;
  paymentMode: string;
  subTotal: number;
  totalDiscount: number;
  roundOff: number;
  netAmount: number;
  refundAmount: number;
  creditAmount: number;
  totalUnits: number;
  lines: InvoiceLine[];
}

function formatSaleDate(dateKey: string, createdAt?: Timestamp | null): {
  dateDisplay: string;
  timeDisplay: string;
} {
  if (createdAt && typeof createdAt.toDate === "function") {
    const dt = createdAt.toDate();
    const dd = String(dt.getDate()).padStart(2, "0");
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const yyyy = dt.getFullYear();
    const timeDisplay = dt
      .toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      })
      .toLowerCase();
    return { dateDisplay: `${dd}/${mm}/${yyyy}`, timeDisplay };
  }
  if (dateKey && dateKey.length === 8) {
    return {
      dateDisplay: `${dateKey.slice(0, 2)}/${dateKey.slice(2, 4)}/${dateKey.slice(4, 8)}`,
      timeDisplay: "—",
    };
  }
  return { dateDisplay: "—", timeDisplay: "—" };
}

function renderPaymentBadge(mode: string) {
  const upper = mode.toUpperCase();
  if (upper === "CASH") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10.5px] font-bold uppercase">
        <Banknote className="w-3 h-3" />
        CASH
      </span>
    );
  }
  if (upper === "CARD") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[10.5px] font-bold uppercase">
        <CreditCard className="w-3 h-3" />
        CARD
      </span>
    );
  }
  if (upper === "SPLIT") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-700 text-[10.5px] font-bold uppercase">
        <Split className="w-3 h-3" />
        SPLIT
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10.5px] font-bold uppercase">
      <Smartphone className="w-3 h-3" />
      {upper || "UPI"}
    </span>
  );
}

export function SalesListWorkspace() {
  const todayDateKey = useMemo(() => getTodayDateKey(), []);

  const [rows, setRows] = useState<SaleRecord[]>([]);
  const [totalAllCount, setTotalAllCount] = useState(0);
  const [filteredCount, setFilteredCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<SaleRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [bizSettings, setBizSettings] = useState<BusinessSettings>(
    DEFAULT_BUSINESS_SETTINGS
  );
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState<"TODAY" | "ALL">("TODAY");

  const [pageIndex, setPageIndex] = useState(0);
  const [pageCursors, setPageCursors] = useState<(QueryDocumentSnapshot<DocumentData> | null)[]>([
    null,
  ]);
  const [lastVisibleDoc, setLastVisibleDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);

  const buildFilterConstraints = useCallback((): QueryConstraint[] => {
    const constraints: QueryConstraint[] = [];
    if (dateFilter === "TODAY") {
      constraints.push(where("dateKey", "==", todayDateKey));
    }
    if (paymentFilter !== "ALL") {
      constraints.push(where("paymentMode", "==", paymentFilter));
    }
    return constraints;
  }, [dateFilter, paymentFilter, todayDateKey]);

  const fetchCounts = useCallback(async () => {
    const db = getDb();
    if (!db) return;
    const colRef = collection(db, "sales");
    const constraints = buildFilterConstraints();

    const [allSnap, filteredSnap] = await Promise.all([
      getCountFromServer(colRef),
      constraints.length > 0
        ? getCountFromServer(query(colRef, ...constraints))
        : getCountFromServer(colRef),
    ]);

    setTotalAllCount(allSnap.data().count);
    setFilteredCount(filteredSnap.data().count);
  }, [buildFilterConstraints]);

  const fetchPage = useCallback(
    async (
      targetPageIndex: number,
      cursor: QueryDocumentSnapshot<DocumentData> | null
    ) => {
      const db = getDb();
      if (!db) {
        setLoading(false);
        return;
      }

      try {
        const colRef = collection(db, "sales");
        const constraints = buildFilterConstraints();
        let snapshot;

        try {
          const q = cursor
            ? query(
                colRef,
                ...constraints,
                orderBy("createdAt", "desc"),
                startAfter(cursor),
                limit(PAGE_SIZE)
              )
            : query(
                colRef,
                ...constraints,
                orderBy("createdAt", "desc"),
                limit(PAGE_SIZE)
              );
          snapshot = await getDocs(q);
        } catch {
          // Fallback if composite index for (dateKey/paymentMode + createdAt) is not yet created
          const fallbackQ = cursor
            ? query(colRef, ...constraints, startAfter(cursor), limit(PAGE_SIZE))
            : query(colRef, ...constraints, limit(PAGE_SIZE));
          snapshot = await getDocs(fallbackQ);
        }

        await fetchCounts();

        const items: SaleRecord[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            const dateKey = String(data.dateKey ?? "");
            const { dateDisplay, timeDisplay } = formatSaleDate(
              dateKey,
              (data.createdAt as Timestamp | undefined) ?? null
            );
            return {
              id: d.id,
              invoiceNo: String(data.invoiceNo ?? d.id),
              dateKey,
              dateDisplay,
              timeDisplay,
              customerName: String(data.customerName ?? "Walk-in Buyer"),
              customerPhone: String(data.customerPhone ?? ""),
              staffCode: String(data.staffCode ?? ""),
              paymentMode: String(data.paymentMode ?? "Cash"),
              subTotal: Number(data.subTotal ?? 0),
              totalDiscount: Number(data.totalDiscount ?? 0),
              roundOff: Number(data.roundOff ?? 0),
              netAmount: Number(data.netAmount ?? 0),
              refundAmount: Math.max(
                0,
                Number(
                  data.refundAmount ??
                    (Number(data.netAmount ?? 0) < 0
                      ? Math.abs(Number(data.netAmount ?? 0))
                      : 0)
                )
              ),
              creditAmount: Math.max(0, Number(data.creditAmount ?? 0)),
              totalUnits: Number(data.totalUnits ?? 0),
              lines: Array.isArray(data.lines) ? (data.lines as InvoiceLine[]) : [],
            };
          })
          .sort((a, b) => b.invoiceNo.localeCompare(a.invoiceNo));

        setRows(items);
        setPageIndex(targetPageIndex);
        setLastVisibleDoc(
          snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null
        );
      } catch (err) {
        console.error("Failed to fetch sales list:", err);
      } finally {
        setLoading(false);
      }
    },
    [buildFilterConstraints, fetchCounts]
  );

  useEffect(() => {
    const init = async () => {
      const biz = await loadBusinessSettings();
      setBizSettings(biz);
      if (biz.logoUrl) {
        const dataUrl = await preloadImageAsDataUrl(biz.logoUrl);
        setLogoDataUrl(dataUrl);
      }
      await fetchPage(0, null);
    };
    void init();
  }, [fetchPage]);

  const handleRefresh = () => {
    setLoading(true);
    setPageCursors([null]);
    void fetchPage(0, null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const row = deleteTarget;
    const db = getDb();
    if (!db) return;
    setDeleting(true);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, "sales", row.id));

      const productQtyMap = new Map<string, number>();
      const barcodeIdsToRestore: string[] = [];

      for (const line of row.lines as Array<
        InvoiceLine & { productId?: string; barcodeDocId?: string }
      >) {
        if (line.barcodeDocId) {
          barcodeIdsToRestore.push(line.barcodeDocId);
        }
        if (line.productId && line.qty > 0) {
          productQtyMap.set(
            line.productId,
            (productQtyMap.get(line.productId) ?? 0) + line.qty
          );
        }
      }

      await Promise.all([
        ...barcodeIdsToRestore.map(async (bcId) => {
          const bcRef = doc(db, "barcodes", bcId);
          const snap = await getDoc(bcRef);
          if (snap.exists()) {
            batch.update(bcRef, {
              status: "available",
              soldInvoiceNo: "",
            });
          }
        }),
        ...Array.from(productQtyMap.entries()).map(async ([prodId, restoreQty]) => {
          const prodRef = doc(db, "products", prodId);
          const snap = await getDoc(prodRef);
          if (snap.exists()) {
            batch.update(prodRef, {
              stock: increment(restoreQty),
              updatedAt: serverTimestamp(),
            });
          }
        }),
      ]);

      await batch.commit();
      setDeleteTarget(null);
      setLoading(true);
      await fetchPage(pageIndex, pageCursors[pageIndex] ?? null);
    } catch (err) {
      console.error("Failed to delete sale:", err);
    } finally {
      setDeleting(false);
    }
  };

  const handleNextPage = () => {
    if (!lastVisibleDoc) return;
    setLoading(true);
    const nextIndex = pageIndex + 1;
    const updated = [...pageCursors];
    updated[nextIndex] = lastVisibleDoc;
    setPageCursors(updated);
    void fetchPage(nextIndex, lastVisibleDoc);
  };

  const handlePrevPage = () => {
    if (pageIndex === 0) return;
    setLoading(true);
    const prevIndex = pageIndex - 1;
    void fetchPage(prevIndex, pageCursors[prevIndex] ?? null);
  };

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.invoiceNo.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.customerPhone.toLowerCase().includes(q) ||
        r.lines.some((l) => l.productName.toLowerCase().includes(q))
    );
  }, [rows, searchTerm]);

  const pageUnits = useMemo(
    () => filteredRows.reduce((sum, r) => sum + r.totalUnits, 0),
    [filteredRows]
  );
  const pageRevenue = useMemo(
    () => filteredRows.reduce((sum, r) => sum + r.netAmount, 0),
    [filteredRows]
  );
  const pageRefunded = useMemo(
    () => filteredRows.reduce((sum, r) => sum + r.refundAmount, 0),
    [filteredRows]
  );

  const totalPages = Math.max(1, Math.ceil(filteredCount / PAGE_SIZE));
  const hasNextPage = pageIndex + 1 < totalPages && rows.length === PAGE_SIZE;
  const hasPrevPage = pageIndex > 0;

  const toInvoiceData = (r: SaleRecord): InvoiceData => ({
    invoiceNo: r.invoiceNo,
    dateText: r.dateDisplay,
    customerName: r.customerName,
    customerPhone: r.customerPhone,
    paymentMode: r.paymentMode,
    subTotal: r.subTotal,
    totalDiscount: r.totalDiscount,
    roundOff: r.roundOff,
    netAmount: r.netAmount,
    totalUnits: r.totalUnits,
    lines: r.lines,
  });

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#F4F6F9]">
      {/* Burnt-Orange Sub-header Bar (matching reference screenshot) */}
      <div className="bg-[#B8450E] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-[#9A380B]">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2 text-[11px] text-orange-100/90">
            <span>Sales Manager</span>
            <span>/</span>
            <span className="font-semibold text-white">Sales &amp; Invoices</span>
            <span className="bg-white text-[#B8450E] text-[10px] font-bold px-2 py-0.5 rounded">
              {totalAllCount} Total
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[17px] font-bold tracking-tight text-white">
              Sales &amp; Invoices Directory
            </h1>
            <span className="bg-white text-[#B8450E] text-[11px] font-bold px-2.5 py-0.5 rounded shadow-xs">
              {filteredCount} invoices
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-semibold px-3 py-1.5 rounded-md flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#B8450E] ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <Link
            href="/sales/analytics"
            className="bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-semibold px-3 py-1.5 rounded-md flex items-center gap-1.5 shadow-xs"
          >
            <UserCheck className="w-3.5 h-3.5 text-[#B8450E]" />
            <span>Employee Sales</span>
          </Link>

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
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search bill no, customer, mobile, or item..."
              className="w-full h-8 pl-8 pr-3 text-[12.5px] bg-white border border-slate-300 rounded-md text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
            />
          </div>

          <CustomSelect
            value={paymentFilter}
            onChange={(val) => {
              setLoading(true);
              setPageCursors([null]);
              setPaymentFilter(val);
            }}
            className="w-full sm:w-44"
            buttonClassName="h-8 px-2.5 bg-white border-slate-300 text-[12.5px] font-medium text-slate-800"
            options={[
              { value: "ALL", label: "All Payment Modes" },
              { value: "Cash", label: "Cash" },
              { value: "UPI", label: "UPI" },
              { value: "Card", label: "Card" },
              { value: "Split", label: "Split" },
            ]}
          />

          <CustomSelect
            value={dateFilter}
            onChange={(val) => {
              setLoading(true);
              setPageCursors([null]);
              setDateFilter(val as "TODAY" | "ALL");
            }}
            className="w-full sm:w-36"
            buttonClassName="h-8 px-2.5 bg-white border-slate-300 text-[12.5px] font-medium text-slate-800"
            options={[
              { value: "TODAY", label: "Today" },
              { value: "ALL", label: "All Time" },
            ]}
          />
        </div>

        <div className="flex items-center gap-3 text-[12.5px] text-slate-600">
          <span>
            Units: <strong className="text-slate-900">{pageUnits} pcs</strong>
          </span>
          <span className="text-slate-300">|</span>
          <span>
            Revenue:{" "}
            <strong className="text-[#15803D]">
              ₹{pageRevenue.toLocaleString("en-IN")}
            </strong>
          </span>
          <span className="text-slate-300">|</span>
          <span>
            Refunded:{" "}
            <strong className="text-red-700">
              ₹{Math.round(pageRefunded).toLocaleString("en-IN")}
            </strong>
          </span>
          <span className="text-slate-300">|</span>
          <span>
            Bills: <strong className="text-[#15803D]">{filteredCount}</strong>
          </span>
        </div>
      </div>

      {/* Main Directory Table */}
      <div className="flex-1 p-3 flex flex-col min-h-0">
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs flex-1 flex flex-col min-h-0">
          <div className="flex-1 min-h-0 overflow-auto flex flex-col">
            <table className="w-full min-w-[920px] text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#7BC0E8] border-b border-[#63AEDB] text-slate-900 text-[11px] font-bold uppercase tracking-wider">
                  <th className="py-2 px-3 w-14 text-center">#</th>
                  <th className="py-2 px-3 whitespace-nowrap">
                    BILL_NO{" "}
                    <span className="font-normal lowercase text-slate-700">invoice</span>
                  </th>
                  <th className="py-2 px-3 whitespace-nowrap">
                    DATE_TIME{" "}
                    <span className="font-normal lowercase text-slate-700">stamp</span>
                  </th>
                  <th className="py-2 px-3 whitespace-nowrap">
                    CUSTOMER{" "}
                    <span className="font-normal lowercase text-slate-700">buyer</span>
                  </th>
                  <th className="py-2 px-3 whitespace-nowrap">
                    ITEMS{" "}
                    <span className="font-normal lowercase text-slate-700">
                      lines/pcs
                    </span>
                  </th>
                  <th className="py-2 px-3 whitespace-nowrap">
                    PAYMENT_MODE{" "}
                    <span className="font-normal lowercase text-slate-700">mode</span>
                  </th>
                  <th className="py-2 px-3 whitespace-nowrap">
                    DISCOUNT{" "}
                    <span className="font-normal lowercase text-slate-700">inr</span>
                  </th>
                  <th className="py-2 px-3 whitespace-nowrap">
                    NET_AMOUNT{" "}
                    <span className="font-normal lowercase text-slate-700">inr</span>
                  </th>
                  <th className="py-2 px-3 whitespace-nowrap text-right">
                    REFUNDED{" "}
                    <span className="font-normal lowercase text-slate-700">inr</span>
                  </th>
                  <th className="py-2 px-3 text-right whitespace-nowrap">ACTIONS</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200 text-[12.5px] bg-white">
                {loading ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-500">
                      <div className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                        <span>Loading sales invoices (limit {PAGE_SIZE})...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-500">
                      No invoices found for the selected filter.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => {
                    const itemNames = row.lines
                      .map((l) => l.productName)
                      .filter(Boolean)
                      .join(", ");
                    const truncatedItems =
                      itemNames.length > 42 ? `${itemNames.slice(0, 42)}...` : itemNames;

                    return (
                      <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2 px-3 text-center">
                          <div className="w-7 h-7 mx-auto rounded bg-[#FFF7ED] border border-[#FED7AA] text-[#B8450E] flex items-center justify-center">
                            <Receipt className="w-3.5 h-3.5" />
                          </div>
                        </td>

                        <td className="py-2 px-3 whitespace-nowrap">
                          <div className="font-mono font-bold text-slate-900 leading-tight">
                            {row.invoiceNo}
                          </div>
                          <div className="text-[11px] text-slate-500 leading-tight mt-0.5">
                            Fashion &amp; Forward
                          </div>
                        </td>

                        <td className="py-2 px-3 whitespace-nowrap">
                          <div className="font-semibold text-slate-900 leading-tight">
                            {row.dateDisplay}
                          </div>
                          <div className="text-[11px] text-slate-500 leading-tight mt-0.5">
                            {row.timeDisplay}
                          </div>
                        </td>

                        <td className="py-2 px-3 whitespace-nowrap">
                          <div className="text-slate-700 font-medium">
                            {row.customerName}
                          </div>
                          {row.customerPhone && (
                            <div className="text-[11px] text-slate-500 font-mono">
                              {row.customerPhone}
                            </div>
                          )}
                        </td>

                        <td className="py-2 px-3">
                          <div className="font-semibold text-slate-900 leading-tight">
                            {row.lines.length} lines ({row.totalUnits} pcs)
                          </div>
                          <div className="text-[11px] text-slate-500 leading-tight mt-0.5">
                            {truncatedItems || "—"}
                          </div>
                        </td>

                        <td className="py-2 px-3 whitespace-nowrap">
                          {renderPaymentBadge(row.paymentMode)}
                        </td>

                        <td className="py-2 px-3 whitespace-nowrap text-slate-600">
                          {row.totalDiscount > 0
                            ? `₹${Math.round(row.totalDiscount)}`
                            : "—"}
                        </td>

                        <td className="py-2 px-3 whitespace-nowrap">
                          <div
                            className={`font-bold ${
                              row.netAmount < 0 ? "text-red-700" : "text-[#15803D]"
                            }`}
                          >
                            {row.netAmount < 0
                              ? `-₹${Math.abs(Math.round(row.netAmount)).toLocaleString("en-IN")}`
                              : `₹${Math.round(row.netAmount).toLocaleString("en-IN")}`}
                          </div>
                          {row.refundAmount > 0 && (
                            <div className="mt-0.5 inline-flex items-center px-1.5 py-0.5 rounded bg-red-50 border border-red-200 text-red-700 text-[10.5px] font-bold">
                              Refunded: ₹{Math.round(row.refundAmount).toLocaleString("en-IN")}
                            </div>
                          )}
                          {row.creditAmount > 0 && (
                            <div className="mt-0.5 inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[#B8450E] text-[10.5px] font-bold">
                              Credit: ₹{Math.round(row.creditAmount).toLocaleString("en-IN")}
                            </div>
                          )}
                        </td>

                        <td
                          className={`py-2 px-3 text-right whitespace-nowrap font-bold ${
                            row.refundAmount > 0
                              ? "bg-red-50/70 text-red-700"
                              : "text-slate-400 font-normal"
                          }`}
                        >
                          {row.refundAmount > 0
                            ? `₹${Math.round(row.refundAmount).toLocaleString("en-IN")}`
                            : "—"}
                        </td>

                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                downloadA4InvoicePdf(toInvoiceData(row), {
                                  settings: bizSettings,
                                  logoDataUrl,
                                })
                              }
                              title="Download A4 Invoice PDF"
                              className="h-7 px-2 rounded bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#15803D] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <FileText className="w-3 h-3" />
                              <span>A4</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                downloadThermalInvoicePdf(toInvoiceData(row), {
                                  settings: bizSettings,
                                  logoDataUrl,
                                })
                              }
                              title="Download Thermal Receipt PDF"
                              className="h-7 px-2 rounded bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Printer className="w-3 h-3" />
                              <span>Print</span>
                            </button>

                            <Link
                              href={`/customer/invoices/${row.invoiceNo}`}
                              target="_blank"
                              title="View Customer Invoice"
                              className="p-1.5 rounded bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#15803D]"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </Link>

                            <button
                              type="button"
                              onClick={() => setDeleteTarget(row)}
                              title="Delete Invoice"
                              className="p-1.5 rounded bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            <div className="flex-1 bg-[#8D949E] border-t border-slate-300 min-h-[40px]" />
          </div>

          {/* Bottom Pagination Bar */}
          <div className="px-4 py-2.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-[12px] text-slate-600">
            <div className="flex items-center gap-2">
              <span>
                Page <strong className="text-slate-900">{pageIndex + 1}</strong> of{" "}
                <strong className="text-slate-900">{totalPages}</strong>
              </span>
              <span className="text-slate-300">|</span>
              <span>{PAGE_SIZE} rows / page</span>
              <span className="text-slate-300">|</span>
              <span className="font-semibold text-[#15803D]">
                {filteredCount} total invoices
              </span>
              <span className="text-slate-300">|</span>
              <span className="font-semibold text-red-700">
                Total Refunded: ₹{Math.round(pageRefunded).toLocaleString("en-IN")}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrevPage}
                disabled={!hasPrevPage || loading}
                className="h-7 px-2.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <span className="px-2 font-semibold text-slate-800">
                {pageIndex + 1} / {totalPages}
              </span>
              <button
                type="button"
                onClick={handleNextPage}
                disabled={!hasNextPage || loading}
                className="h-7 px-2.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title="Delete Sales Invoice"
        itemLabel={deleteTarget ? `Invoice #${deleteTarget.invoiceNo}` : "Invoice"}
        details={
          deleteTarget
            ? `${deleteTarget.customerName} • ${deleteTarget.totalUnits} pcs • ₹${Math.round(
                deleteTarget.netAmount
              ).toLocaleString("en-IN")} (Stock & barcodes will be restored)`
            : undefined
        }
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
