"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

interface CustomDatePickerProps {
  /** ISO date string YYYY-MM-DD */
  value: string;
  onChange: (isoDate: string) => void;
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  rightBadge?: React.ReactNode;
}

function parseIsoDate(iso: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatDisplay(iso: string): string {
  const dt = parseIsoDate(iso);
  if (!dt) return "";
  const dd = String(dt.getDate()).padStart(2, "0");
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const yyyy = dt.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function toIsoString(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(
    2,
    "0"
  )}`;
}

export function CustomDatePicker({
  value,
  onChange,
  placeholder = "Select date...",
  className = "",
  buttonClassName = "",
  rightBadge,
}: CustomDatePickerProps) {
  const [open, setOpen] = useState(false);
  const parsed = useMemo(() => parseIsoDate(value), [value]);
  const [viewYear, setViewYear] = useState(() => parsed?.getFullYear() ?? 2026);
  const [viewMonth, setViewMonth] = useState(() => parsed?.getMonth() ?? 11);

  const [coords, setCoords] = useState<{ top: number; left: number; openUpward: boolean }>({
    top: 0,
    left: 0,
    openUpward: false,
  });

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const years = useMemo(() => {
    const list: number[] = [];
    for (let y = 1970; y <= 2035; y++) {
      list.push(y);
    }
    return list;
  }, []);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 320 && rect.top > 320;
    setCoords({
      top: openUpward ? rect.top - 4 : rect.bottom + 4,
      left: Math.min(rect.left, window.innerWidth - 290),
      openUpward,
    });
  };

  const handleOpen = () => {
    if (!open) {
      const target = parseIsoDate(value) ?? new Date();
      setViewYear(target.getFullYear());
      setViewMonth(target.getMonth());
      updatePosition();
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();

  const calendarCells: (number | null)[] = [];
  for (let i = 0; i < firstWeekday; i++) calendarCells.push(null);
  for (let d = 1; d <= daysInMonth; d++) calendarCells.push(d);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const displayStr = formatDisplay(value);

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleOpen}
        className={`w-full flex items-center justify-between gap-2 text-left rounded border transition-colors cursor-pointer ${
          buttonClassName ||
          "h-8 px-2.5 bg-white border-slate-300 text-[12.5px] text-slate-800 hover:border-slate-400 focus:outline-none focus:border-[#0284C7]"
        }`}
      >
        <span className="flex items-center gap-1.5 truncate">
          <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className={displayStr ? "text-slate-800 font-medium" : "text-slate-400"}>
            {displayStr || placeholder}
          </span>
        </span>
        {rightBadge}
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: "fixed",
              top: coords.openUpward ? undefined : coords.top,
              bottom: coords.openUpward ? window.innerHeight - coords.top : undefined,
              left: Math.max(8, coords.left),
            }}
            className="z-[9999] w-72 bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden"
          >
            {/* Header with Month & Year dropdowns */}
            <div className="bg-[#7BC0E8] px-2.5 py-2 border-b border-[#63AEDB] flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={prevMonth}
                className="w-7 h-7 rounded bg-white/80 hover:bg-white text-slate-800 flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1 flex-1 justify-center">
                <select
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                  className="h-7 px-1.5 rounded bg-white border border-slate-300 text-[12px] font-semibold text-slate-900 focus:outline-none"
                >
                  {MONTHS.map((m, idx) => (
                    <option key={m} value={idx}>
                      {m}
                    </option>
                  ))}
                </select>

                <select
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                  className="h-7 px-1.5 rounded bg-white border border-slate-300 text-[12px] font-semibold text-slate-900 focus:outline-none"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={nextMonth}
                className="w-7 h-7 rounded bg-white/80 hover:bg-white text-slate-800 flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Day Grid */}
            <div className="p-2.5">
              <div className="grid grid-cols-7 gap-1 mb-1">
                {WEEKDAYS.map((wd) => (
                  <div
                    key={wd}
                    className="text-center text-[10.5px] font-bold text-slate-400 py-1"
                  >
                    {wd}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarCells.map((day, i) => {
                  if (day === null) {
                    return <div key={`empty-${i}`} className="h-8" />;
                  }
                  const iso = toIsoString(viewYear, viewMonth, day);
                  const isSelected = iso === value;
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => {
                        onChange(iso);
                        setOpen(false);
                      }}
                      className={`h-8 rounded text-[12px] font-medium transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-[#B8450E] text-white font-bold"
                          : "text-slate-700 hover:bg-sky-50 hover:text-[#0369A1]"
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>

              <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11.5px]">
                <button
                  type="button"
                  onClick={() => {
                    onChange("");
                    setOpen(false);
                  }}
                  className="text-slate-500 hover:text-slate-800 font-medium cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    onChange(
                      toIsoString(now.getFullYear(), now.getMonth(), now.getDate())
                    );
                    setOpen(false);
                  }}
                  className="text-[#15803D] hover:underline font-semibold cursor-pointer"
                >
                  Today
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
