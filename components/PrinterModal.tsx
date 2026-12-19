"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Bluetooth,
  CheckCircle2,
  Loader2,
  Printer,
  Unplug,
  Usb,
  X,
} from "lucide-react";
import {
  connectBluetoothPrinter,
  connectUsbPrinter,
  disconnectPrinter,
  getConnectedPrinter,
  getSavedPrinterInfo,
  printReceiptToConnectedPrinter,
  type SavedPrinterInfo,
} from "@/lib/thermal-printer";
import { loadBusinessSettings } from "@/lib/business-settings";

interface PrinterModalProps {
  open: boolean;
  onClose: () => void;
}

export function PrinterModal({ open, onClose }: PrinterModalProps) {
  const [connected, setConnected] = useState<SavedPrinterInfo | null>(() =>
    getConnectedPrinter()
  );
  const [savedInfo, setSavedInfo] = useState<SavedPrinterInfo | null>(() =>
    getSavedPrinterInfo()
  );
  const [busy, setBusy] = useState<"usb" | "bt" | "test" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      setConnected(getConnectedPrinter());
      setSavedInfo(getSavedPrinterInfo());
    };
    window.addEventListener("thermal-printer-changed", sync);
    return () => window.removeEventListener("thermal-printer-changed", sync);
  }, []);

  if (!open) return null;

  const handleUsb = async () => {
    setBusy("usb");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const info = await connectUsbPrinter();
      setConnected(info);
      setSavedInfo(info);
      setStatusMsg(`Connected to ${info.name}. Auto-reconnect enabled.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "USB connection failed.");
    } finally {
      setBusy(null);
    }
  };

  const handleBluetooth = async () => {
    setBusy("bt");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const info = await connectBluetoothPrinter();
      setConnected(info);
      setSavedInfo(info);
      setStatusMsg(`Connected to ${info.name}. Auto-reconnect enabled.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Bluetooth connection failed.");
    } finally {
      setBusy(null);
    }
  };

  const handleTestPrint = async () => {
    setBusy("test");
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const settings = await loadBusinessSettings();
      const ok = await printReceiptToConnectedPrinter(
        {
          invoiceNo: "TEST-001",
          dateText: "19-12-2026",
          customerName: "Test Print",
          customerPhone: "",
          paymentMode: "Cash",
          subTotal: 500,
          totalDiscount: 0,
          roundOff: 0,
          netAmount: 500,
          totalUnits: 1,
          lines: [
            {
              barcodeId: "TEST001",
              productName: "Thermal Printer Test",
              qty: 1,
              mrp: 500,
              rate: 500,
              discPercent: 0,
              addDis: 0,
            },
          ],
        },
        settings
      );
      if (!ok) {
        throw new Error("No thermal printer connected.");
      }
      setStatusMsg("Test receipt sent to thermal printer!");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Test print failed.");
    } finally {
      setBusy(null);
    }
  };

  const handleDisconnect = async () => {
    await disconnectPrinter();
    setConnected(null);
    setSavedInfo(null);
    setStatusMsg("Printer disconnected.");
  };

  return (
    <div className="fixed inset-0 bg-black/45 z-[9999] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-md overflow-hidden">
        <div className="bg-[#7BC0E8] px-4 py-2.5 border-b border-[#63AEDB] flex items-center justify-between">
          <span className="font-bold text-[13px] text-slate-900 flex items-center gap-1.5">
            <Printer className="w-4 h-4" />
            <span>Thermal Printer Connection</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-700 hover:text-slate-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3.5 text-[13px]">
          {/* Current Status */}
          <div
            className={`p-3 rounded-md border flex items-center justify-between gap-2 ${
              connected
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-slate-50 border-slate-200 text-slate-700"
            }`}
          >
            <div>
              <div className="text-[11px] font-bold uppercase text-slate-500">
                Printer Status
              </div>
              <div className="font-semibold">
                {connected
                  ? `${connected.name} (${connected.type.toUpperCase()})`
                  : savedInfo
                  ? `Saved: ${savedInfo.name} (Reconnect on click/print)`
                  : "No thermal printer connected"}
              </div>
            </div>
            {connected && (
              <span className="px-2 py-0.5 rounded bg-[#15803D] text-white text-[10px] font-bold uppercase">
                Connected
              </span>
            )}
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-700 text-[12px] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {statusMsg && (
            <div className="p-2.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[12px] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {/* Connect Buttons */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleUsb()}
              className="h-11 px-3 rounded-md bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0369A1] font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {busy === "usb" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Usb className="w-4 h-4" />
              )}
              <span>USB Connect</span>
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleBluetooth()}
              className="h-11 px-3 rounded-md bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {busy === "bt" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Bluetooth className="w-4 h-4" />
              )}
              <span>Bluetooth Connect</span>
            </button>
          </div>

          {/* Test Print & Disconnect */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={!connected || busy !== null}
              onClick={() => void handleTestPrint()}
              className="h-9 px-3.5 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              {busy === "test" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Printer className="w-3.5 h-3.5" />
              )}
              <span>Test Print</span>
            </button>

            {(connected || savedInfo) && (
              <button
                type="button"
                onClick={() => void handleDisconnect()}
                className="h-9 px-3 rounded-md bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Unplug className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
