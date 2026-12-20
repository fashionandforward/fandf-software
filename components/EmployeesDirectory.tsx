"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  type DocumentData,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { getDb } from "@/lib/firebase";
import { ConfirmDeleteModal } from "@/components/ConfirmDeleteModal";

const PAGE_SIZE = 24;

interface EmployeeRecord {
  id: string;
  staffCode: string;
  name: string;
  phone: string;
  role: string;
  email: string;
  status: string;
  salary: number;
}

export function EmployeesDirectory() {
  const [rows, setRows] = useState<EmployeeRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [pageIndex, setPageIndex] = useState(0);
  const [pageCursors, setPageCursors] = useState<(QueryDocumentSnapshot<DocumentData> | null)[]>([
    null,
  ]);
  const [lastVisibleDoc, setLastVisibleDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);

  const fetchCount = useCallback(async () => {
    const db = getDb();
    if (!db) return 0;
    const snap = await getCountFromServer(collection(db, "employees"));
    const count = snap.data().count;
    setTotalCount(count);
    return count;
  }, []);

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
        const colRef = collection(db, "employees");
        const q = cursor
          ? query(
              colRef,
              orderBy("createdAt", "desc"),
              startAfter(cursor),
              limit(PAGE_SIZE)
            )
          : query(colRef, orderBy("createdAt", "desc"), limit(PAGE_SIZE));

        const [snapshot] = await Promise.all([getDocs(q), fetchCount()]);
        const items: EmployeeRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            staffCode: String(data.staffCode ?? ""),
            name: String(data.name ?? ""),
            phone: String(data.phone ?? ""),
            role: String(data.role ?? ""),
            email: String(data.email ?? ""),
            status: String(data.status ?? "Active"),
            salary: Number(data.salary ?? 0),
          };
        });

        setRows(items);
        setPageIndex(targetPageIndex);
        setLastVisibleDoc(
          snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null
        );
      } catch (err) {
        console.error("Failed to fetch employees:", err);
      } finally {
        setLoading(false);
      }
    },
    [fetchCount]
  );

  useEffect(() => {
    const init = async () => {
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
    const db = getDb();
    if (!db) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, "employees", deleteTarget.id));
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

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.staffCode.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.role.toLowerCase().includes(q)
    );
  }, [rows, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const hasNextPage = pageIndex + 1 < totalPages && rows.length === PAGE_SIZE;
  const hasPrevPage = pageIndex > 0;

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Burnt-Orange Sub-header Bar */}
      <div className="bg-[#B8450E] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-[#9A380B]">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2 text-[11px] text-orange-100/90">
            <span>Employee Manager</span>
            <span>/</span>
            <span className="font-semibold text-white">Employees</span>
            <span className="bg-[#8C3308] text-orange-50 text-[10px] font-semibold px-2 py-0.5 rounded border border-white/15">
              {totalCount} Total
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[17px] font-bold tracking-tight text-white">
              Employees Directory
            </h1>
            <span className="bg-white text-[#B8450E] text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-xs">
              {totalCount} staff
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            className="bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-semibold px-3 py-1.5 rounded-md flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <Link
            href="/employees/add"
            className="bg-white hover:bg-slate-50 text-[#B8450E] text-[12px] font-bold px-3 py-1.5 rounded-md flex items-center gap-1.5 shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Employee</span>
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

      {/* Table Card */}
      <div className="flex-1 p-4 flex flex-col">
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs flex flex-col flex-1">
          <div className="px-3.5 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
            <div className="relative w-full sm:w-80">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter by staff code, name, mobile, or role..."
                className="w-full h-8 pl-8 pr-3 text-[12px] bg-slate-50 border border-slate-200 rounded-md text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#0284C7]"
              />
            </div>

            <div className="text-[12px] text-slate-600">
              Total Staff: <strong className="text-[#15803D]">{totalCount}</strong>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-auto flex flex-col">
            <table className="w-full min-w-[680px] text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#7BC0E8] border-b border-[#63AEDB] text-slate-900">
                  <th className="py-2 px-3 text-[11px] font-bold uppercase w-12 text-center">
                    #
                  </th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase">STAFF_CODE</th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase">NAME</th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase">PHONE</th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase">ROLE</th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase">STATUS</th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase text-right w-20">
                    ACTIONS
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[12.5px] bg-white">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      <div className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                        <span>Loading employees...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      No employees found. Click{" "}
                      <Link href="/employees/add" className="text-[#0369A1] font-semibold underline">
                        Add Employee
                      </Link>{" "}
                      to register staff.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((emp, idx) => (
                    <tr key={emp.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2 px-3 text-center text-slate-600 font-medium">
                        {pageIndex * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="py-2 px-3 font-mono font-bold text-[#0369A1]">
                        {emp.staffCode}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-900">
                        {emp.name}
                      </td>
                      <td className="py-2 px-3 text-slate-700">{emp.phone}</td>
                      <td className="py-2 px-3 text-slate-700">{emp.role}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            emp.status === "Active"
                              ? "bg-emerald-50 text-[#15803D] border border-emerald-200"
                              : "bg-slate-100 text-slate-600 border border-slate-200"
                          }`}
                        >
                          {emp.status}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(emp)}
                          title="Delete Employee"
                          className="p-1.5 rounded-md bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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
              <strong className="text-[#15803D]">{totalCount} total employees</strong>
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
        title="Delete Employee"
        itemLabel={deleteTarget ? `${deleteTarget.name} (${deleteTarget.staffCode})` : "Employee"}
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
