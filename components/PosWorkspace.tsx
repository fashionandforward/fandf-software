"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import {
  AlertTriangle,
  Banknote,
  Barcode,
  Camera,
  CreditCard,
  FolderOpen,
  Keyboard,
  Loader2,
  MoreHorizontal,
  Plus,
  RotateCcw,
  ScanLine,
  Search,
  ShoppingCart,
  Smartphone,
  Split,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { getDb } from "@/lib/firebase";
import { CustomSelect } from "@/components/CustomSelect";
import { CustomDatePicker } from "@/components/CustomDatePicker";
import { loadBusinessSettings } from "@/lib/business-settings";
import { printReceiptToConnectedPrinter } from "@/lib/thermal-printer";
import {
  allocateDailySequence,
  formatPurchaseId,
  getTodayDateKey,
} from "@/lib/sequence";

interface EmployeeOption {
  id: string;
  staffCode: string;
  name: string;
  role: string;
}

interface CustomerOption {
  id: string;
  name: string;
  phone: string;
  discountPercent: number;
}

interface ProductOption {
  id: string;
  name: string;
  hsnCode: string;
  stock: number;
  lastPurchaseRate?: number;
  lastMrp?: number;
  lastSalePrice?: number;
}

interface PosLineItem {
  lineId: string;
  barcodeDocId?: string;
  barcodeId: string;
  productId: string;
  productName: string;
  subTitle?: string;
  staffCode: string;
  qty: number;
  costPerPiece?: number;
  mrp: number;
  rate: number;
  discPercent: number;
  addDis: number;
  isReturn?: boolean;
}

interface ReturnExchangeItem {
  returnLineId: string;
  sourceSaleId: string;
  sourceInvoiceNo: string;
  barcodeDocId?: string;
  barcodeId: string;
  productId: string;
  productName: string;
  subTitle?: string;
  qty: number;
  maxQty: number;
  mrp: number;
  netUnitAmount: number;
  netDeduction: number;
}

interface LookupBillSummary {
  id: string;
  invoiceNo: string;
  dateDisplay: string;
  createdAtMs: number;
  customerName: string;
  customerPhone: string;
  netAmount: number;
  paymentMode: string;
  totalUnits: number;
  items: ReturnExchangeItem[];
}

function cleanForFirestore<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((v) => cleanForFirestore(v)) as unknown as T;
  }
  if (val && typeof val === "object" && Object.getPrototypeOf(val) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = cleanForFirestore(v);
      }
    }
    return out as T;
  }
  return val;
}

interface DraftRecord {
  id: string;
  customerName: string;
  customerPhone: string;
  staffCode: string;
  paymentMode: PaymentMode;
  notes: string;
  lines: PosLineItem[];
}

type PaymentMode = "Cash" | "UPI" | "Card" | "Split";

