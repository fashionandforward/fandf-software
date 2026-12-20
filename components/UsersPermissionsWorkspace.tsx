"use client";

import React, { useCallback, useEffect, useState } from "react";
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
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import { getDb } from "@/lib/firebase";
import { NAV_MENUS } from "@/lib/navigation";
import { sha256Hex } from "@/lib/hash";
import { CustomSelect } from "@/components/CustomSelect";
import { ConfirmDeleteModal } from "@/components/ConfirmDeleteModal";

const PAGE_SIZE = 24;

interface UserRecord {
  id: string;
  name: string;
  phone: string;
  status: "Active" | "Inactive";
  allowedPaths: string[];
  mpinHash: string;
}

export function UsersPermissionsWorkspace() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [mpin, setMpin] = useState("");
  const [status, setStatus] = useState<"Active" | "Inactive">("Active");
  const [allowedPaths, setAllowedPaths] = useState<string[]>([]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingExistingHash, setEditingExistingHash] = useState<string>("");
  const [deleteTarget, setDeleteTarget] = useState<UserRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);

  const [rows, setRows] = useState<UserRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [pageIndex, setPageIndex] = useState(0);
  const [pageCursors, setPageCursors] = useState<(QueryDocumentSnapshot<DocumentData> | null)[]>([
    null,
  ]);
  const [lastVisibleDoc, setLastVisibleDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);

  const allAvailablePaths = NAV_MENUS.flatMap((m) => m.items.map((i) => i.href));

  const fetchCount = useCallback(async () => {
    const db = getDb();
    if (!db) return 0;
    const snap = await getCountFromServer(collection(db, "users"));
    const c = snap.data().count;
    setTotalCount(c);
    return c;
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
        const colRef = collection(db, "users");
        const q = cursor
          ? query(
              colRef,
              orderBy("createdAt", "desc"),
              startAfter(cursor),
              limit(PAGE_SIZE)
            )
          : query(colRef, orderBy("createdAt", "desc"), limit(PAGE_SIZE));

        const [snapshot] = await Promise.all([getDocs(q), fetchCount()]);
        const items: UserRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ""),
            phone: String(data.phone ?? ""),
            status: (data.status === "Inactive" ? "Inactive" : "Active") as
              | "Active"
              | "Inactive",
            allowedPaths: Array.isArray(data.allowedPaths)
              ? (data.allowedPaths as string[])
              : [],
            mpinHash: String(data.mpinHash ?? ""),
          };
        });

        setRows(items);
        setPageIndex(targetPageIndex);
        setLastVisibleDoc(
          snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null
        );
      } catch (err) {
        console.error("Failed to load users:", err);
        setErrorMsg(err instanceof Error ? err.message : "Failed to load users.");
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

  const togglePath = (href: string) => {
    setAllowedPaths((prev) =>
      prev.includes(href) ? prev.filter((p) => p !== href) : [...prev, href]
    );
  };

  const toggleMenuGroup = (paths: string[]) => {
    const allSelected = paths.every((p) => allowedPaths.includes(p));
    if (allSelected) {
      setAllowedPaths((prev) => prev.filter((p) => !paths.includes(p)));
    } else {
      setAllowedPaths((prev) => Array.from(new Set([...prev, ...paths])));
    }
  };

  const resetForm = () => {
    setName("");
    setPhone("");
    setMpin("");
    setStatus("Active");
    setAllowedPaths([]);
    setEditingId(null);
    setEditingExistingHash("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const db = getDb();
    if (!db) {
      setErrorMsg("Firebase is not configured.");
      return;
    }

    const cleanPhone = phone.replace(/\D/g, "").slice(-10);
    if (!name.trim() || cleanPhone.length < 10) {
      setErrorMsg("Full Name and a valid 10-digit Mobile Number are required.");
      return;
    }

    if (!editingId && mpin.trim().length < 4) {
      setErrorMsg("MPIN must be at least 4 digits.");
      return;
    }

    setSaving(true);
    try {
      const nextHash =
        mpin.trim().length > 0 ? await sha256Hex(mpin.trim()) : editingExistingHash;

      if (editingId) {
        await updateDoc(doc(db, "users", editingId), {
          name: name.trim(),
          phone: cleanPhone,
          status,
          allowedPaths,
          mpinHash: nextHash,
          updatedAt: serverTimestamp(),
        });
        setSuccessMsg(`Updated user ${name.trim()} (${cleanPhone}).`);
        resetForm();
        setLoading(true);
        await fetchPage(pageIndex, pageCursors[pageIndex] ?? null);
      } else {
        await addDoc(collection(db, "users"), {
          name: name.trim(),
          phone: cleanPhone,
          status,
          allowedPaths,
          mpinHash: nextHash,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setSuccessMsg(`Added user ${name.trim()} (${cleanPhone}).`);
        resetForm();
        setLoading(true);
        setPageCursors([null]);
        await fetchPage(0, null);
      }
    } catch (err) {
      console.error("Failed to save user:", err);
      setErrorMsg(err instanceof Error ? err.message : "Failed to save user.");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (u: UserRecord) => {
    setEditingId(u.id);
    setEditingExistingHash(u.mpinHash);
    setName(u.name);
    setPhone(u.phone);
    setMpin("");
    setStatus(u.status);
    setAllowedPaths(u.allowedPaths);
    setErrorMsg(null);
    setSuccessMsg(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const db = getDb();
    if (!db) return;
    const id = deleteTarget.id;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, "users", id));
      if (editingId === id) resetForm();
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

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const hasNextPage = pageIndex + 1 < totalPages && rows.length === PAGE_SIZE;
  const hasPrevPage = pageIndex > 0;

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#F4F6F9]">
      {/* Burnt-Orange Sub-header */}
      <div className="bg-[#B8450E] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-[#9A380B]">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2 text-[11px] text-orange-100/90">
            <span>Settings</span>
            <span>/</span>
            <span className="font-semibold text-white">Users and Permissions</span>
            <span className="bg-[#8C3308] text-orange-50 text-[10px] font-semibold px-2 py-0.5 rounded border border-white/15">
              {totalCount} Total
            </span>
          </div>
          <h1 className="text-[17px] font-bold tracking-tight text-white">
            Staff Users &amp; Page Access Permissions
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setPageCursors([null]);
              void fetchPage(0, null);
            }}
            className="bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-semibold px-3 py-1.5 rounded-md flex items-center gap-1.5 shadow-xs cursor-pointer"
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

      <div className="flex-1 p-4 flex flex-col gap-3">
        {/* Add / Edit User & Permissions Form */}
        <form
          onSubmit={handleSave}
          className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs"
        >
          <div className="bg-[#7BC0E8] px-4 py-1.5 border-b border-[#63AEDB] flex items-center justify-between">
            <span className="text-[12px] font-bold uppercase tracking-wide text-slate-900 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" />
              {editingId ? "Edit User & Permissions" : "Add Staff User & Permissions"}
            </span>
            <span className="text-[11px] font-medium text-slate-800">
              {allowedPaths.length} / {allAvailablePaths.length} pages selected
            </span>
          </div>

          <div className="p-4 flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Full Name <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter staff name..."
                  className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Mobile Number <span className="text-red-600">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile number..."
                  className="w-full h-9 px-2.5 text-[13px] border border-slate-300 rounded-md focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  MPIN {editingId ? "(leave blank to keep)" : <span className="text-red-600">*</span>}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  required={!editingId}
                  value={mpin}
                  onChange={(e) => setMpin(e.target.value)}
                  placeholder={editingId ? "•••• (unchanged)" : "4-6 digit MPIN..."}
                  className="w-full h-9 px-2.5 text-[13px] tracking-widest border border-slate-300 rounded-md focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Status
                </label>
                <CustomSelect
                  value={status}
                  onChange={(val) => setStatus(val as "Active" | "Inactive")}
                  options={[
                    { value: "Active", label: "Active" },
                    { value: "Inactive", label: "Inactive" },
                  ]}
                  buttonClassName="h-9 px-2.5 bg-white border-slate-300 text-[13px]"
                />
              </div>
            </div>

            {/* Dynamic Page Access Permissions (auto-reflects NAV_MENUS) */}
            <div className="border border-slate-200 rounded-md p-3 bg-slate-50/70">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <span className="text-[12px] font-bold text-slate-800 uppercase tracking-wide">
                  Page Access Permissions
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAllowedPaths(allAvailablePaths)}
                    className="text-[11px] font-semibold text-[#0369A1] hover:underline cursor-pointer"
                  >
                    Select All
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => setAllowedPaths([])}
                    className="text-[11px] font-semibold text-slate-600 hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
                {NAV_MENUS.map((menu) => {
                  const menuPaths = menu.items.map((i) => i.href);
                  const allChecked = menuPaths.every((p) => allowedPaths.includes(p));

                  return (
                    <div
                      key={menu.id}
                      className="bg-white border border-slate-200 rounded-md p-2.5 flex flex-col gap-1.5"
                    >
                      <div className="pb-1.5 border-b border-slate-100 flex items-center justify-between">
                        <span className="text-[12px] font-bold text-[#B8450E]">
                          {menu.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleMenuGroup(menuPaths)}
                          className="text-[10.5px] font-semibold text-[#0369A1] hover:underline cursor-pointer"
                        >
                          {allChecked ? "Uncheck" : "All"}
                        </button>
                      </div>

                      {menu.items.map((sub) => {
                        const checked = allowedPaths.includes(sub.href);
                        return (
                          <label
                            key={sub.href}
                            className="flex items-center gap-2 text-[12px] text-slate-700 hover:text-slate-900 cursor-pointer py-0.5"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePath(sub.href)}
                              className="w-3.5 h-3.5 accent-[#15803D]"
                            />
                            <span className={checked ? "font-semibold text-slate-900" : ""}>
                              {sub.label}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
              <div className="flex items-center gap-2 text-[12px]">
                {errorMsg && (
                  <span className="inline-flex items-center gap-1 text-red-600 font-medium">
                    <AlertCircle className="w-3.5 h-3.5" />
                    {errorMsg}
                  </span>
                )}
                {successMsg && (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {successMsg}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 ml-auto">
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="h-8 px-3 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Cancel</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="h-8 px-4 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {saving ? "Saving..." : editingId ? "Update User" : "Save User"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </form>

        {/* Users Table (unified POS-style UI) */}
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs flex-1 flex flex-col min-h-0">
          <div className="flex-1 min-h-0 overflow-auto flex flex-col">
            <table className="w-full min-w-[720px] text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#7BC0E8] border-b border-[#63AEDB] text-slate-900 text-[11px] font-bold uppercase">
                  <th className="py-2 px-3 w-12 text-center">#</th>
                  <th className="py-2 px-3">NAME</th>
                  <th className="py-2 px-3">MOBILE_NUMBER</th>
                  <th className="py-2 px-3">STATUS</th>
                  <th className="py-2 px-3">ACCESSIBLE_PAGES</th>
                  <th className="py-2 px-3 text-right w-24">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[12.5px] bg-white">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-500">
                      <div className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                        <span>Loading users...</span>
                      </div>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-500">
                      No staff users created yet. Add a user above.
                    </td>
                  </tr>
                ) : (
                  rows.map((u, idx) => (
                    <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2 px-3 text-center text-slate-600 font-medium">
                        {pageIndex * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-900">
                        {u.name}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-700">{u.phone}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            u.status === "Active"
                              ? "bg-emerald-50 text-[#15803D] border border-emerald-200"
                              : "bg-slate-100 text-slate-600 border border-slate-200"
                          }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="py-2 px-3">
                        <div className="flex flex-wrap gap-1">
                          {u.allowedPaths.length === 0 ? (
                            <span className="text-slate-400">No pages assigned</span>
                          ) : (
                            u.allowedPaths.map((p) => (
                              <span
                                key={p}
                                className="px-1.5 py-0.5 rounded bg-[#F0F9FF] border border-[#BAE6FD] text-[#0369A1] text-[10.5px] font-medium"
                              >
                                {p}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleEdit(u)}
                            title="Edit User"
                            className="p-1.5 rounded-md bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0284C7] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(u)}
                            title="Delete User"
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
            <div className="flex-1 bg-[#8D949E] border-t border-slate-300 min-h-[60px]" />
          </div>

          <div className="px-4 py-2.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-[12px] text-slate-600">
            <div>
              Page <strong>{pageIndex + 1}</strong> of <strong>{totalPages}</strong> |{" "}
              {PAGE_SIZE} rows / page |{" "}
              <strong className="text-[#15803D]">{totalCount} total users</strong>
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
        title="Delete Staff User"
        itemLabel={deleteTarget ? `${deleteTarget.name} (${deleteTarget.phone})` : "User"}
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
