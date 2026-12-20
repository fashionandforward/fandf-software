"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  updateDoc,
  where,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ShoppingCart,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { getDb } from "@/lib/firebase";
import { CustomDatePicker } from "@/components/CustomDatePicker";
import { CustomSelect } from "@/components/CustomSelect";
import { ConfirmDeleteModal } from "@/components/ConfirmDeleteModal";
import { getTodayDateKey } from "@/lib/sequence";

const PAGE_SIZE = 24;

type ExpenseDateFilter = "TODAY" | "YESTERDAY" | "THIS_MONTH" | "THIS_YEAR";

interface ExpenseRecord {
  id: string;
  name: string;
  dateIso: string;
  dateKey: string;
  amount: number;
}

function toIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatDateDisplay(iso: string, dateKey: string): string {
  if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  }
  if (dateKey && dateKey.length === 8) {
    return `${dateKey.slice(0, 2)}/${dateKey.slice(2, 4)}/${dateKey.slice(4, 8)}`;
  }
  return "—";
}

export function ExpensesWorkspace() {
  const dateContext = useMemo(() => {
    const now = new Date();
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);

    const todayKey = getTodayDateKey(now);
    const yesterdayKey = getTodayDateKey(yest);
    const monthKey = todayKey.slice(2, 8); // MMYYYY
    const yearKey = todayKey.slice(4, 8); // YYYY

    return {
      todayIso: toIsoDate(now),
      todayKey,
      yesterdayKey,
      monthKey,
      yearKey,
    };
  }, []);

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [dateIso, setDateIso] = useState(dateContext.todayIso);
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setDateIso(dateContext.todayIso);
    setAmount("");
  };

  const handleEdit = (row: ExpenseRecord) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setEditingId(row.id);
    setName(row.name);
    setDateIso(row.dateIso || dateContext.todayIso);
    setAmount(String(row.amount));
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // List & filter state
  const [dateFilter, setDateFilter] = useState<ExpenseDateFilter>("TODAY");
  const [rows, setRows] = useState<ExpenseRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageCursors, setPageCursors] = useState<(QueryDocumentSnapshot<DocumentData> | null)[]>([
    null,
  ]);
  const [lastVisibleDoc, setLastVisibleDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ExpenseRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const buildFilterConstraints = useCallback((): QueryConstraint[] => {
    switch (dateFilter) {
      case "TODAY":
        return [where("dateKey", "==", dateContext.todayKey)];
      case "YESTERDAY":
        return [where("dateKey", "==", dateContext.yesterdayKey)];
      case "THIS_MONTH":
        return [where("monthKey", "==", dateContext.monthKey)];
      case "THIS_YEAR":
        return [where("yearKey", "==", dateContext.yearKey)];
    }
  }, [dateContext, dateFilter]);

  const fetchCount = useCallback(async () => {
    const db = getDb();
    if (!db) return 0;
    const constraints = buildFilterConstraints();
    const snap = await getCountFromServer(
      query(collection(db, "expenses"), ...constraints)
    );
    const c = snap.data().count;
    setTotalCount(c);
    return c;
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
        const colRef = collection(db, "expenses");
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
          const fallbackQ = cursor
            ? query(colRef, ...constraints, startAfter(cursor), limit(PAGE_SIZE))
            : query(colRef, ...constraints, limit(PAGE_SIZE));
          snapshot = await getDocs(fallbackQ);
        }

        await fetchCount();

        const items: ExpenseRecord[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name ?? ""),
              dateIso: String(data.dateIso ?? ""),
              dateKey: String(data.dateKey ?? ""),
              amount: Number(data.amount ?? 0),
            };
          })
          .sort((a, b) => b.dateIso.localeCompare(a.dateIso));

        setRows(items);
        setPageIndex(targetPageIndex);
        setLastVisibleDoc(
          snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null
        );
      } catch (err) {
        console.error("Error fetching expenses:", err);
        setErrorMsg(err instanceof Error ? err.message : "Failed to load expenses.");
      } finally {
        setLoading(false);
      }
    },
    [buildFilterConstraints, fetchCount]
  );

  useEffect(() => {
    const init = async () => {
      await fetchPage(0, null);
    };
    void init();
  }, [fetchPage]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const db = getDb();
    if (!db) {
      setErrorMsg("Firebase is not configured.");
      return;
    }

    const amt = Number(amount) || 0;
    if (!name.trim()) {
      setErrorMsg("Expense Name is required.");
      return;
    }
    if (!dateIso || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
      setErrorMsg("Valid Date is required.");
      return;
    }
    if (amt <= 0) {
      setErrorMsg("Amount must be greater than 0.");
      return;
    }

    const [yyyy, mm, dd] = dateIso.split("-");
    const dateKey = `${dd}${mm}${yyyy}`;
    const monthKey = `${mm}${yyyy}`;
    const yearKey = yyyy;

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        dateIso,
        dateKey,
        monthKey,
        yearKey,
        amount: Math.round(amt * 100) / 100,
      };

      if (editingId) {
        await updateDoc(doc(db, "expenses", editingId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        setSuccessMsg(`Updated expense "${name.trim()}" (₹${amt}).`);
        resetForm();
      } else {
        await addDoc(collection(db, "expenses"), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        setSuccessMsg(`Saved expense "${name.trim()}" (₹${amt}).`);
        resetForm();
      }

      setLoading(true);
      setPageCursors([null]);
      await fetchPage(0, null);
    } catch (err) {
      console.error("Error saving expense:", err);
      setErrorMsg(err instanceof Error ? err.message : "Failed to save expense.");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const db = getDb();
    if (!db) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, "expenses", deleteTarget.id));
      if (editingId === deleteTarget.id) {
        resetForm();
      }
      setDeleteTarget(null);
      setLoading(true);
      await fetchPage(pageIndex, pageCursors[pageIndex] ?? null);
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

  const pageTotalAmount = useMemo(
    () => rows.reduce((sum, r) => sum + r.amount, 0),
    [rows]
  );

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const hasNextPage = pageIndex + 1 < totalPages && rows.length === PAGE_SIZE;
  const hasPrevPage = pageIndex > 0;

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#F4F6F9]">
      {/* Burnt-Orange Sub-header */}
      <div className="bg-[#B8450E] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-[#9A380B]">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2 text-[11px] text-orange-100/90">
            <span>Expenses</span>
            <span>/</span>
            <span className="font-semibold text-white">Daily Expenses</span>
            <span className="bg-[#8C3308] text-orange-50 text-[10px] font-semibold px-2 py-0.5 rounded border border-white/15">
              {totalCount} Entries
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[17px] font-bold tracking-tight text-white">
              Expenses Manager
            </h1>
            <span className="bg-white text-[#B8450E] text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-xs">
              ₹{pageTotalAmount.toLocaleString("en-IN")}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setPageCursors([null]);
              void fetchPage(0, null);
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

      {/* Split Layout: Left/Center Add Expense Form | Right Expense List */}
      <div className="flex-1 p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left/Center Add Expense Card */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs"
        >
          <div className="bg-[#7BC0E8] px-4 py-2 border-b border-[#63AEDB] flex items-center justify-between">
            <span className="text-[12px] font-bold uppercase tracking-wide text-slate-900 flex items-center gap-1.5">
              <Wallet className="w-4 h-4" />
              <span>{editingId ? "Edit Expense" : "Add Expense"}</span>
            </span>
            <span className="text-[11px] font-medium text-slate-800">
              Collection: <code className="font-mono font-semibold">expenses</code>
            </span>
          </div>

          <div className="p-4 flex flex-col gap-3.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Expense Name <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Tea & Snacks, Electricity Bill, Courier..."
                className="w-full h-9 px-2.5 text-[13px] bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Date <span className="text-red-600">*</span>
              </label>
              <CustomDatePicker
                value={dateIso}
                onChange={(iso) => setDateIso(iso || dateContext.todayIso)}
                buttonClassName="h-9 px-2.5 bg-white border-slate-300 text-[13px] text-slate-900"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                Amount (₹) <span className="text-red-600">*</span>
              </label>
              <input
                type="number"
                min={0.01}
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Enter amount..."
                className="w-full h-9 px-2.5 text-[13px] font-semibold bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
              />
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-700 text-[12px] flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-2.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[12px] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}
          </div>

          <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setSuccessMsg(null);
                  resetForm();
                }}
                className="h-9 px-3 rounded-md bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Cancel</span>
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : editingId ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>
                {saving
                  ? editingId
                    ? "Updating..."
                    : "Saving..."
                  : editingId
                    ? "Update Expense"
                    : "Save Expense"}
              </span>
            </button>
          </div>
        </form>

        {/* Right Side: Expenses List with Date Filters */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs flex flex-col min-h-[420px]">
          <div className="px-3.5 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] font-bold text-slate-900">
                Expenses List
              </span>
              <CustomSelect
                value={dateFilter}
                onChange={(val) => {
                  setLoading(true);
                  setPageCursors([null]);
                  setDateFilter(val as ExpenseDateFilter);
                }}
                className="w-40"
                buttonClassName="h-8 px-2.5 bg-white border-slate-300 text-[12px] font-semibold text-slate-800"
                options={[
                  { value: "TODAY", label: "Today" },
                  { value: "YESTERDAY", label: "Yesterday" },
                  { value: "THIS_MONTH", label: "This Month" },
                  { value: "THIS_YEAR", label: "This Year" },
                ]}
              />
            </div>

            <div className="flex items-center gap-3 text-[12px] text-slate-600">
              <span>
                Count: <strong className="text-slate-900">{totalCount}</strong>
              </span>
              <span className="text-slate-300">|</span>
              <span>
                Total:{" "}
                <strong className="text-[#B8450E]">
                  ₹{pageTotalAmount.toLocaleString("en-IN")}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-auto flex flex-col">
            <table className="w-full min-w-[520px] text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#7BC0E8] border-b border-[#63AEDB] text-slate-900 text-[11px] font-bold uppercase">
                  <th className="py-2 px-3 w-12 text-center">#</th>
                  <th className="py-2 px-3">EXPENSE_NAME</th>
                  <th className="py-2 px-3">DATE</th>
                  <th className="py-2 px-3 text-right">AMOUNT</th>
                  <th className="py-2 px-3 text-right w-24">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[12.5px] bg-white">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-500">
                      <div className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                        <span>Loading expenses...</span>
                      </div>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-500">
                      No expenses recorded for this period.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2 px-3 text-center text-slate-600 font-medium">
                        {pageIndex * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-900">
                        {row.name}
                      </td>
                      <td className="py-2 px-3 font-mono text-[12px] text-slate-600">
                        {formatDateDisplay(row.dateIso, row.dateKey)}
                      </td>
                      <td className="py-2 px-3 text-right bg-[#FEE2E2]/60 font-bold text-[#B91C1C]">
                        ₹{row.amount.toLocaleString("en-IN")}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEdit(row)}
                            title="Edit Expense"
                            className="p-1.5 rounded-md bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0284C7] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(row)}
                            title="Delete Expense"
                            className="p-1.5 rounded-md bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <div className="flex-1 bg-[#8D949E] border-t border-slate-300 min-h-[80px]" />
          </div>

          <div className="px-4 py-2.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-[12px] text-slate-600">
            <div>
              Page <strong>{pageIndex + 1}</strong> of <strong>{totalPages}</strong> |{" "}
              {PAGE_SIZE} rows / page |{" "}
              <strong className="text-[#15803D]">{totalCount} total expenses</strong>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrevPage}
                disabled={!hasPrevPage || loading}
                className="h-7 px-2.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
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
                className="h-7 px-2.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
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
        title="Delete Expense"
        itemLabel={
          deleteTarget
            ? `${deleteTarget.name} (₹${deleteTarget.amount.toLocaleString("en-IN")})`
            : "Expense"
        }
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
