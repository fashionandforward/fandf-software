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
  type DocumentData,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import { getDb } from "@/lib/firebase";

const PAGE_SIZE = 24;

export interface MasterField {
  key: string;
  label: string;
  subLabel?: string;
  placeholder?: string;
  required?: boolean;
  type?: "text" | "number" | "email" | "tel";
  colSpan?: 1 | 2;
}

export interface MasterCrudPageProps {
  menuLabel: string;
  title: string;
  singularTitle: string;
  unitLabel: string;
  collectionName: string;
  fields: MasterField[];
}

export interface MasterRecord {
  id: string;
  [key: string]: unknown;
}

export function MasterCrudPage({
  menuLabel,
  title,
  singularTitle,
  unitLabel,
  collectionName,
  fields,
}: MasterCrudPageProps) {
  const initialFormState = useMemo(() => {
    const state: Record<string, string> = {};
    for (const f of fields) {
      state[f.key] = "";
    }
    return state;
  }, [fields]);

  const [formValues, setFormValues] = useState<Record<string, string>>(initialFormState);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [rows, setRows] = useState<MasterRecord[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState("");

  // Cursor-based pagination state (24 rows per page, never fetching all docs)
  const [pageIndex, setPageIndex] = useState<number>(0); // 0-indexed
  const [pageCursors, setPageCursors] = useState<(QueryDocumentSnapshot<DocumentData> | null)[]>([
    null,
  ]);
  const [lastVisibleDoc, setLastVisibleDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);

  const fetchCount = useCallback(async () => {
    const db = getDb();
    if (!db) return 0;
    const snap = await getCountFromServer(collection(db, collectionName));
    const count = snap.data().count;
    setTotalCount(count);
    return count;
  }, [collectionName]);

  const fetchPage = useCallback(
    async (
      targetPageIndex: number,
      cursor: QueryDocumentSnapshot<DocumentData> | null
    ) => {
      const db = getDb();
      if (!db) {
        setErrorMsg("Firebase is not configured. Check .env.local.");
        setLoading(false);
        return;
      }

      try {
        const colRef = collection(db, collectionName);
        const q = cursor
          ? query(
              colRef,
              orderBy("createdAt", "desc"),
              startAfter(cursor),
              limit(PAGE_SIZE)
            )
          : query(colRef, orderBy("createdAt", "desc"), limit(PAGE_SIZE));

        const [snapshot] = await Promise.all([getDocs(q), fetchCount()]);

        const items: MasterRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        }));

        setErrorMsg(null);
        setRows(items);
        setPageIndex(targetPageIndex);
        setLastVisibleDoc(
          snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null
        );
      } catch (err) {
        console.error(`Error fetching ${collectionName}:`, err);
        setErrorMsg(
          err instanceof Error ? err.message : `Failed to load ${title.toLowerCase()}.`
        );
      } finally {
        setLoading(false);
      }
    },
    [collectionName, fetchCount, title]
  );

  useEffect(() => {
    let active = true;
    const db = getDb();
    if (!db) {
      return;
    }

    const loadInitial = async () => {
      await fetchPage(0, null);
      if (!active) return;
    };
    void loadInitial();

    return () => {
      active = false;
    };
  }, [fetchPage]);

  const handleRefresh = () => {
    setLoading(true);
    setPageCursors([null]);
    void fetchPage(0, null);
  };

  const handleNextPage = () => {
    if (!lastVisibleDoc) return;
    setLoading(true);
    const nextIndex = pageIndex + 1;
    const updatedCursors = [...pageCursors];
    updatedCursors[nextIndex] = lastVisibleDoc;
    setPageCursors(updatedCursors);
    void fetchPage(nextIndex, lastVisibleDoc);
  };

  const handlePrevPage = () => {
    if (pageIndex === 0) return;
    setLoading(true);
    const prevIndex = pageIndex - 1;
    const prevCursor = pageCursors[prevIndex] ?? null;
    void fetchPage(prevIndex, prevCursor);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const db = getDb();
    if (!db) {
      setErrorMsg("Firebase is not configured. Check .env.local.");
      return;
    }

    for (const f of fields) {
      if (f.required && !formValues[f.key]?.trim()) {
        setErrorMsg(`${f.label} is required.`);
        return;
      }
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {};
      for (const f of fields) {
        const raw = (formValues[f.key] ?? "").trim();
        payload[f.key] = f.type === "number" && raw !== "" ? Number(raw) : raw;
      }

      if (editingId) {
        await updateDoc(doc(db, collectionName, editingId), {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        setSuccessMsg(`${singularTitle} updated successfully.`);
        setEditingId(null);
        setFormValues(initialFormState);
        await fetchPage(pageIndex, pageCursors[pageIndex] ?? null);
      } else {
        await addDoc(collection(db, collectionName), {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setSuccessMsg(`${singularTitle} saved successfully.`);
        setFormValues(initialFormState);
        setPageCursors([null]);
        await fetchPage(0, null);
      }
    } catch (err) {
      console.error(`Error saving ${singularTitle}:`, err);
      setErrorMsg(
        err instanceof Error ? err.message : `Failed to save ${singularTitle.toLowerCase()}.`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (record: MasterRecord) => {
    const nextValues: Record<string, string> = {};
    for (const f of fields) {
      const val = record[f.key];
      nextValues[f.key] = val !== undefined && val !== null ? String(val) : "";
    }
    setFormValues(nextValues);
    setEditingId(record.id);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setFormValues(initialFormState);
    setErrorMsg(null);
  };

  const handleDelete = async (id: string) => {
    const db = getDb();
    if (!db) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteDoc(doc(db, collectionName, id));
      setSuccessMsg(`${singularTitle} deleted.`);
      if (editingId === id) {
        handleCancelEdit();
      }
      // If deleting the last row on a later page, go back one page
      if (rows.length === 1 && pageIndex > 0) {
        const prevIndex = pageIndex - 1;
        await fetchPage(prevIndex, pageCursors[prevIndex] ?? null);
      } else {
        await fetchPage(pageIndex, pageCursors[pageIndex] ?? null);
      }
    } catch (err) {
      console.error(`Error deleting ${singularTitle}:`, err);
      setErrorMsg(
        err instanceof Error ? err.message : `Failed to delete ${singularTitle.toLowerCase()}.`
      );
    }
  };

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      fields.some((f) => {
        const val = row[f.key];
        return val !== undefined && val !== null && String(val).toLowerCase().includes(q);
      })
    );
  }, [rows, searchTerm, fields]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const hasNextPage = pageIndex + 1 < totalPages && rows.length === PAGE_SIZE;
  const hasPrevPage = pageIndex > 0;

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Burnt-Orange Sub-header Bar */}
      <div className="bg-[#B8450E] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-[#9A380B]">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2 text-[11px] text-orange-100/90">
            <span>{menuLabel}</span>
            <span>/</span>
            <span className="font-semibold text-white">{title}</span>
            <span className="bg-[#8C3308] text-orange-50 text-[10px] font-semibold px-2 py-0.5 rounded border border-white/15">
              {totalCount} Total
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[17px] font-bold tracking-tight text-white">
              {title} Directory
            </h1>
            <span className="bg-white text-[#B8450E] text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-xs">
              {totalCount} {unitLabel}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-semibold px-3 py-1.5 rounded-md flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-600 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <Link
            href="/sales/pos"
            className="bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-semibold px-3.5 py-1.5 rounded-md flex items-center gap-1.5 shadow-xs border border-green-900/20 transition-colors"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>Open POS Terminal</span>
          </Link>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 p-4 flex flex-col gap-3">
        {/* Add / Edit Form Card */}
        <form
          onSubmit={handleSave}
          className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs"
        >
          <div className="bg-[#7BC0E8] px-4 py-1.5 flex items-center justify-between border-b border-[#63AEDB]">
            <span className="text-[12px] font-bold uppercase tracking-wide text-slate-900">
              {editingId ? `Edit ${singularTitle}` : `Add New ${singularTitle}`}
            </span>
            <span className="text-[11px] font-medium text-slate-700">
              Collection: <code className="font-mono font-semibold">{collectionName}</code>
            </span>
          </div>

          <div className="p-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {fields.map((field) => (
                <div
                  key={field.key}
                  className={field.colSpan === 2 ? "sm:col-span-2" : ""}
                >
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {field.label}
                    {field.required && <span className="text-red-600 ml-0.5">*</span>}
                  </label>
                  <input
                    type={field.type ?? "text"}
                    value={formValues[field.key] ?? ""}
                    onChange={(e) =>
                      setFormValues((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                    placeholder={field.placeholder ?? `Enter ${field.label.toLowerCase()}...`}
                    required={field.required}
                    className="w-full h-9 px-2.5 text-[13px] bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7] focus:ring-1 focus:ring-[#0284C7]"
                  />
                </div>
              ))}
            </div>

            <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[12px]">
                {errorMsg && (
                  <span className="inline-flex items-center gap-1 text-red-600 font-medium">
                    <AlertCircle className="w-3.5 h-3.5" />
                    {errorMsg}
                  </span>
                )}
                {successMsg && (
                  <span className="text-emerald-700 font-medium">{successMsg}</span>
                )}
              </div>

              <div className="flex items-center gap-2 ml-auto">
                {editingId && (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="h-8 px-3 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="h-8 px-4 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {saving
                      ? "Saving..."
                      : editingId
                      ? `Update ${singularTitle}`
                      : `Save ${singularTitle}`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </form>

        {/* Directory Table Card */}
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs flex flex-col flex-1">
          {/* Search & Summary Bar (matching Image 1) */}
          <div className="px-3.5 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
            <div className="relative w-full sm:w-80">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={`Filter current page ${unitLabel}...`}
                className="w-full h-8 pl-8 pr-3 text-[12px] bg-slate-50 border border-slate-200 rounded-md text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#0284C7]"
              />
            </div>

            <div className="flex items-center gap-4 text-[12px] text-slate-600">
              <span>
                Showing:{" "}
                <strong className="text-slate-900">{filteredRows.length}</strong> /{" "}
                {PAGE_SIZE} per page
              </span>
              <span className="text-slate-300">|</span>
              <span>
                Total {unitLabel}:{" "}
                <strong className="text-[#15803D]">{totalCount}</strong>
              </span>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#7BC0E8] border-b border-[#63AEDB] text-slate-900">
                  <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider w-12 text-center">
                    #
                  </th>
                  {fields.map((field) => (
                    <th
                      key={field.key}
                      className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap"
                    >
                      <span>{field.label.replace(/\s+/g, "_")}</span>
                      {field.subLabel && (
                        <span className="ml-1 font-normal lowercase text-slate-700">
                          {field.subLabel}
                        </span>
                      )}
                    </th>
                  ))}
                  <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider text-right w-28">
                    ACTIONS
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {loading ? (
                  <tr>
                    <td
                      colSpan={fields.length + 2}
                      className="py-12 text-center text-slate-500"
                    >
                      <div className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                        <span>Loading {unitLabel} (limit {PAGE_SIZE})...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={fields.length + 2}
                      className="py-12 text-center text-slate-500"
                    >
                      No {unitLabel} found. Add your first {singularTitle.toLowerCase()} above.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row, idx) => (
                    <tr
                      key={row.id}
                      className="hover:bg-[#F8FAFC] transition-colors"
                    >
                      <td className="py-2.5 px-3 text-center text-[12px] text-slate-500 font-medium">
                        {pageIndex * PAGE_SIZE + idx + 1}
                      </td>
                      {fields.map((field, fIdx) => {
                        const raw = row[field.key];
                        const display =
                          raw !== undefined && raw !== null && String(raw).trim() !== ""
                            ? String(raw)
                            : "—";
                        return (
                          <td
                            key={field.key}
                            className={`py-2.5 px-3 ${
                              fIdx === 0
                                ? "font-semibold text-slate-900"
                                : "text-slate-600"
                            }`}
                          >
                            {display}
                          </td>
                        );
                      })}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleEdit(row)}
                            title={`Edit ${singularTitle}`}
                            className="p-1.5 rounded hover:bg-sky-50 text-slate-500 hover:text-[#0284C7] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(row.id)}
                            title={`Delete ${singularTitle}`}
                            className="p-1.5 rounded hover:bg-red-50 text-slate-500 hover:text-red-600 transition-colors cursor-pointer"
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
          </div>

          {/* Bottom Pagination Bar (matching Image 1) */}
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
                {totalCount} total {unitLabel}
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
    </div>
  );
}
