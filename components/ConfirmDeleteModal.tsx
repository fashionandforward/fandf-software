"use client";

import React from "react";
import { Loader2, Trash2, X } from "lucide-react";

interface ConfirmDeleteModalProps {
  open: boolean;
  title?: string;
  itemLabel: string;
  details?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDeleteModal({
  open,
  title = "Confirm Delete",
  itemLabel,
  details,
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmDeleteModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/45 z-[9999] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-md overflow-hidden">
        <div className="bg-[#B8450E] text-white px-4 py-2.5 flex items-center justify-between">
          <span className="font-bold text-[13.5px]">{title}</span>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="text-orange-100 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 text-[13px] text-slate-700 flex flex-col gap-3">
          <p>
            Are you sure you want to delete{" "}
            <strong className="text-slate-900">{itemLabel}</strong>? This action
            cannot be undone.
          </p>

          {details && (
            <div className="p-2.5 rounded bg-slate-50 border border-slate-200 text-[12px] text-slate-600">
              {details}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="h-8 px-3.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onConfirm}
              className="h-8 px-4 rounded-md bg-red-600 hover:bg-red-700 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>{busy ? "Deleting..." : "Delete"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
