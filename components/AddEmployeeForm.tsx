"use client";

import React, { useState } from "react";
import Link from "next/link";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  ShoppingCart,
  Users,
} from "lucide-react";
import { getDb } from "@/lib/firebase";

const EMPLOYEE_ROLES = [
  "Sales Executive",
  "Senior Sales Associate",
  "Cashier",
  "Store Manager",
  "Assistant Manager",
  "Master Tailor / Alteration",
  "Inventory Clerk",
];

export function AddEmployeeForm() {
  const [staffCode, setStaffCode] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("Sales Executive");
  const [email, setEmail] = useState("");
  const [joiningDate, setJoiningDate] = useState("");
  const [salary, setSalary] = useState("");
  const [status, setStatus] = useState<"Active" | "Inactive">("Active");
  const [address, setAddress] = useState("");

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const db = getDb();
    if (!db) {
      setErrorMsg("Firebase is not configured. Check .env.local.");
      return;
    }

    if (!staffCode.trim() || !name.trim() || !phone.trim()) {
      setErrorMsg("Staff Code, Full Name, and Mobile / Phone are required.");
      return;
    }

    setSaving(true);
    try {
      await addDoc(collection(db, "employees"), {
        staffCode: staffCode.trim().toUpperCase(),
        name: name.trim(),
        phone: phone.trim(),
        role: role.trim() || "Sales Executive",
        email: email.trim(),
        joiningDate: joiningDate.trim(),
        salary: salary.trim() !== "" ? Number(salary) : 0,
        status,
        address: address.trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setSuccessMsg(
        `Employee ${staffCode.trim().toUpperCase()} (${name.trim()}) saved! They are now selectable in POS.`
      );
      setStaffCode("");
      setName("");
      setPhone("");
      setRole("Sales Executive");
      setEmail("");
      setJoiningDate("");
      setSalary("");
      setStatus("Active");
      setAddress("");
    } catch (err) {
      console.error("Error saving employee:", err);
      setErrorMsg(err instanceof Error ? err.message : "Failed to save employee.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Burnt-Orange Sub-header Bar */}
      <div className="bg-[#B8450E] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-[#9A380B]">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2 text-[11px] text-orange-100/90">
            <span>Employee Manager</span>
            <span>/</span>
            <span className="font-semibold text-white">Add Employee</span>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[17px] font-bold tracking-tight text-white">
              Add New Employee
            </h1>
            <span className="bg-[#8C3308] text-orange-50 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border border-white/15">
              Synced to POS Staff Code
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/employees"
            className="bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-semibold px-3 py-1.5 rounded-md flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <Users className="w-3.5 h-3.5 text-slate-600" />
            <span>View Employees</span>
          </Link>

          <Link
            href="/sales/pos"
            className="bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-semibold px-3.5 py-1.5 rounded-md flex items-center gap-1.5 shadow-xs border border-green-900/20 transition-colors"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>Open POS Terminal</span>
          </Link>
        </div>
      </div>

      {/* Form Card */}
      <div className="flex-1 p-4">
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs max-w-5xl"
        >
          <div className="bg-[#7BC0E8] px-4 py-2 border-b border-[#63AEDB] flex items-center justify-between">
            <span className="text-[12px] font-bold uppercase tracking-wide text-slate-900">
              Employee Registration Details
            </span>
            <span className="text-[11px] font-medium text-slate-800">
              Collection: <code className="font-mono font-semibold">employees</code>
            </span>
          </div>

          <div className="p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Staff / Employee Code <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={staffCode}
                  onChange={(e) => setStaffCode(e.target.value)}
                  placeholder="e.g. EMP001, STF01..."
                  required
                  className="w-full h-9 px-2.5 text-[13px] font-mono uppercase bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Full Name <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter employee full name..."
                  required
                  className="w-full h-9 px-2.5 text-[13px] bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Mobile / Phone <span className="text-red-600">*</span>
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter 10-digit mobile number..."
                  required
                  className="w-full h-9 px-2.5 text-[13px] bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Role / Designation <span className="text-red-600">*</span>
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full h-9 px-2.5 text-[13px] bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-[#0284C7]"
                >
                  {EMPLOYEE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="employee@store.com"
                  className="w-full h-9 px-2.5 text-[13px] bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Joining Date
                </label>
                <input
                  type="date"
                  value={joiningDate}
                  onChange={(e) => setJoiningDate(e.target.value)}
                  className="w-full h-9 px-2.5 text-[13px] bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Monthly Salary (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={salary}
                  onChange={(e) => setSalary(e.target.value)}
                  placeholder="e.g. 18000"
                  className="w-full h-9 px-2.5 text-[13px] bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as "Active" | "Inactive")}
                  className="w-full h-9 px-2.5 text-[13px] bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-[#0284C7]"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Enter full residential address..."
                  className="w-full h-9 px-2.5 text-[13px] bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
                />
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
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

              <button
                type="submit"
                disabled={saving}
                className="h-9 px-5 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-[13px] font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-60 ml-auto"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>{saving ? "Saving Employee..." : "Save Employee"}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