export function PosWorkspace() {
  const todayDateKey = useMemo(() => getTodayDateKey(), []);
  const initialIsoDate = useMemo(() => {
    const dd = todayDateKey.slice(0, 2);
    const mm = todayDateKey.slice(2, 4);
    const yyyy = todayDateKey.slice(4, 8);
    return `${yyyy}-${mm}-${dd}`;
  }, [todayDateKey]);

  // Refs for keyboard shortcuts
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const customerInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const staffSelectRef = useRef<HTMLButtonElement>(null);
  const amountReceivedRef = useRef<HTMLInputElement>(null);
  const notesInputRef = useRef<HTMLInputElement>(null);

  // Firestore lookups
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [drafts, setDrafts] = useState<DraftRecord[]>([]);

  // Header & customer state
  const [invoiceNo] = useState(`AUTO-${todayDateKey}`);
  const [invoiceDateIso, setInvoiceDateIso] = useState(initialIsoDate);
  const [defaultStaffCode, setDefaultStaffCode] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerOption | null>(null);
  const [customerQuery, setCustomerQuery] = useState("");
  const [phoneQuery, setPhoneQuery] = useState("");
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);

  // Barcode & item search state
  const [barcodeInput, setBarcodeInput] = useState("");
  const [itemSearchInput, setItemSearchInput] = useState("");
  const [showItemDropdown, setShowItemDropdown] = useState(false);
  const [addingItem, setAddingItem] = useState(false);

  // Cart & billing summary
  const [lines, setLines] = useState<PosLineItem[]>([]);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("Cash");
  const [bulkAddDisType, setBulkAddDisType] = useState<"%" | "₹">("%");
  const [bulkAddDisValue, setBulkAddDisValue] = useState("0");
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [amountReceivedOverride, setAmountReceivedOverride] = useState<string | null>(null);
  const [returnItems, setReturnItems] = useState<ReturnExchangeItem[]>([]);
  const [customerNotes, setCustomerNotes] = useState("");

  // Modals & status
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showDraftsModal, setShowDraftsModal] = useState(false);
  const [showQuickCustomerModal, setShowQuickCustomerModal] = useState(false);
  const [showCreditConfirmModal, setShowCreditConfirmModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnBillInput, setReturnBillInput] = useState("");
  const [returnCustSearch, setReturnCustSearch] = useState("");
  const [returnRecentBills, setReturnRecentBills] = useState<LookupBillSummary[]>([]);
  const [returnActiveBill, setReturnActiveBill] = useState<LookupBillSummary | null>(null);
  const [returnSelectedMap, setReturnSelectedMap] = useState<Record<string, number>>({});
  const [returnLookupLoading, setReturnLookupLoading] = useState(false);
  const [returnLookupError, setReturnLookupError] = useState<string | null>(null);
  const [newCustName, setNewCustName] = useState("");
  const [newCustPhone, setNewCustPhone] = useState("");
  const [settling, setSettling] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadPosLookups = useCallback(async () => {
    const db = getDb();
    if (!db) return;

    try {
      const [empSnap, custSnap, prodSnap, draftSnap] = await Promise.all([
        getDocs(query(collection(db, "employees"), orderBy("name", "asc"))),
        getDocs(query(collection(db, "customers"), orderBy("name", "asc"), limit(100))),
        getDocs(query(collection(db, "products"), orderBy("name", "asc"), limit(200))),
        getDocs(query(collection(db, "sales_drafts"), orderBy("createdAt", "desc"), limit(20))),
      ]);

      setEmployees(
        empSnap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              staffCode: String(data.staffCode ?? ""),
              name: String(data.name ?? ""),
              role: String(data.role ?? ""),
            };
          })
          .filter((e) => e.staffCode || e.name)
      );

      setCustomers(
        custSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ""),
            phone: String(data.phone ?? ""),
            discountPercent: Number(data.discountPercent ?? 0),
          };
        })
      );

      setProducts(
        prodSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ""),
            hsnCode: String(data.hsnCode ?? ""),
            stock: Number(data.stock ?? 0),
            lastPurchaseRate:
              data.lastPurchaseRate !== undefined
                ? Number(data.lastPurchaseRate)
                : undefined,
            lastMrp: data.lastMrp !== undefined ? Number(data.lastMrp) : undefined,
            lastSalePrice:
              data.lastSalePrice !== undefined ? Number(data.lastSalePrice) : undefined,
          };
        })
      );

      setDrafts(
        draftSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            customerName: String(data.customerName ?? "Walk-in"),
            customerPhone: String(data.customerPhone ?? ""),
            staffCode: String(data.staffCode ?? ""),
            paymentMode: (data.paymentMode as PaymentMode) ?? "Cash",
            notes: String(data.notes ?? ""),
            lines: Array.isArray(data.lines) ? (data.lines as PosLineItem[]) : [],
          };
        })
      );
    } catch (err) {
      console.error("Failed to load POS lookups:", err);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      await loadPosLookups();
    };
    void init();
  }, [loadPosLookups]);

  // Computed totals
  const totalLines = lines.length;
  const totalUnits = lines.reduce((acc, l) => acc + l.qty, 0);

  const subTotal = lines.reduce((acc, l) => acc + l.mrp * l.qty, 0);
  const itemDiscount = lines.reduce((acc, l) => {
    const lineGross = l.mrp * l.qty;
    const lineAfterRate = l.rate * l.qty;
    const pctDisc = (lineAfterRate * l.discPercent) / 100;
    return acc + Math.max(0, lineGross - lineAfterRate) + pctDisc;
  }, 0);

  const lineAddDiscount = lines.reduce((acc, l) => acc + l.addDis, 0);
  const afterItemTotal = Math.max(0, subTotal - itemDiscount - lineAddDiscount);

  const customerDiscPct = selectedCustomer?.discountPercent ?? 0;
  const customerDiscount = Math.round(((afterItemTotal * customerDiscPct) / 100) * 100) / 100;

  const bulkNum = Math.max(0, Number(bulkAddDisValue) || 0);
  const additionalDiscount =
    bulkAddDisType === "%"
      ? Math.round(((afterItemTotal * Math.min(100, bulkNum)) / 100) * 100) / 100
      : Math.min(afterItemTotal, bulkNum);

  const totalDiscountSaved =
    itemDiscount + lineAddDiscount + customerDiscount + couponDiscount + additionalDiscount;

  const returnTotal = useMemo(
    () => returnItems.reduce((acc, r) => acc + r.netDeduction, 0),
    [returnItems]
  );

  const exactNet = subTotal - totalDiscountSaved - returnTotal;
  const netAmount = Math.round(exactNet);
  const refundAmount = netAmount < 0 ? Math.abs(netAmount) : 0;
  const payableAmount = netAmount > 0 ? netAmount : 0;
  const roundOff = Math.round((netAmount - exactNet) * 100) / 100;

  const amountReceived =
    amountReceivedOverride !== null ? amountReceivedOverride : String(payableAmount);
  const receivedNum = Math.max(0, Number(amountReceived) || 0);
  const balanceChange = Math.max(0, receivedNum - payableAmount);
  const creditPending = Math.max(0, payableAmount - receivedNum);

  const handleClearBill = useCallback(() => {
    setLines([]);
    setReturnItems([]);
    setSelectedCustomer(null);
    setCustomerQuery("");
    setPhoneQuery("");
    setBulkAddDisValue("0");
    setCouponDiscount(0);
    setAmountReceivedOverride(null);
    setCustomerNotes("");
    setPaymentMode("Cash");
    setStatusMessage(null);
    barcodeInputRef.current?.focus();
  }, []);

  const handleAddByBarcode = async (codeOverride?: string) => {
    const code = (codeOverride ?? barcodeInput).trim();
    if (!code) return;

    const db = getDb();
    if (!db) return;

    setAddingItem(true);
    setStatusMessage(null);
    try {
      // 1. Check barcodes collection first
      const bcSnap = await getDocs(
        query(
          collection(db, "barcodes"),
          where("barcodeId", "==", code),
          where("status", "==", "available"),
          limit(1)
        )
      );

      if (!bcSnap.empty) {
        const bcDoc = bcSnap.docs[0];
        const d = bcDoc.data();

        // Prevent duplicate scan of the same unique barcode in current cart
        if (lines.some((l) => l.barcodeDocId === bcDoc.id)) {
          setStatusMessage({
            type: "error",
            text: `Barcode ${code} is already added to this bill.`,
          });
          setBarcodeInput("");
          return;
        }

        const mrp = Number(d.mrp ?? 0);
        const salePrice = Number(d.salePrice ?? mrp);
        const newLine: PosLineItem = {
          lineId: bcDoc.id,
          barcodeDocId: bcDoc.id,
          barcodeId: String(d.barcodeId ?? code),
          productId: String(d.productId ?? ""),
          productName: String(d.productName ?? ""),
          subTitle: `${String(d.brandName ?? "")} • ${String(d.size ?? "")} / ${String(
            d.color ?? ""
          )}`.replace(/^ • /, ""),
          staffCode: defaultStaffCode,
          qty: 1,
          costPerPiece: Number(d.costPerPiece ?? 0),
          mrp,
          rate: salePrice,
          discPercent: 0,
          addDis: 0,
        };
        setLines((prev) => [...prev, newLine]);
        setBarcodeInput("");
        return;
      }

      // 2. Fallback: match product by name or HSN
      const matchedProduct = products.find(
        (p) =>
          p.name.toLowerCase() === code.toLowerCase() ||
          p.hsnCode.toLowerCase() === code.toLowerCase()
      );
      if (matchedProduct) {
        addProductToCart(matchedProduct);
        setBarcodeInput("");
      } else {
        setStatusMessage({
          type: "error",
          text: `No available barcode or product found for "${code}".`,
        });
      }
    } catch (err) {
      console.error("Barcode lookup error:", err);
      setStatusMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to look up barcode.",
      });
    } finally {
      setAddingItem(false);
    }
  };

  const addProductToCart = (prod: ProductOption) => {
    const mrp = prod.lastMrp ?? 0;
    const rate = prod.lastSalePrice ?? mrp;
    setLines((prev) => {
      const existingIdx = prev.findIndex(
        (l) => !l.barcodeDocId && l.productId === prod.id
      );
      if (existingIdx >= 0) {
        const updated = [...prev];
        updated[existingIdx] = {
          ...updated[existingIdx],
          qty: updated[existingIdx].qty + 1,
        };
        return updated;
      }
      return [
        ...prev,
        {
          lineId: `prod-${prod.id}-${prev.length + 1}`,
          barcodeId: prod.hsnCode || "SKU",
          productId: prod.id,
          productName: prod.name,
          subTitle: prod.hsnCode ? `HSN ${prod.hsnCode}` : "Menswear",
          staffCode: defaultStaffCode,
          qty: 1,
          costPerPiece: prod.lastPurchaseRate ?? 0,
          mrp,
          rate,
          discPercent: 0,
          addDis: 0,
        },
      ];
    });
    setItemSearchInput("");
    setShowItemDropdown(false);
  };

  const handleHoldDraft = useCallback(async () => {
    if (lines.length === 0) {
      setStatusMessage({ type: "error", text: "Add at least one item to hold as draft." });
      return;
    }
    const db = getDb();
    if (!db) return;
    try {
      await addDoc(collection(db, "sales_drafts"), {
        customerName: selectedCustomer?.name ?? (customerQuery || "Walk-in"),
        customerPhone: selectedCustomer?.phone ?? phoneQuery,
        staffCode: defaultStaffCode,
        paymentMode,
        notes: customerNotes,
        lines,
        createdAt: serverTimestamp(),
      });
      setStatusMessage({ type: "success", text: "Bill saved to Drafts (F10)." });
      handleClearBill();
      await loadPosLookups();
    } catch (err) {
      console.error("Error holding draft:", err);
    }
  }, [
    customerNotes,
    customerQuery,
    defaultStaffCode,
    handleClearBill,
    lines,
    loadPosLookups,
    paymentMode,
    phoneQuery,
    selectedCustomer,
  ]);

  const handleLoadDraft = async (draft: DraftRecord) => {
    const db = getDb();
    setLines(draft.lines);
    setCustomerQuery(draft.customerName);
    setPhoneQuery(draft.customerPhone);
    setDefaultStaffCode(draft.staffCode);
    setPaymentMode(draft.paymentMode);
    setCustomerNotes(draft.notes);
    setShowDraftsModal(false);
    if (db) {
      await deleteDoc(doc(db, "sales_drafts", draft.id));
      await loadPosLookups();
    }
  };

  const parseSaleToLookupBill = useCallback(
    (saleId: string, data: Record<string, unknown>): LookupBillSummary => {
      const rawLines = Array.isArray(data.lines)
        ? (data.lines as Array<Record<string, unknown>>)
        : [];
      const saleNetAmount = Math.max(0, Number(data.netAmount ?? 0));

      const lineAfterDiscounts = rawLines.map((l) => {
        const qty = Math.max(1, Number(l.qty ?? 1));
        const rate = Math.max(0, Number(l.rate ?? l.mrp ?? 0));
        const discPct = Math.max(0, Number(l.discPercent ?? 0));
        const addDis = Math.max(0, Number(l.addDis ?? 0));
        const gross = rate * qty;
        const pctDisc = (gross * discPct) / 100;
        return Math.max(0, gross - pctDisc - addDis);
      });

      const sumLineAfter = lineAfterDiscounts.reduce((a, b) => a + b, 0);
      const billNetRatio =
        sumLineAfter > 0 && saleNetAmount < sumLineAfter
          ? saleNetAmount / sumLineAfter
          : 1;

      const invoiceNo = String(data.invoiceNo ?? saleId);
      const items: ReturnExchangeItem[] = rawLines.map((l, idx) => {
        const qty = Math.max(1, Number(l.qty ?? 1));
        const mrp = Math.max(0, Number(l.mrp ?? 0));
        const lineNetTotal = Math.round(lineAfterDiscounts[idx] * billNetRatio * 100) / 100;
        const netUnitAmount = Math.round((lineNetTotal / qty) * 100) / 100;

        return {
          returnLineId: `${saleId}__${idx}__${String(l.barcodeId ?? l.productId ?? idx)}`,
          sourceSaleId: saleId,
          sourceInvoiceNo: invoiceNo,
          barcodeDocId: l.barcodeDocId ? String(l.barcodeDocId) : undefined,
          barcodeId: String(l.barcodeId ?? ""),
          productId: String(l.productId ?? ""),
          productName: String(l.productName ?? "Item"),
          subTitle: l.subTitle ? String(l.subTitle) : undefined,
          qty,
          maxQty: qty,
          mrp,
          netUnitAmount,
          netDeduction: Math.round(netUnitAmount * qty * 100) / 100,
        };
      });

      const createdAt = data.createdAt as { toDate?: () => Date; toMillis?: () => number } | undefined;
      const createdAtMs =
        createdAt && typeof createdAt.toMillis === "function" ? createdAt.toMillis() : 0;
      let dateDisplay = "—";
      if (createdAt && typeof createdAt.toDate === "function") {
        const dt = createdAt.toDate();
        dateDisplay = `${String(dt.getDate()).padStart(2, "0")}/${String(
          dt.getMonth() + 1
        ).padStart(2, "0")}/${dt.getFullYear()}`;
      } else if (typeof data.dateKey === "string" && data.dateKey.length === 8) {
        dateDisplay = `${data.dateKey.slice(0, 2)}/${data.dateKey.slice(2, 4)}/${data.dateKey.slice(4, 8)}`;
      }

      return {
        id: saleId,
        invoiceNo,
        dateDisplay,
        createdAtMs,
        customerName: String(data.customerName ?? "Walk-in Buyer"),
        customerPhone: String(data.customerPhone ?? ""),
        netAmount: saleNetAmount,
        paymentMode: String(data.paymentMode ?? "Cash"),
        totalUnits: Number(data.totalUnits ?? items.reduce((s, i) => s + i.qty, 0)),
        items,
      };
    },
    []
  );

  const loadCustomerRecentBills = useCallback(
    async (cust?: CustomerOption | null, phoneOverride?: string) => {
      const db = getDb();
      if (!db) return;
      const cleanPhone = (phoneOverride ?? cust?.phone ?? "").trim();
      const custId = cust?.id;
      if (!custId && !cleanPhone) {
        setReturnRecentBills([]);
        return;
      }

      setReturnLookupLoading(true);
      setReturnLookupError(null);
      try {
        const q = custId
          ? query(collection(db, "sales"), where("customerId", "==", custId))
          : query(collection(db, "sales"), where("customerPhone", "==", cleanPhone));
        const snap = await getDocs(q);
        const bills = snap.docs
          .map((d) => parseSaleToLookupBill(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => b.createdAtMs - a.createdAtMs || b.invoiceNo.localeCompare(a.invoiceNo))
          .slice(0, 5);
        setReturnRecentBills(bills);
        if (bills.length === 0) {
          setReturnLookupError("No previous bills found for this customer.");
        }
      } catch (err) {
        console.error("Error loading customer bills:", err);
        setReturnLookupError("Failed to load customer bills.");
      } finally {
        setReturnLookupLoading(false);
      }
    },
    [parseSaleToLookupBill]
  );

  const handleFindBillByNumber = useCallback(async () => {
    const cleaned = returnBillInput.replace(/^#/, "").trim();
    if (!cleaned) {
      setReturnLookupError("Enter a bill number to search.");
      return;
    }
    const db = getDb();
    if (!db) return;

    setReturnLookupLoading(true);
    setReturnLookupError(null);
    try {
      const snap = await getDocs(
        query(collection(db, "sales"), where("invoiceNo", "==", cleaned), limit(1))
      );
      if (snap.empty) {
        setReturnActiveBill(null);
        setReturnSelectedMap({});
        setReturnLookupError(`No bill found with number #${cleaned}.`);
        return;
      }
      const d = snap.docs[0];
      const parsed = parseSaleToLookupBill(d.id, d.data() as Record<string, unknown>);
      setReturnActiveBill(parsed);
      setReturnSelectedMap({});
    } catch (err) {
      console.error("Bill lookup error:", err);
      setReturnLookupError("Failed to find bill.");
    } finally {
      setReturnLookupLoading(false);
    }
  }, [parseSaleToLookupBill, returnBillInput]);

  const openReturnModal = useCallback(() => {
    setReturnLookupError(null);
    setReturnActiveBill(null);
    setReturnSelectedMap({});
    setReturnBillInput("");
    setReturnCustSearch(selectedCustomer?.name ?? phoneQuery.trim());
    setShowReturnModal(true);
    if (selectedCustomer || phoneQuery.trim()) {
      void loadCustomerRecentBills(selectedCustomer, phoneQuery.trim());
    } else {
      setReturnRecentBills([]);
    }
  }, [loadCustomerRecentBills, phoneQuery, selectedCustomer]);

  const handleSettleAndPrint = useCallback(async (allowCredit = false) => {
    if (lines.length === 0 && returnItems.length === 0) {
      setStatusMessage({ type: "error", text: "Scan or add an item before settling." });
      return;
    }
    if (!allowCredit && payableAmount > 0 && receivedNum < payableAmount) {
      setShowCreditConfirmModal(true);
      return;
    }
    const db = getDb();
    if (!db) return;

    const paidAmount = payableAmount > 0 ? Math.min(payableAmount, receivedNum) : 0;
    const creditAmount = Math.max(0, payableAmount - paidAmount);

    setSettling(true);
    setStatusMessage(null);
    try {
      const seq = await allocateDailySequence(db, "purchase", 1, todayDateKey);
      const finalInvoiceNo = formatPurchaseId(seq.dateKey, seq.startSeq);

      const batch = writeBatch(db);
      const saleRef = doc(collection(db, "sales"));
      batch.set(
        saleRef,
        cleanForFirestore({
          invoiceNo: finalInvoiceNo,
          dateKey: todayDateKey,
          customerId: selectedCustomer?.id ?? null,
          customerName:
            selectedCustomer?.name ?? (customerQuery.trim() || "Walk-in Buyer"),
          customerPhone: selectedCustomer?.phone ?? phoneQuery.trim(),
          staffCode: defaultStaffCode,
          paymentMode,
          subTotal,
          totalDiscount: totalDiscountSaved,
          roundOff,
          netAmount,
          refundAmount,
          amountReceived: receivedNum,
          paidAmount,
          creditAmount,
          creditStatus: creditAmount > 0 ? "pending" : "paid",
          creditPayments:
            paidAmount > 0 && creditAmount > 0
              ? [
                  {
                    amount: paidAmount,
                    paymentMode,
                    note: "Initial payment at POS",
                    collectedAtIso: invoiceDateIso,
                    collectedAtMs: Date.now(),
                  },
                ]
              : [],
          balanceChange,
          notes: customerNotes.trim(),
          lines,
          returnItems,
          returnTotal,
          totalUnits,
          createdAt: serverTimestamp(),
        })
      );

      // Mark scanned unique barcodes as sold & decrement product stock;
      // restore returned barcodes & increment product stock
      const productNetDecMap = new Map<string, number>();
      for (const line of lines) {
        if (line.barcodeDocId) {
          batch.update(doc(db, "barcodes", line.barcodeDocId), {
            status: "sold",
            soldInvoiceNo: finalInvoiceNo,
            soldAt: serverTimestamp(),
          });
        }
        if (line.productId) {
          productNetDecMap.set(
            line.productId,
            (productNetDecMap.get(line.productId) ?? 0) + line.qty
          );
        }
      }

      for (const ret of returnItems) {
        if (ret.barcodeDocId) {
          batch.update(doc(db, "barcodes", ret.barcodeDocId), {
            status: "available",
            returnedInInvoiceNo: finalInvoiceNo,
            returnedAt: serverTimestamp(),
          });
        }
        if (ret.productId) {
          productNetDecMap.set(
            ret.productId,
            (productNetDecMap.get(ret.productId) ?? 0) - ret.qty
          );
        }
      }

      for (const [prodId, decQty] of productNetDecMap.entries()) {
        if (decQty !== 0) {
          batch.update(doc(db, "products", prodId), {
            stock: increment(-decQty),
            updatedAt: serverTimestamp(),
          });
        }
      }

      await batch.commit();

      const resolvedPhone = (selectedCustomer?.phone ?? phoneQuery).trim();
      const resolvedName =
        selectedCustomer?.name ?? (customerQuery.trim() || "Customer");

      // Auto-print to connected USB/Bluetooth thermal printer if available
      try {
        const bizSettings = await loadBusinessSettings();
        const [yy, mm, dd] = invoiceDateIso.split("-").map(Number);
        const dateFormatted = `${String(dd || 1).padStart(2, "0")}-${String(
          mm || 1
        ).padStart(2, "0")}-${yy}`;
        await printReceiptToConnectedPrinter(
          {
            invoiceNo: finalInvoiceNo,
            dateText: dateFormatted,
            customerName: resolvedName,
            customerPhone: resolvedPhone,
            paymentMode,
            subTotal,
            totalDiscount: totalDiscountSaved,
            roundOff,
            netAmount,
            totalUnits,
            lines,
          },
          bizSettings
        );
      } catch {
        // Non-blocking if printer isn't connected
      }

      let whatsappNote = "";
      if (resolvedPhone.replace(/\D/g, "").length >= 10) {
        try {
          const [yy, mm, dd] = invoiceDateIso.split("-").map(Number);
          const dt = new Date(yy, (mm || 1) - 1, dd || 1);
          const monthShort = dt.toLocaleString("en-US", { month: "short" });
          const dayNum = dt.getDate();
          const suffix =
            dayNum % 10 === 1 && dayNum !== 11
              ? "st"
              : dayNum % 10 === 2 && dayNum !== 12
              ? "nd"
              : dayNum % 10 === 3 && dayNum !== 13
              ? "rd"
              : "th";
          const formattedWaDate = `${dayNum}${suffix} ${monthShort}, ${dt.getFullYear()}`;

          const waRes = await fetch("/api/whatsapp/send-invoice", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              phone: resolvedPhone,
              customerName: resolvedName,
              invoiceNo: finalInvoiceNo,
              amount: netAmount.toLocaleString("en-IN"),
              dateText: formattedWaDate,
            }),
          });
          const waJson = (await waRes.json()) as {
            ok?: boolean;
            skipped?: boolean;
            error?: string;
          };
          if (waJson.ok) {
            whatsappNote = " • WhatsApp sent";
          } else if (waJson.skipped) {
            whatsappNote = " • WhatsApp skipped (add keys in .env.local)";
          } else {
            whatsappNote = ` • WhatsApp failed (${waJson.error ?? "error"})`;
          }
        } catch {
          whatsappNote = " • WhatsApp send failed";
        }
      }

      handleClearBill();
      setStatusMessage({
        type: "success",
        text:
          refundAmount > 0
            ? `Invoice #${finalInvoiceNo} settled! Refunded: ₹${refundAmount} (${paymentMode})${whatsappNote}.`
            : creditAmount > 0
              ? `Invoice #${finalInvoiceNo} settled! Paid: ₹${paidAmount} (${paymentMode}) • Credit Due: ₹${creditAmount}${whatsappNote}.`
              : `Invoice #${finalInvoiceNo} settled for ₹${netAmount} (${paymentMode})${whatsappNote}.`,
      });
      await loadPosLookups();
    } catch (err) {
      console.error("Settle error:", err);
      setStatusMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to settle invoice.",
      });
    } finally {
      setSettling(false);
    }
  }, [
    balanceChange,
    customerNotes,
    customerQuery,
    defaultStaffCode,
    handleClearBill,
    invoiceDateIso,
    lines,
    loadPosLookups,
    netAmount,
    payableAmount,
    paymentMode,
    phoneQuery,
    receivedNum,
    refundAmount,
    returnItems,
    returnTotal,
    roundOff,
    selectedCustomer,
    subTotal,
    todayDateKey,
    totalDiscountSaved,
    totalUnits,
  ]);

  const handleSaveQuickCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const db = getDb();
    if (!db || !newCustName.trim() || !newCustPhone.trim()) return;
    const docRef = await addDoc(collection(db, "customers"), {
      name: newCustName.trim(),
      phone: newCustPhone.trim(),
      discountPercent: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const created: CustomerOption = {
      id: docRef.id,
      name: newCustName.trim(),
      phone: newCustPhone.trim(),
      discountPercent: 0,
    };
    setSelectedCustomer(created);
    setCustomerQuery(created.name);
    setPhoneQuery(created.phone);
    setNewCustName("");
    setNewCustPhone("");
    setShowQuickCustomerModal(false);
    await loadPosLookups();
  };

  // Global keyboard shortcuts matching the screenshot badges
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault();
        setShowShortcutsModal((prev) => !prev);
      } else if (e.key === "F2") {
        e.preventDefault();
        barcodeInputRef.current?.focus();
      } else if (e.key === "F3") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "F4") {
        e.preventDefault();
        customerInputRef.current?.focus();
      } else if (e.key === "F6") {
        e.preventDefault();
        staffSelectRef.current?.focus();
      } else if (e.key === "F9") {
        e.preventDefault();
        void handleHoldDraft();
      } else if (e.key === "F10" && !e.shiftKey) {
        e.preventDefault();
        setShowDraftsModal((prev) => !prev);
      } else if (e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        phoneInputRef.current?.focus();
      } else if (e.altKey && e.key.toLowerCase() === "j") {
        e.preventDefault();
        amountReceivedRef.current?.focus();
      } else if (e.altKey && e.key === "/") {
        e.preventDefault();
        notesInputRef.current?.focus();
      } else if (e.altKey && e.key === "1") {
        e.preventDefault();
        setPaymentMode("Cash");
      } else if (e.altKey && e.key === "2") {
        e.preventDefault();
        setPaymentMode("UPI");
      } else if (e.altKey && e.key === "3") {
        e.preventDefault();
        setPaymentMode("Card");
      } else if (e.altKey && e.key === "4") {
        e.preventDefault();
        setPaymentMode("Split");
      } else if (e.altKey && e.key === "Delete") {
        e.preventDefault();
        handleClearBill();
      } else if (e.shiftKey && e.key === "Enter") {
        e.preventDefault();
        void handleSettleAndPrint();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleClearBill, handleHoldDraft, handleSettleAndPrint]);

  const filteredCustomers = useMemo(() => {
    const q = (customerQuery || phoneQuery).trim().toLowerCase();
    if (!q) return customers.slice(0, 8);
    return customers
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [customers, customerQuery, phoneQuery]);

  const filteredProducts = useMemo(() => {
    const q = itemSearchInput.trim().toLowerCase();
    if (!q) return products.slice(0, 10);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) || p.hsnCode.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [products, itemSearchInput]);

  return (
    <div className="flex flex-col flex-1 min-h-0 xl:h-[calc(100vh-48px)] xl:overflow-hidden bg-[#F4F6F9]">
      {/* Burnt-Orange Sub-header Bar */}
      <div className="bg-[#B8450E] text-white px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#9A380B] shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded bg-[#8C3308] flex items-center justify-center border border-white/15">
            <ShoppingCart className="w-4 h-4 text-white" />
          </div>
          <h1 className="text-[16px] font-bold tracking-tight text-white">
            Sales Invoice (Retail Billing / POS)
          </h1>
          <span className="bg-[#8C3308] text-orange-50 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border border-white/15">
            {totalLines} Lines • {totalUnits} Units
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowShortcutsModal(true)}
            className="bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-semibold px-2.5 py-1 rounded flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Keyboard className="w-3.5 h-3.5 text-[#B8450E]" />
            <span>Shortcuts</span>
            <kbd className="bg-slate-100 border border-slate-300 text-slate-600 text-[10px] px-1 rounded">
              F1
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => barcodeInputRef.current?.focus()}
            className="bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-semibold px-2.5 py-1 rounded flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5 text-[#B8450E]" />
            <span>Camera Scan</span>
            <kbd className="bg-slate-100 border border-slate-300 text-slate-600 text-[10px] px-1 rounded">
              Alt+Q
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setShowDraftsModal(true)}
            className="bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-semibold px-2.5 py-1 rounded flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#B8450E]" />
            <span>Drafts ({drafts.length})</span>
            <kbd className="bg-slate-100 border border-slate-300 text-slate-600 text-[10px] px-1 rounded">
              F10
            </kbd>
          </button>

          <Link
            href="/sales/list"
            className="bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-semibold px-2.5 py-1 rounded flex items-center gap-1.5 shadow-xs"
          >
            <ShoppingCart className="w-3.5 h-3.5 text-[#B8450E]" />
            <span>Sales Ledger</span>
            <kbd className="bg-slate-100 border border-slate-300 text-slate-600 text-[10px] px-1 rounded">
              ⇧F10
            </kbd>
          </Link>
        </div>
      </div>

      {/* Main POS Container */}
      <div className="flex-1 p-2.5 flex flex-col gap-2 min-h-0">
        {/* Top Invoice Header Card */}
        <div className="bg-white border border-slate-200 rounded-md px-3 py-2 shadow-2xs shrink-0">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-1.5 text-[12px]">
            {/* Row 1 Col 1: Invoice No */}
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-24 sm:w-28 shrink-0 font-semibold text-[#B8450E] flex items-center gap-1">
                <span className="truncate">▸ Invoice No</span>
                <span className="ml-auto text-slate-400">:</span>
              </span>
              <div className="flex-1 min-w-0 flex items-center gap-1">
                <input
                  type="text"
                  value={invoiceNo}
                  readOnly
                  className="flex-1 min-w-0 h-7 px-2.5 bg-slate-100 border border-slate-200 rounded text-[12px] font-semibold text-slate-800"
                />
                <button
                  type="button"
                  className="h-7 w-7 shrink-0 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-slate-600"
                >
                  <MoreHorizontal className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Row 1 Col 2: Date */}
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-24 sm:w-28 shrink-0 font-semibold text-[#B8450E] flex items-center gap-1">
                <span>▸ Date</span>
                <kbd className="hidden sm:inline bg-slate-100 border border-slate-300 text-slate-600 text-[10px] px-1 rounded">
                  Alt+Y
                </kbd>
                <span className="ml-auto text-slate-400">:</span>
              </span>
              <CustomDatePicker
                value={invoiceDateIso}
                onChange={setInvoiceDateIso}
                className="flex-1 min-w-0"
                buttonClassName="h-7 px-2.5 bg-white border-slate-300 text-[12px] text-slate-800"
                rightBadge={
                  <span className="bg-emerald-50 border border-emerald-200 text-[#15803D] text-[10px] font-bold px-1.5 py-0.2 rounded">
                    ADMIN
                  </span>
                }
              />
            </div>

            {/* Row 1 Col 3: Staff Code (from Employees collection!) */}
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-24 sm:w-28 shrink-0 font-semibold text-[#B8450E] flex items-center gap-1">
                <span className="truncate">Staff Code</span>
                <kbd className="hidden sm:inline bg-slate-100 border border-slate-300 text-slate-600 text-[10px] px-1 rounded">
                  F6
                </kbd>
                <span className="ml-auto text-slate-400">:</span>
              </span>
              <CustomSelect
                selectRef={staffSelectRef}
                value={defaultStaffCode}
                onChange={setDefaultStaffCode}
                searchable
                placeholder="Default Staff Code [F6]..."
                className="flex-1 min-w-0"
                buttonClassName="h-7 px-2.5 bg-white border-slate-300 text-[12px] text-slate-800"
                options={[
                  { value: "", label: "Default Staff Code [F6]..." },
                  ...employees.map((emp) => ({
                    value: emp.staffCode || emp.name,
                    label: emp.staffCode ? `${emp.staffCode} — ${emp.name}` : emp.name,
                  })),
                ]}
              />
            </div>

            {/* Row 2 Col 1: Customer */}
            <div className="flex items-center gap-2 relative min-w-0">
              <span className="w-24 sm:w-28 shrink-0 font-semibold text-[#B8450E] flex items-center gap-1">
                <span>Customer</span>
                <kbd className="hidden sm:inline bg-slate-100 border border-slate-300 text-slate-600 text-[10px] px-1 rounded">
                  F4
                </kbd>
                <span className="ml-auto text-slate-400">:</span>
              </span>
              <div className="flex-1 min-w-0 flex items-center gap-1 relative">
                <input
                  ref={customerInputRef}
                  type="text"
                  value={customerQuery}
                  onFocus={() => setShowCustomerDropdown(true)}
                  onBlur={() => setTimeout(() => setShowCustomerDropdown(false), 150)}
                  onChange={(e) => {
                    setCustomerQuery(e.target.value);
                    setSelectedCustomer(null);
                    setShowCustomerDropdown(true);
                  }}
                  placeholder="Walk-in / Search customer... [F4]"
                  className="flex-1 min-w-0 h-7 px-2.5 bg-white border border-slate-300 rounded text-[12px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
                />
                <button
                  type="button"
                  onClick={() => setShowQuickCustomerModal(true)}
                  title="Quick Add Customer"
                  className="h-7 px-2 shrink-0 rounded border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-[#15803D] text-[11px] font-bold flex items-center gap-0.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>F4</span>
                </button>

                {showCustomerDropdown && filteredCustomers.length > 0 && (
                  <div className="absolute left-0 top-full mt-1 w-full bg-white border border-slate-200 rounded-md shadow-lg z-[9999] max-h-48 overflow-y-auto">
                    {filteredCustomers.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onMouseDown={() => {
                          setSelectedCustomer(c);
                          setCustomerQuery(c.name);
                          setPhoneQuery(c.phone);
                          setShowCustomerDropdown(false);
                        }}
                        className="w-full text-left px-3 py-1.5 hover:bg-sky-50 flex items-center justify-between text-[12px] border-b border-slate-100 last:border-0"
                      >
                        <span className="font-semibold text-slate-800">{c.name}</span>
                        <span className="text-slate-500 font-mono">{c.phone}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Row 2 Col 2: Phone */}
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-24 sm:w-28 shrink-0 font-semibold text-[#B8450E] flex items-center gap-1">
                <span>Phone</span>
                <kbd className="hidden sm:inline bg-slate-100 border border-slate-300 text-slate-600 text-[10px] px-1 rounded">
                  Alt+N
                </kbd>
                <span className="ml-auto text-slate-400">:</span>
              </span>
              <input
                ref={phoneInputRef}
                type="tel"
                value={phoneQuery}
                onChange={(e) => setPhoneQuery(e.target.value)}
                placeholder="Enter mobile or search... [Alt+N]"
                className="flex-1 min-w-0 h-7 px-2.5 bg-white border border-slate-300 rounded text-[12px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
              />
            </div>

            {/* Row 2 Col 3: Payment */}
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-24 sm:w-28 shrink-0 font-semibold text-[#B8450E] flex items-center gap-1">
                <span>Payment</span>
                <kbd className="hidden sm:inline bg-slate-100 border border-slate-300 text-slate-600 text-[10px] px-1 rounded">
                  Alt+5
                </kbd>
                <span className="ml-auto text-slate-400">:</span>
              </span>
              <CustomSelect
                value={paymentMode}
                onChange={(val) => setPaymentMode(val as PaymentMode)}
                className="flex-1 min-w-0"
                buttonClassName="h-7 px-2.5 bg-white border-slate-300 text-[12px] font-semibold text-slate-800"
                options={[
                  { value: "Cash", label: "Cash (Alt+1)" },
                  { value: "UPI", label: "UPI (Alt+2)" },
                  { value: "Card", label: "Card (Alt+3)" },
                  { value: "Split", label: "Split (Alt+4)" },
                ]}
              />
            </div>
          </div>
        </div>

        {/* Status Banner */}
        {statusMessage && (
          <div
            className={`px-3 py-1.5 rounded-md text-[12px] font-medium border flex items-center justify-between ${
              statusMessage.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            <span>{statusMessage.text}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Split Workspace: Left Billing Grid, Right (360px) Summary & Payment */}
        <div className="flex-1 grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-2 min-h-0">
          {/* Left Workspace */}
          <div className="flex flex-col gap-2 min-h-0">
            {/* Product / Barcode Search Strip */}
            <div className="bg-white border border-slate-200 rounded-md px-3 py-1.5 flex flex-wrap items-center gap-2 shadow-2xs shrink-0">
              <span className="text-[12px] font-semibold text-[#B8450E] whitespace-nowrap">
                Product / Barcode :
              </span>

              <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[180px]">
                <input
                  ref={barcodeInputRef}
                  type="text"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleAddByBarcode();
                    }
                  }}
                  placeholder="Scan barcode / enter code [F2]..."
                  className="w-full h-8 pl-3 pr-9 bg-white border-2 border-[#15803D] rounded-md text-[12.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-slate-400">
                  F2
                </span>
              </div>

              <button
                type="button"
                onClick={() => barcodeInputRef.current?.focus()}
                title="Focus Barcode"
                className="h-8 w-8 rounded-md border border-slate-300 bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
              >
                <Barcode className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => void handleAddByBarcode()}
                disabled={addingItem}
                className="h-8 px-3 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-60"
              >
                {addingItem ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Add (Enter)</span>
              </button>

              <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[160px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={itemSearchInput}
                  onFocus={() => setShowItemDropdown(true)}
                  onBlur={() => setTimeout(() => setShowItemDropdown(false), 150)}
                  onChange={(e) => {
                    setItemSearchInput(e.target.value);
                    setShowItemDropdown(true);
                  }}
                  placeholder="Search item / SC / SKU... [F3]"
                  className="w-full h-8 pl-8 pr-8 bg-white border border-slate-300 rounded-md text-[12px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
                />
                <kbd className="absolute right-2 top-1/2 -translate-y-1/2 bg-slate-100 border border-slate-300 text-slate-500 text-[10px] px-1 rounded">
                  F3
                </kbd>

                {showItemDropdown && filteredProducts.length > 0 && (
                  <div className="absolute left-0 top-full mt-1 w-full bg-white border border-slate-200 rounded-md shadow-lg z-[9999] max-h-56 overflow-y-auto">
                    {filteredProducts.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onMouseDown={() => addProductToCart(p)}
                        className="w-full text-left px-3 py-2 hover:bg-sky-50 flex items-center justify-between text-[12px] border-b border-slate-100 last:border-0"
                      >
                        <div>
                          <div className="font-semibold text-slate-800">{p.name}</div>
                          <div className="text-[10.5px] text-slate-500">
                            HSN: {p.hsnCode || "—"} • Stock: {p.stock}
                          </div>
                        </div>
                        <span className="font-bold text-[#15803D]">
                          {p.lastSalePrice ? `₹${p.lastSalePrice}` : "Add"}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={openReturnModal}
                className="h-8 px-2.5 rounded-md bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-[12px] font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Add Return / Exchange</span>
                <kbd className="bg-white border border-red-200 text-red-600 text-[10px] px-1 rounded">
                  Alt+Z
                </kbd>
              </button>
            </div>

            {/* Items Table Container (internal scroll) */}
            <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs flex-1 flex flex-col min-h-[260px] xl:min-h-0">
              <div className="flex-1 min-h-0 overflow-auto flex flex-col">
                <table className="w-full min-w-[780px] text-left border-collapse">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-[#7BC0E8] border-b border-[#63AEDB] text-slate-900 text-[11px] font-bold">
                      <th className="py-2 px-2.5 w-12 text-center">S.No</th>
                      <th className="py-2 px-2.5">Barcode / SC</th>
                      <th className="py-2 px-2.5">Product Name</th>
                      <th className="py-2 px-2.5 w-32">
                        Staff Code{" "}
                        <kbd className="bg-white/60 text-slate-800 text-[9px] px-1 rounded">
                          ⇧F6
                        </kbd>
                      </th>
                      <th className="py-2 px-2.5 w-28 text-center">
                        Qty{" "}
                        <span className="font-normal text-[10px] text-slate-700">
                          [Alt+]
                        </span>
                      </th>
                      <th className="py-2 px-2.5 w-20 text-right">MRP</th>
                      <th className="py-2 px-2.5 w-20 text-right">Rate</th>
                      <th className="py-2 px-2.5 w-20 text-center">Disc</th>
                      <th className="py-2 px-2.5 w-24 text-center">Add. Dis</th>
                      <th className="py-2 px-2.5 w-24 text-right">Amount</th>
                      <th className="py-2 px-2.5 w-12 text-center">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-[12.5px] bg-white">
                    {lines.map((line, idx) => {
                      const lineGross = line.rate * line.qty;
                      const pctDiscAmt = (lineGross * line.discPercent) / 100;
                      const itemSavedAmt = Math.max(0, (line.mrp - line.rate) * line.qty) + pctDiscAmt;
                      const lineNet = Math.max(0, lineGross - pctDiscAmt - line.addDis);

                      return (
                        <tr key={line.lineId} className="hover:bg-slate-50/70">
                          <td className="py-2 px-2.5 text-center text-slate-600 font-medium">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-2.5 font-mono text-[12px] text-slate-700 whitespace-nowrap">
                            {line.barcodeId}
                          </td>
                          <td className="py-2 px-2.5">
                            <div className="font-semibold text-slate-900 leading-tight">
                              {line.productName}
                            </div>
                            {line.subTitle && (
                              <div className="text-[11px] text-slate-500 leading-tight mt-0.5">
                                {line.subTitle}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-2.5">
                            <CustomSelect
                              value={line.staffCode}
                              onChange={(val) =>
                                setLines((prev) =>
                                  prev.map((l) =>
                                    l.lineId === line.lineId
                                      ? { ...l, staffCode: val }
                                      : l
                                  )
                                )
                              }
                              placeholder="-- Code --"
                              buttonClassName={`h-7 px-2 text-[11.5px] font-medium ${
                                !line.staffCode
                                  ? "bg-[#FEF3C7] border-[#F59E0B]/60 text-slate-800"
                                  : "bg-white border-slate-300 text-slate-800"
                              }`}
                              options={[
                                { value: "", label: "-- Code --" },
                                ...employees.map((emp) => ({
                                  value: emp.staffCode || emp.name,
                                  label: emp.staffCode || emp.name,
                                })),
                              ]}
                            />
                          </td>
                          <td className="py-2 px-2.5 text-center">
                            <div className="inline-flex items-center h-7 border border-slate-300 rounded bg-white overflow-hidden">
                              <button
                                type="button"
                                disabled={Boolean(line.barcodeDocId) || line.qty <= 1}
                                onClick={() =>
                                  setLines((prev) =>
                                    prev.map((l) =>
                                      l.lineId === line.lineId
                                        ? { ...l, qty: Math.max(1, l.qty - 1) }
                                        : l
                                    )
                                  )
                                }
                                className="w-6 h-full flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                              >
                                -
                              </button>
                              <span className="w-8 text-center text-[12px] font-semibold text-slate-900">
                                {line.qty}
                              </span>
                              <button
                                type="button"
                                disabled={Boolean(line.barcodeDocId)}
                                onClick={() =>
                                  setLines((prev) =>
                                    prev.map((l) =>
                                      l.lineId === line.lineId
                                        ? { ...l, qty: l.qty + 1 }
                                        : l
                                    )
                                  )
                                }
                                className="w-6 h-full flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="py-2 px-2.5 text-right text-slate-700 font-medium">
                            {line.mrp}
                          </td>
                          <td className="py-2 px-2.5 text-right">
                            <input
                              type="number"
                              min={0}
                              value={line.rate}
                              onChange={(e) => {
                                const r = Math.max(0, Number(e.target.value) || 0);
                                setLines((prev) =>
                                  prev.map((l) =>
                                    l.lineId === line.lineId ? { ...l, rate: r } : l
                                  )
                                );
                              }}
                              className="w-16 h-7 px-1.5 text-right font-bold text-slate-900 bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-slate-300 rounded text-[12.5px] focus:outline-none"
                            />
                          </td>
                          <td className="py-2 px-2.5 text-center bg-[#FEE2E2]/80 text-[#B91C1C] font-semibold">
                            {Math.round(itemSavedAmt)}
                          </td>
                          <td className="py-2 px-2.5 text-center">
                            <input
                              type="number"
                              min={0}
                              value={line.addDis}
                              onChange={(e) => {
                                const a = Math.max(0, Number(e.target.value) || 0);
                                setLines((prev) =>
                                  prev.map((l) =>
                                    l.lineId === line.lineId ? { ...l, addDis: a } : l
                                  )
                                );
                              }}
                              className="w-16 h-7 px-2 border border-slate-300 rounded text-right text-[12px] bg-white focus:outline-none focus:border-[#0284C7]"
                            />
                          </td>
                          <td className="py-2 px-2.5 text-right bg-[#DCFCE7]/80 font-bold text-[#15803D]">
                            {Math.round(lineNet)}
                          </td>
                          <td className="py-2 px-2.5 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                setLines((prev) =>
                                  prev.filter((l) => l.lineId !== line.lineId)
                                )
                              }
                              className="p-1.5 rounded bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {returnItems.map((ret, rIdx) => (
                      <tr
                        key={ret.returnLineId}
                        className="bg-amber-50/60 hover:bg-amber-50"
                      >
                        <td className="py-2 px-2.5 text-center text-amber-800 font-medium">
                          R{rIdx + 1}
                        </td>
                        <td className="py-2 px-2.5 font-mono text-[12px] text-amber-900 whitespace-nowrap">
                          {ret.barcodeId || "—"}
                        </td>
                        <td className="py-2 px-2.5">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-bold uppercase">
                              Return
                            </span>
                            <span className="font-semibold text-slate-900 leading-tight">
                              {ret.productName}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 leading-tight mt-0.5">
                            From Bill #{ret.sourceInvoiceNo}
                          </div>
                        </td>
                        <td className="py-2 px-2.5 text-[11px] text-slate-500">—</td>
                        <td className="py-2 px-2.5 text-center font-bold text-red-700">
                          -{ret.qty}
                        </td>
                        <td className="py-2 px-2.5 text-right text-slate-500">
                          {ret.mrp}
                        </td>
                        <td className="py-2 px-2.5 text-right text-slate-700 font-medium">
                          {ret.netUnitAmount}
                        </td>
                        <td className="py-2 px-2.5 text-center text-slate-400">Net</td>
                        <td className="py-2 px-2.5 text-center text-slate-400">—</td>
                        <td className="py-2 px-2.5 text-right bg-red-50 font-bold text-red-700">
                          -{Math.round(ret.netDeduction)}
                        </td>
                        <td className="py-2 px-2.5 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              setReturnItems((prev) =>
                                prev.filter((item) => item.returnLineId !== ret.returnLineId)
                              )
                            }
                            className="p-1.5 rounded bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {(lines.length > 0 || returnItems.length > 0) && (
                  <div className="flex-1 bg-[#8D949E] border-t border-slate-300 min-h-[80px]" />
                )}

                {/* Empty state matching attached image */}
                {lines.length === 0 && returnItems.length === 0 && (
                  <div className="flex-1 flex flex-col">
                    <div className="flex-1 py-6 px-4 flex flex-col items-center justify-center text-center bg-white">
                      <div className="w-10 h-10 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD] flex items-center justify-center text-[#0284C7] mb-2">
                        <ScanLine className="w-5 h-5" />
                      </div>
                      <h2 className="text-[13.5px] font-bold text-slate-800 mb-1">
                        Scan Barcode or Search Item Above to Start Billing
                      </h2>
                      <p className="text-[11.5px] text-slate-500 mb-3">
                        Press{" "}
                        <kbd className="bg-slate-100 border border-slate-300 px-1.5 py-0.5 rounded text-[10.5px]">
                          F2
                        </kbd>{" "}
                        to scan barcode, or{" "}
                        <kbd className="bg-slate-100 border border-slate-300 px-1.5 py-0.5 rounded text-[10.5px]">
                          F3
                        </kbd>{" "}
                        to search products by Short Code / Name.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {["+ 2 Pc Set", "+ 3 Pc Set", "+ Accessories"].map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => {
                              setItemSearchInput(chip.replace("+ ", ""));
                              searchInputRef.current?.focus();
                            }}
                            className="px-3 py-1 rounded bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11.5px] font-medium text-slate-700 cursor-pointer"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="h-20 bg-[#8D949E] border-t border-slate-300" />
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Customer Notes */}
            <div className="shrink-0">
              <div className="flex items-center justify-between mb-1">
                <div className="text-[11px] font-semibold text-[#B8450E] flex items-center gap-1.5">
                  <span>Customer Notes :</span>
                  <kbd className="bg-white border border-slate-300 text-slate-600 text-[10px] px-1 rounded">
                    Alt+/
                  </kbd>
                </div>
                {lines.some((l) => !l.staffCode) && (
                  <span className="bg-[#FEF3C7] border border-[#F59E0B]/60 text-[#92400E] text-[11px] font-semibold px-2.5 py-0.5 rounded">
                    Assign Staff Code to {lines.filter((l) => !l.staffCode).length} item (⇧F6)
                  </span>
                )}
              </div>
              <input
                ref={notesInputRef}
                type="text"
                value={customerNotes}
                onChange={(e) => setCustomerNotes(e.target.value)}
                placeholder="Regular customer note / alteration / delivery remark... [Alt+/]"
                className="w-full max-w-md h-8 px-3 bg-white border border-slate-300 rounded-md text-[12px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
              />
            </div>
          </div>

          {/* Right Sidebar: Bill Summary + Payment + Settle */}
          <div className="flex flex-col gap-2 min-h-0">
            {/* Bill Summary Card */}
            <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs">
              <div className="bg-[#7BC0E8] px-3 py-1.5 border-b border-[#63AEDB] flex items-center justify-between">
                <span className="text-[12px] font-bold text-slate-900">
                  Bill Summary
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const val = window.prompt("Enter Coupon Discount (₹):", String(couponDiscount));
                      if (val !== null) setCouponDiscount(Math.max(0, Number(val) || 0));
                    }}
                    className="bg-white/90 hover:bg-white text-[#15803D] text-[10px] font-semibold px-2 py-0.5 rounded border border-emerald-300 cursor-pointer"
                  >
                    Coupon F7
                  </button>
                  <button
                    type="button"
                    onClick={openReturnModal}
                    className="bg-white/90 hover:bg-white text-[#B8450E] text-[10px] font-semibold px-2 py-0.5 rounded border border-orange-300 cursor-pointer"
                  >
                    Exch F8
                  </button>
                </div>
              </div>

              <div className="p-2.5 flex flex-col gap-1 text-[12px]">
                <div className="flex justify-between text-slate-700">
                  <span>Sub Total ({totalUnits} Items)</span>
                  <span className="font-semibold">{Math.round(subTotal)}</span>
                </div>
                <div className="flex justify-between text-[#15803D]">
                  <span>Item Discount (-)</span>
                  <span className="font-semibold">{Math.round(itemDiscount)}</span>
                </div>
                <div className="flex justify-between text-[#15803D]">
                  <span>Customer Discount (-)</span>
                  <span className="font-semibold">{Math.round(customerDiscount)}</span>
                </div>
                <div className="flex justify-between text-[#15803D]">
                  <span>Coupon Discount (-)</span>
                  <span className="font-semibold">{Math.round(couponDiscount)}</span>
                </div>
                <div className="flex justify-between text-[#15803D]">
                  <span>Additional Discount (-)</span>
                  <span className="font-semibold">
                    {Math.round(additionalDiscount + lineAddDiscount)}
                  </span>
                </div>

                {/* Bulk Add. Dis */}
                <div className="my-0.5 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold text-[#B8450E]">
                      Apply Bulk Add. Dis{" "}
                      <kbd className="bg-slate-100 border border-slate-300 text-slate-600 text-[9px] px-1 rounded">
                        ⇧F7
                      </kbd>
                    </div>
                    <div className="text-[10px] text-slate-500">
                      All items custom/non-disc.
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setBulkAddDisType("%")}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                        bulkAddDisType === "%"
                          ? "bg-[#15803D] text-white border-[#15803D]"
                          : "bg-white text-slate-700 border-slate-300"
                      }`}
                    >
                      % A9
                    </button>
                    <button
                      type="button"
                      onClick={() => setBulkAddDisType("₹")}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                        bulkAddDisType === "₹"
                          ? "bg-[#15803D] text-white border-[#15803D]"
                          : "bg-white text-slate-700 border-slate-300"
                      }`}
                    >
                      ₹ A0
                    </button>
                    <input
                      type="number"
                      min={0}
                      value={bulkAddDisValue}
                      onChange={(e) => setBulkAddDisValue(e.target.value)}
                      className="w-12 h-6 px-1.5 border border-slate-300 rounded text-right text-[11.5px]"
                    />
                  </div>
                </div>

                <div className="flex justify-between text-[#15803D] font-semibold pt-1 border-t border-slate-100">
                  <span>Total Discount Saved</span>
                  <span>
                    {totalDiscountSaved > 0 ? `-₹${Math.round(totalDiscountSaved)}` : "0"}
                  </span>
                </div>
                {returnTotal > 0 && (
                  <div className="flex justify-between text-[#B8450E] font-semibold">
                    <span>Return / Exchange (-)</span>
                    <span>-₹{Math.round(returnTotal)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-600 text-[11.5px]">
                  <span>Round Off</span>
                  <span>{roundOff.toFixed(2)}</span>
                </div>

                {/* Net Amount / Refund Due */}
                <div
                  className={`my-0.5 p-2 rounded border flex items-center justify-between ${
                    netAmount < 0
                      ? "bg-red-50/90 border-red-200"
                      : "bg-emerald-50/80 border-emerald-200"
                  }`}
                >
                  <div>
                    <div className="text-[12.5px] font-bold text-[#B8450E]">
                      {netAmount < 0 ? "▸ Refund Amount" : "▸ Net Amount"}
                    </div>
                    <div
                      className={`text-[10px] ${
                        netAmount < 0 ? "text-red-700 font-semibold" : "text-[#15803D]"
                      }`}
                    >
                      {netAmount < 0
                        ? "Refund due to customer"
                        : "(Inclusive of all taxes)"}
                    </div>
                  </div>
                  <div
                    className={`text-[20px] font-extrabold ${
                      netAmount < 0 ? "text-red-700" : "text-[#15803D]"
                    }`}
                  >
                    {netAmount < 0 ? `-₹${Math.abs(netAmount)}` : `₹${netAmount}`}
                  </div>
                </div>

                {/* Amount Received & Balance */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="font-semibold text-[#B8450E] flex items-center gap-1">
                    <span>Amount Received</span>
                    <kbd className="bg-slate-100 border border-slate-300 text-slate-600 text-[9px] px-1 rounded">
                      Alt+J
                    </kbd>
                  </span>
                  <input
                    ref={amountReceivedRef}
                    type="number"
                    min={0}
                    value={amountReceived}
                    onChange={(e) => setAmountReceivedOverride(e.target.value)}
                    className="w-24 h-7 px-2 border border-slate-300 rounded text-right font-semibold text-slate-900"
                  />
                </div>
                <div className="flex justify-between items-center pt-0.5">
                  <span className="font-semibold text-slate-700">Balance / Change</span>
                  <span className="font-bold text-[#15803D] text-[13.5px]">
                    ₹{balanceChange}
                  </span>
                </div>
                {creditPending > 0 && (
                  <div className="flex justify-between items-center pt-0.5 text-[#B8450E]">
                    <span className="font-semibold">Credit / Balance Due</span>
                    <span className="font-bold text-[13.5px]">₹{creditPending}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Payment Card */}
            <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs">
              <div className="bg-[#7BC0E8] px-3 py-1.5 border-b border-[#63AEDB] flex items-center justify-between">
                <span className="text-[12px] font-bold text-slate-900">Payment</span>
                <span className="text-[10.5px] text-slate-800">Select mode</span>
              </div>

              <div className="p-2 grid grid-cols-4 gap-1.5">
                {(
                  [
                    { mode: "Cash", shortcut: "Alt+1", icon: Banknote },
                    { mode: "UPI", shortcut: "Alt+2", icon: Smartphone },
                    { mode: "Card", shortcut: "Alt+3", icon: CreditCard },
                    { mode: "Split", shortcut: "Alt+4", icon: Split },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = paymentMode === item.mode;
                  return (
                    <button
                      key={item.mode}
                      type="button"
                      onClick={() => setPaymentMode(item.mode)}
                      className={`py-2 px-1 rounded-md border flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                        active
                          ? "bg-emerald-50 border-[#15803D] text-[#15803D] font-bold"
                          : "bg-white hover:bg-slate-50 border-slate-200 text-slate-700 font-medium"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="text-[11.5px]">{item.mode}</span>
                      <kbd className="bg-slate-100 border border-slate-200 text-slate-500 text-[9px] px-1 rounded">
                        {item.shortcut}
                      </kbd>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom Settle Action Buttons */}
            <div className="flex items-center gap-1.5 mt-auto">
              <button
                type="button"
                onClick={handleClearBill}
                className="h-10 px-3 rounded-md bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-[11.5px] font-semibold flex flex-col items-center justify-center leading-tight shrink-0 cursor-pointer"
              >
                <span>Clear</span>
                <span className="text-[9.5px] text-slate-400">(Alt+Del)</span>
              </button>

              <button
                type="button"
                onClick={() => void handleHoldDraft()}
                className="h-10 px-3 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#15803D] text-[11.5px] font-semibold flex flex-col items-center justify-center leading-tight shrink-0 cursor-pointer"
              >
                <span>Hold / Draft</span>
                <span className="text-[9.5px] text-emerald-700/70">(F9)</span>
              </button>

              <button
                type="button"
                disabled={settling}
                onClick={() => void handleSettleAndPrint()}
                className={`flex-1 min-w-0 h-10 px-3 rounded-md text-white text-[12px] font-bold flex flex-col items-center justify-center leading-tight shadow-xs cursor-pointer disabled:opacity-60 ${
                  netAmount < 0
                    ? "bg-[#B8450E] hover:bg-[#9A380B]"
                    : "bg-[#15803D] hover:bg-[#166534]"
                }`}
              >
                <span className="truncate">
                  {settling
                    ? "Settling..."
                    : netAmount < 0
                      ? `Settle & Refund (-₹${Math.abs(netAmount)})`
                      : `Settle & Print (₹${netAmount})`}
                </span>
                <span className="text-[9.5px] text-emerald-100">(Shift+Enter)</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Shortcuts Modal */}
      {showShortcutsModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-[#7BC0E8] px-4 py-2.5 flex items-center justify-between border-b border-[#63AEDB]">
              <span className="font-bold text-[13px] text-slate-900">
                POS Keyboard Shortcuts
              </span>
              <button
                type="button"
                onClick={() => setShowShortcutsModal(false)}
                className="text-slate-700 hover:text-slate-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 grid grid-cols-2 gap-2 text-[12px]">
              {[
                ["F1", "Toggle Shortcuts"],
                ["F2", "Focus Barcode Scan"],
                ["F3", "Search Item / SKU"],
                ["F4", "Search Customer"],
                ["F6", "Select Staff Code"],
                ["F9", "Hold / Save Draft"],
                ["F10", "Open Drafts"],
                ["Alt+1 / 2 / 3 / 4", "Cash / UPI / Card / Split"],
                ["Alt+J", "Amount Received"],
                ["Alt+/", "Customer Notes"],
                ["Alt+Del", "Clear Bill"],
                ["Shift+Enter", "Settle & Print"],
              ].map(([key, desc]) => (
                <div
                  key={key}
                  className="flex items-center justify-between p-2 rounded bg-slate-50 border border-slate-200"
                >
                  <span className="text-slate-700">{desc}</span>
                  <kbd className="bg-white border border-slate-300 px-1.5 py-0.5 rounded font-mono text-[10.5px] font-bold">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Drafts Modal */}
      {showDraftsModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-lg overflow-hidden">
            <div className="bg-[#7BC0E8] px-4 py-2.5 flex items-center justify-between border-b border-[#63AEDB]">
              <span className="font-bold text-[13px] text-slate-900">
                Held Drafts ({drafts.length})
              </span>
              <button
                type="button"
                onClick={() => setShowDraftsModal(false)}
                className="text-slate-700 hover:text-slate-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-80 overflow-y-auto flex flex-col gap-2">
              {drafts.length === 0 ? (
                <p className="text-center text-slate-500 text-[13px] py-6">
                  No held drafts. Press F9 to save current bill as draft.
                </p>
              ) : (
                drafts.map((d) => (
                  <div
                    key={d.id}
                    className="p-3 rounded border border-slate-200 bg-slate-50 flex items-center justify-between"
                  >
                    <div>
                      <div className="font-semibold text-[13px] text-slate-900">
                        {d.customerName} {d.customerPhone && `(${d.customerPhone})`}
                      </div>
                      <div className="text-[11.5px] text-slate-500">
                        {d.lines.length} items • Mode: {d.paymentMode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleLoadDraft(d)}
                      className="px-3 py-1.5 rounded bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-semibold cursor-pointer"
                    >
                      Resume
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Customer Modal */}
      {showQuickCustomerModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveQuickCustomer}
            className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-sm overflow-hidden"
          >
            <div className="bg-[#7BC0E8] px-4 py-2.5 flex items-center justify-between border-b border-[#63AEDB]">
              <span className="font-bold text-[13px] text-slate-900">
                Quick Add Customer
              </span>
              <button
                type="button"
                onClick={() => setShowQuickCustomerModal(false)}
                className="text-slate-700 hover:text-slate-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex flex-col gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  placeholder="Enter customer name..."
                  className="w-full h-9 px-2.5 border border-slate-300 rounded text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Mobile / Phone *
                </label>
                <input
                  type="tel"
                  required
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                  placeholder="Enter mobile number..."
                  className="w-full h-9 px-2.5 border border-slate-300 rounded text-[13px]"
                />
              </div>
              <button
                type="submit"
                className="h-9 rounded bg-[#15803D] hover:bg-[#166534] text-white text-[13px] font-semibold cursor-pointer"
              >
                Save Customer
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Return / Exchange Modal */}
      {showReturnModal && (
        <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="bg-[#7BC0E8] px-4 py-2.5 flex items-center justify-between border-b border-[#63AEDB] shrink-0">
              <span className="font-bold text-[13.5px] text-slate-900 flex items-center gap-2">
                <RotateCcw className="w-4 h-4" />
                <span>Add Return / Exchange</span>
              </span>
              <button
                type="button"
                onClick={() => setShowReturnModal(false)}
                className="text-slate-700 hover:text-slate-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 flex flex-col gap-4">
              {/* Bill Number & Customer Lookup */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-md p-3">
                  <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1.5">
                    Find by Bill Number
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={returnBillInput}
                      onChange={(e) => setReturnBillInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleFindBillByNumber();
                        }
                      }}
                      placeholder="Enter Bill / Invoice No..."
                      className="flex-1 h-8 px-2.5 bg-white border border-slate-300 rounded text-[12.5px] text-slate-900 focus:outline-none focus:border-[#0284C7]"
                    />
                    <button
                      type="button"
                      disabled={returnLookupLoading}
                      onClick={() => void handleFindBillByNumber()}
                      className="h-8 px-3 rounded bg-[#0284C7] hover:bg-[#0369A1] text-white text-[12px] font-semibold cursor-pointer disabled:opacity-60"
                    >
                      Find Bill
                    </button>
                  </div>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-md p-3">
                  <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1.5">
                    Customer (Latest 5 Bills)
                  </label>
                  <CustomSelect
                    value={
                      customers.find(
                        (c) =>
                          c.name === returnCustSearch || c.phone === returnCustSearch
                      )?.id ?? ""
                    }
                    onChange={(custId) => {
                      const cust = customers.find((c) => c.id === custId) ?? null;
                      if (cust) {
                        setReturnCustSearch(cust.name);
                        setReturnActiveBill(null);
                        setReturnSelectedMap({});
                        void loadCustomerRecentBills(cust);
                      }
                    }}
                    options={customers.map((c) => ({
                      value: c.id,
                      label: `${c.name}${c.phone ? ` (${c.phone})` : ""}`,
                    }))}
                    placeholder="Select customer for latest 5 bills..."
                    buttonClassName="h-8 px-2.5 bg-white border-slate-300 text-[12.5px] text-slate-900"
                  />
                </div>
              </div>

              {returnLookupLoading && (
                <div className="py-4 text-center text-[12.5px] text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                  <span>Loading bill details...</span>
                </div>
              )}

              {returnLookupError && (
                <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-700 text-[12px] flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{returnLookupError}</span>
                </div>
              )}

              {/* Latest 5 Customer Bills */}
              {returnRecentBills.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-600 mb-1.5">
                    Select from Latest {returnRecentBills.length} Bills
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {returnRecentBills.map((bill) => {
                      const active = returnActiveBill?.id === bill.id;
                      return (
                        <button
                          key={bill.id}
                          type="button"
                          onClick={() => {
                            setReturnActiveBill(bill);
                            setReturnSelectedMap({});
                          }}
                          className={`p-2.5 rounded-md border text-left transition-colors cursor-pointer ${
                            active
                              ? "bg-sky-50 border-[#0284C7] ring-1 ring-[#0284C7]"
                              : "bg-white hover:bg-slate-50 border-slate-200"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-[12.5px] text-slate-900">
                              #{bill.invoiceNo}
                            </span>
                            <span className="font-bold text-[12.5px] text-[#15803D]">
                              ₹{Math.round(bill.netAmount).toLocaleString("en-IN")}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {bill.dateDisplay} • {bill.totalUnits} pcs • {bill.paymentMode}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Items inside selected Bill */}
              {returnActiveBill && (
                <div className="border border-slate-200 rounded-md overflow-hidden">
                  <div className="bg-slate-100 px-3 py-2 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <div>
                      <strong className="font-mono text-slate-900">
                        Bill #{returnActiveBill.invoiceNo}
                      </strong>{" "}
                      • {returnActiveBill.customerName} ({returnActiveBill.dateDisplay})
                    </div>
                    <span className="text-[11.5px] font-semibold text-slate-600">
                      Select one or more items to return/exchange (Net after all discounts)
                    </span>
                  </div>

                  <table className="w-full text-left border-collapse text-[12px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-700">
                        <th className="py-2 px-3 w-10 text-center">Sel</th>
                        <th className="py-2 px-3">Item</th>
                        <th className="py-2 px-3 text-center">Billed Qty</th>
                        <th className="py-2 px-3 text-center">Return Qty</th>
                        <th className="py-2 px-3 text-right">MRP</th>
                        <th className="py-2 px-3 text-right">Net / Pc</th>
                        <th className="py-2 px-3 text-right">Less Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {returnActiveBill.items.map((item) => {
                        const selQty = returnSelectedMap[item.returnLineId] ?? 0;
                        const checked = selQty > 0;
                        const deduction = Math.round(item.netUnitAmount * selQty * 100) / 100;
                        return (
                          <tr
                            key={item.returnLineId}
                            className={checked ? "bg-amber-50/60" : "bg-white"}
                          >
                            <td className="py-2 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  setReturnSelectedMap((prev) => {
                                    const next = { ...prev };
                                    if (e.target.checked) {
                                      next[item.returnLineId] = item.maxQty;
                                    } else {
                                      delete next[item.returnLineId];
                                    }
                                    return next;
                                  });
                                }}
                                className="w-4 h-4 accent-[#15803D] cursor-pointer"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <div className="font-semibold text-slate-900">
                                {item.productName}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500">
                                {item.barcodeId || "—"}
                              </div>
                            </td>
                            <td className="py-2 px-3 text-center font-medium text-slate-700">
                              {item.maxQty}
                            </td>
                            <td className="py-2 px-3 text-center">
                              <input
                                type="number"
                                min={1}
                                max={item.maxQty}
                                disabled={!checked}
                                value={checked ? selQty : item.maxQty}
                                onChange={(e) => {
                                  const q = Math.min(
                                    item.maxQty,
                                    Math.max(1, Number(e.target.value) || 1)
                                  );
                                  setReturnSelectedMap((prev) => ({
                                    ...prev,
                                    [item.returnLineId]: q,
                                  }));
                                }}
                                className="w-16 h-7 px-2 border border-slate-300 rounded text-center font-semibold disabled:opacity-40"
                              />
                            </td>
                            <td className="py-2 px-3 text-right text-slate-500">
                              ₹{item.mrp}
                            </td>
                            <td className="py-2 px-3 text-right font-semibold text-slate-800">
                              ₹{item.netUnitAmount}
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-[#B8450E]">
                              {checked ? `-₹${Math.round(deduction)}` : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="text-[12.5px] text-slate-700">
                Selected Net Deduction:{" "}
                <strong className="text-[15px] text-[#B8450E]">
                  -₹
                  {Math.round(
                    returnActiveBill
                      ? returnActiveBill.items.reduce((sum, item) => {
                          const q = returnSelectedMap[item.returnLineId] ?? 0;
                          return sum + (q > 0 ? item.netUnitAmount * q : 0);
                        }, 0)
                      : 0
                  ).toLocaleString("en-IN")}
                </strong>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowReturnModal(false)}
                  className="h-9 px-3.5 rounded-md bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[13px] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    !returnActiveBill ||
                    Object.keys(returnSelectedMap).length === 0
                  }
                  onClick={() => {
                    if (!returnActiveBill) return;
                    const chosen = returnActiveBill.items
                      .filter((item) => (returnSelectedMap[item.returnLineId] ?? 0) > 0)
                      .map((item) => {
                        const qty = returnSelectedMap[item.returnLineId];
                        return {
                          ...item,
                          qty,
                          netDeduction:
                            Math.round(item.netUnitAmount * qty * 100) / 100,
                        };
                      });
                    if (chosen.length === 0) return;
                    setReturnItems((prev) => {
                      const existingIds = new Set(prev.map((p) => p.returnLineId));
                      const merged = [...prev];
                      for (const c of chosen) {
                        if (!existingIds.has(c.returnLineId)) {
                          merged.push(c);
                        }
                      }
                      return merged;
                    });
                    setShowReturnModal(false);
                  }}
                  className="h-9 px-4 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  Apply to Bill
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Credit Confirmation Modal */}
      {showCreditConfirmModal && (
        <div className="fixed inset-0 bg-black/45 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-amber-50 px-4 py-3 flex items-center justify-between border-b border-amber-200">
              <span className="font-bold text-[14px] text-amber-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>Partial Payment / Credit Confirmation</span>
              </span>
              <button
                type="button"
                onClick={() => setShowCreditConfirmModal(false)}
                className="text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 flex flex-col gap-3 text-[13px] text-slate-700">
              <p>
                Received amount (<strong>₹{receivedNum.toLocaleString("en-IN")}</strong>) is
                less than the bill value (<strong>₹{netAmount.toLocaleString("en-IN")}</strong>).
              </p>
              <div className="bg-amber-50 border border-amber-200 rounded-md p-3 flex items-center justify-between">
                <span className="font-semibold text-amber-900">
                  Remaining Credit on This Bill:
                </span>
                <span className="text-[16px] font-extrabold text-[#B8450E]">
                  ₹{creditPending.toLocaleString("en-IN")}
                </span>
              </div>
              <p className="text-[12px] text-slate-500">
                Do you want to proceed and settle this bill with ₹
                {creditPending.toLocaleString("en-IN")} recorded as credit?
              </p>
            </div>
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreditConfirmModal(false)}
                className="h-9 px-3.5 rounded-md bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[13px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={settling}
                onClick={() => {
                  setShowCreditConfirmModal(false);
                  void handleSettleAndPrint(true);
                }}
                className="h-9 px-4 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-[13px] font-semibold cursor-pointer disabled:opacity-60"
              >
                Proceed &amp; Settle
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
