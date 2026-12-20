"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Eye,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { getDb } from "@/lib/firebase";
import { CustomSelect, type CustomSelectOption } from "@/components/CustomSelect";
import { ConfirmDeleteModal } from "@/components/ConfirmDeleteModal";
import {
  downloadSampleCsvFile,
  downloadSampleExcelFile,
  parseSpreadsheetFile,
} from "@/lib/spreadsheet";
import {
  getSampleDataForMaster,
  type MasterCollectionKey,
} from "@/lib/master-sample-data";

const PAGE_SIZE = 24;

export interface MasterField {
  key: string;
  label: string;
  subLabel?: string;
  placeholder?: string;
  required?: boolean;
  type?: "text" | "number" | "email" | "tel" | "select";
  lookupCollection?: MasterCollectionKey;
  colSpan?: 1 | 2;
}

export interface MasterCrudPageProps {
  menuLabel: string;
  title: string;
  singularTitle: string;
  unitLabel: string;
  collectionName: MasterCollectionKey;
  fields: MasterField[];
  detailHrefBase?: string;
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
  detailHrefBase,
}: MasterCrudPageProps) {
  const router = useRouter();
  const initialFormState = useMemo(() => {
    const state: Record<string, string> = {};
    for (const f of fields) {
      state[f.key] = "";
    }
    return state;
  }, [fields]);

  const [formValues, setFormValues] = useState<Record<string, string>>(initialFormState);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MasterRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [rows, setRows] = useState<MasterRecord[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [categoryStats, setCategoryStats] = useState<
    Record<string, { stock: number; purchaseValue: number }>
  >({});

  const categoryTotals = useMemo(() => {
    let totalStock = 0;
    let totalPurchaseValue = 0;
    for (const stat of Object.values(categoryStats)) {
      totalStock += stat.stock;
      totalPurchaseValue += stat.purchaseValue;
    }
    return { totalStock, totalPurchaseValue };
  }, [categoryStats]);
  const [lookupOptions, setLookupOptions] = useState<Record<string, CustomSelectOption[]>>({});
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

        if (collectionName === "categories") {
          const [productsSnap, barcodesSnap] = await Promise.all([
            getDocs(collection(db, "products")),
            getDocs(query(collection(db, "barcodes"), where("status", "==", "available"))),
          ]);

          const barcodeValueByProduct = new Map<
            string,
            { count: number; totalCost: number }
          >();
          for (const bcDoc of barcodesSnap.docs) {
            const bcData = bcDoc.data();
            const prodId = String(bcData.productId ?? "");
            if (!prodId) continue;
            const cost = Number(bcData.costPerPiece ?? 0);
            const prev = barcodeValueByProduct.get(prodId) ?? {
              count: 0,
              totalCost: 0,
            };
            prev.count += 1;
            prev.totalCost += Number.isFinite(cost) ? cost : 0;
            barcodeValueByProduct.set(prodId, prev);
          }

          const nextStats: Record<string, { stock: number; purchaseValue: number }> = {};
          for (const prodDoc of productsSnap.docs) {
            const pData = prodDoc.data();
            const catKey = String(pData.category ?? "").trim().toLowerCase();
            if (!catKey) continue;
            const stockQty = Math.max(0, Number(pData.stock ?? 0));
            const lastRate = Math.max(0, Number(pData.lastPurchaseRate ?? 0));
            const bcInfo = barcodeValueByProduct.get(prodDoc.id);

            let prodValue = 0;
            if (bcInfo && bcInfo.count > 0) {
              prodValue = bcInfo.totalCost;
              if (stockQty > bcInfo.count) {
                prodValue += (stockQty - bcInfo.count) * lastRate;
              }
            } else {
              prodValue = stockQty * lastRate;
            }

            const prevCat = nextStats[catKey] ?? { stock: 0, purchaseValue: 0 };
            prevCat.stock += stockQty;
            prevCat.purchaseValue += prodValue;
            nextStats[catKey] = prevCat;
          }
          setCategoryStats(nextStats);
        }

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
      const selectFields = fields.filter((f) => f.type === "select" && f.lookupCollection);
      if (selectFields.length > 0) {
        const nextMap: Record<string, CustomSelectOption[]> = {};
        await Promise.all(
          selectFields.map(async (f) => {
            if (!f.lookupCollection) return;
            try {
              const snap = await getDocs(
                query(collection(db, f.lookupCollection), orderBy("name", "asc"), limit(500))
              );
              nextMap[f.key] = snap.docs
                .map((d) => {
                  const name = String(d.data().name ?? "").trim();
                  return { value: name, label: name };
                })
                .filter((o) => o.value !== "");
            } catch (err) {
              console.error(`Failed to load lookup ${f.lookupCollection}:`, err);
            }
          })
        );
        if (active) setLookupOptions(nextMap);
      }

      await fetchPage(0, null);
      if (!active) return;
    };
    void loadInitial();

    return () => {
      active = false;
    };
  }, [fetchPage, fields]);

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
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setFormValues(initialFormState);
    setErrorMsg(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const db = getDb();
    if (!db) return;
    const id = deleteTarget.id;
    setDeleting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteDoc(doc(db, collectionName, id));
      setDeleteTarget(null);
      setSuccessMsg(`${singularTitle} deleted.`);
      if (editingId === id) {
        handleCancelEdit();
      }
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
    } finally {
      setDeleting(false);
    }
  };

  const batchInsertRecords = async (records: Record<string, unknown>[]) => {
    const db = getDb();
    if (!db) {
      setErrorMsg("Firebase is not configured. Check .env.local.");
      return 0;
    }

    const colRef = collection(db, collectionName);
    const CHUNK_SIZE = 450;
    let inserted = 0;

    for (let i = 0; i < records.length; i += CHUNK_SIZE) {
      const chunk = records.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const newDocRef = doc(colRef);
        batch.set(newDocRef, {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      inserted += chunk.length;
    }
    return inserted;
  };

  const handleDownloadSampleCsv = () => {
    const headers = fields.map((f) => f.key);
    const sampleRows = getSampleDataForMaster(collectionName).slice(0, 10);
    downloadSampleCsvFile(`${collectionName}-sample.csv`, headers, sampleRows);
  };

  const handleDownloadSampleExcel = () => {
    const headers = fields.map((f) => f.key);
    const sampleRows = getSampleDataForMaster(collectionName).slice(0, 10);
    downloadSampleExcelFile(
      `${collectionName}-sample.xlsx`,
      title,
      headers,
      sampleRows
    );
  };

  const handleSpreadsheetFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setErrorMsg(null);
    setSuccessMsg(null);
    setBulkBusy(true);

    try {
      const { headers, rows: parsedRows } = await parseSpreadsheetFile(file);

      if (headers.length === 0 || parsedRows.length === 0) {
        setErrorMsg("The uploaded file is empty or missing rows.");
        return;
      }

      // Map spreadsheet headers to field keys (supports matching by key or label, case-insensitive)
      const headerToFieldKey = new Map<string, MasterField>();
      for (const h of headers) {
        const norm = h.trim().toLowerCase();
        const match = fields.find(
          (f) => f.key.toLowerCase() === norm || f.label.toLowerCase() === norm
        );
        if (match) {
          headerToFieldKey.set(h, match);
        }
      }

      const validPayloads: Record<string, unknown>[] = [];
      let skipped = 0;

      for (const row of parsedRows) {
        const payload: Record<string, unknown> = {};
        for (const f of fields) {
          payload[f.key] = "";
        }
        for (const [colHeader, field] of headerToFieldKey.entries()) {
          const raw = (row[colHeader] ?? "").trim();
          payload[field.key] =
            field.type === "number" && raw !== "" ? Number(raw) : raw;
        }

        const missingRequired = fields.some(
          (f) => f.required && String(payload[f.key] ?? "").trim() === ""
        );
        if (missingRequired) {
          skipped++;
        } else {
          validPayloads.push(payload);
        }
      }

      if (validPayloads.length === 0) {
        setErrorMsg("No valid rows found in file. Check required columns and values.");
        return;
      }

      const countInserted = await batchInsertRecords(validPayloads);
      setSuccessMsg(
        `Imported ${countInserted} ${unitLabel} from ${file.name}${
          skipped > 0 ? ` (${skipped} skipped due to missing required fields)` : ""
        }.`
      );
      setLoading(true);
      setPageCursors([null]);
      await fetchPage(0, null);
    } catch (err) {
      console.error("Bulk import error:", err);
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to import Excel / CSV file."
      );
    } finally {
      setBulkBusy(false);
    }
  };

  const handleUpload50Samples = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setBulkBusy(true);

    try {
      const sampleRecords = getSampleDataForMaster(collectionName);
      const countInserted = await batchInsertRecords(sampleRecords);
      setSuccessMsg(`Uploaded ${countInserted} menswear sample ${unitLabel}.`);
      setLoading(true);
      setPageCursors([null]);
      await fetchPage(0, null);
    } catch (err) {
      console.error("Sample upload error:", err);
      setErrorMsg(
        err instanceof Error ? err.message : `Failed to upload sample ${unitLabel}.`
      );
    } finally {
      setBulkBusy(false);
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
                  {field.type === "select" ? (
                    <CustomSelect
                      value={formValues[field.key] ?? ""}
                      onChange={(val) =>
                        setFormValues((prev) => ({
                          ...prev,
                          [field.key]: val,
                        }))
                      }
                      searchable
                      placeholder={field.placeholder ?? `Select ${field.label.toLowerCase()}...`}
                      options={lookupOptions[field.key] ?? []}
                      buttonClassName="h-9 px-2.5 bg-white border-slate-300 text-[13px] text-slate-900 focus:border-[#0284C7]"
                    />
                  ) : (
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
                  )}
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
          {/* Search, Bulk Upload & Summary Bar */}
          <div className="px-3.5 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={`Filter current page ${unitLabel}...`}
                  className="w-full h-8 pl-8 pr-3 text-[12px] bg-slate-50 border border-slate-200 rounded-md text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#0284C7]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleDownloadSampleExcel}
                  disabled={bulkBusy}
                  className="h-8 px-2.5 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#15803D] text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Sample Excel</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  disabled={bulkBusy}
                  className="h-8 px-2.5 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-slate-600" />
                  <span>Sample CSV</span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                  onChange={handleSpreadsheetFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={bulkBusy}
                  className="h-8 px-2.5 rounded-md bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0369A1] text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {bulkBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>Upload Excel / CSV</span>
                </button>

                <button
                  type="button"
                  onClick={handleUpload50Samples}
                  disabled={bulkBusy}
                  className="h-8 px-2.5 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[#B45309] text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {bulkBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Database className="w-3.5 h-3.5" />
                  )}
                  <span>Upload 50 Sample Data</span>
                </button>
              </div>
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
          <div className="flex-1 min-h-0 overflow-auto flex flex-col">
            <table className="w-full min-w-[640px] text-left border-collapse">
              <thead className="sticky top-0 z-10">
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
                  {collectionName === "products" && (
                    <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider text-center w-24">
                      STOCK <span className="font-normal lowercase text-slate-700">pcs</span>
                    </th>
                  )}
                  {collectionName === "categories" && (
                    <>
                      <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider text-center w-28">
                        STOCK <span className="font-normal lowercase text-slate-700">pcs</span>
                      </th>
                      <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider text-right w-40">
                        PURCHASE_VALUE{" "}
                        <span className="font-normal lowercase text-slate-700">inr</span>
                      </th>
                    </>
                  )}
                  <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider text-right w-28">
                    ACTIONS
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[12.5px] bg-white">
                {loading ? (
                  <tr>
                    <td
                      colSpan={
                        fields.length +
                        (collectionName === "products"
                          ? 3
                          : collectionName === "categories"
                            ? 4
                            : 2)
                      }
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
                      colSpan={
                        fields.length +
                        (collectionName === "products"
                          ? 3
                          : collectionName === "categories"
                            ? 4
                            : 2)
                      }
                      className="py-12 text-center text-slate-500"
                    >
                      No {unitLabel} found. Add your first {singularTitle.toLowerCase()} above.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row, idx) => (
                    <tr
                      key={row.id}
                      onClick={() => {
                        if (detailHrefBase) {
                          router.push(`${detailHrefBase}/${row.id}`);
                        }
                      }}
                      className={`hover:bg-slate-50/70 transition-colors ${
                        detailHrefBase ? "cursor-pointer" : ""
                      }`}
                    >
                      <td className="py-2 px-3 text-center text-[12px] text-slate-600 font-medium">
                        {pageIndex * PAGE_SIZE + idx + 1}
                      </td>
                      {fields.map((field, fIdx) => {
                        const raw = row[field.key];
                        const display =
                          raw !== undefined && raw !== null && String(raw).trim() !== ""
                            ? String(raw)
                            : "—";

                        if (collectionName === "products" && field.key === "name") {
                          const cat = row.category ? String(row.category) : "";
                          return (
                            <td key={field.key} className="py-2 px-3">
                              <div className="font-semibold text-slate-900 leading-tight">
                                {display}
                              </div>
                              {cat && (
                                <div className="text-[11px] text-slate-500 leading-tight mt-0.5">
                                  {cat}
                                </div>
                              )}
                            </td>
                          );
                        }

                        if (collectionName === "products" && (field.key === "shortCode" || field.key === "hsnCode")) {
                          return (
                            <td
                              key={field.key}
                              className="py-2 px-3 font-mono text-[12px] font-medium text-slate-700 whitespace-nowrap"
                            >
                              {display}
                            </td>
                          );
                        }

                        if (collectionName === "products" && field.key === "category") {
                          return (
                            <td key={field.key} className="py-2 px-3 whitespace-nowrap">
                              <span className="inline-flex px-2 py-0.5 rounded bg-[#F0F9FF] border border-[#BAE6FD] text-[#0369A1] text-[11px] font-semibold">
                                {display}
                              </span>
                            </td>
                          );
                        }

                        return (
                          <td
                            key={field.key}
                            className={`py-2 px-3 ${
                              fIdx === 0
                                ? detailHrefBase
                                  ? "font-semibold text-[#0369A1] hover:underline"
                                  : "font-semibold text-slate-900"
                                : "text-slate-600"
                            }`}
                          >
                            {display}
                          </td>
                        );
                      })}
                      {collectionName === "products" && (
                        <td
                          className={`py-2 px-3 text-center font-bold ${
                            Number(row.stock ?? 0) > 0
                              ? "bg-[#DCFCE7]/80 text-[#15803D]"
                              : "bg-[#FEE2E2]/80 text-[#B91C1C]"
                          }`}
                        >
                          {Number(row.stock ?? 0)}
                        </td>
                      )}
                      {collectionName === "categories" && (() => {
                        const catKey = String(row.name ?? "").trim().toLowerCase();
                        const stat = categoryStats[catKey] ?? {
                          stock: 0,
                          purchaseValue: 0,
                        };
                        return (
                          <>
                            <td
                              className={`py-2 px-3 text-center font-bold ${
                                stat.stock > 0
                                  ? "bg-[#DCFCE7]/80 text-[#15803D]"
                                  : "bg-[#FEE2E2]/80 text-[#B91C1C]"
                              }`}
                            >
                              {stat.stock.toLocaleString("en-IN")}
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-slate-900 bg-[#F0F9FF]/60">
                              ₹{Math.round(stat.purchaseValue).toLocaleString("en-IN")}
                            </td>
                          </>
                        );
                      })()}
                      <td
                        className="py-2 px-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {detailHrefBase && (
                            <Link
                              href={`${detailHrefBase}/${row.id}`}
                              title={`View ${singularTitle}`}
                              className="p-1.5 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#15803D] transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </Link>
                          )}
                          <button
                            type="button"
                            onClick={() => handleEdit(row)}
                            title={`Edit ${singularTitle}`}
                            className="p-1.5 rounded-md bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0284C7] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(row)}
                            title={`Delete ${singularTitle}`}
                            className="p-1.5 rounded-md bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 transition-colors cursor-pointer"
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
            {collectionName === "products" ? (
              <div className="flex-1 bg-[#8D949E] border-t border-slate-300 min-h-[80px]" />
            ) : (
              <div className="flex-1 bg-[#8D949E] border-t border-slate-300 min-h-[80px]" />
            )}
          </div>

          {/* Category Totals Summary Strip */}
          {collectionName === "categories" && (
            <div className="px-4 py-2 border-t border-slate-200 bg-sky-50/70 flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
              <div className="font-semibold text-slate-700">
                All Categories Summary ({totalCount} categories)
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-600 font-medium">Total Stock:</span>
                  <span className="px-2 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] font-bold">
                    {categoryTotals.totalStock.toLocaleString("en-IN")} pcs
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-600 font-medium">Total Purchase Value:</span>
                  <span className="px-2 py-0.5 rounded bg-[#E0F2FE] text-[#0369A1] font-bold">
                    ₹{Math.round(categoryTotals.totalPurchaseValue).toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            </div>
          )}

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

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title={`Delete ${singularTitle}`}
        itemLabel={
          deleteTarget
            ? String(deleteTarget[fields[0]?.key] ?? deleteTarget.name ?? singularTitle)
            : singularTitle
        }
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
