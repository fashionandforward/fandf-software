"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  collection,
  doc,
  getCountFromServer,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import {
  AlertCircle,
  Barcode,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  ShoppingCart,
} from "lucide-react";
import { getDb } from "@/lib/firebase";
import { CustomSelect } from "@/components/CustomSelect";
import {
  allocateDailySequence,
  formatBarcodeId,
  formatPurchaseId,
  getTodayDateKey,
} from "@/lib/sequence";

const PAGE_SIZE = 24;

interface LookupOption {
  id: string;
  name: string;
}

interface PurchaseRecord {
  id: string;
  purchaseId: string;
  invoiceId: string;
  vendorId: string;
  vendorName: string;
  productId: string;
  productName: string;
  brandId: string;
  brandName: string;
  size: string;
  color: string;
  quantity: number;
  purchaseAmount: number;
  perPieceValue: number;
  billingMrp: number;
  discountPercent: number;
  billingSalePrice: number;
  barcodeStart: string;
  barcodeEnd: string;
  dateKey: string;
}

const COMMON_SIZES = ["S", "M", "L", "XL", "XXL", "3XL", "28", "30", "32", "34", "36", "38", "40", "42", "Free Size"];
const COMMON_COLORS = ["White", "Black", "Navy", "Sky Blue", "Olive", "Khaki", "Charcoal", "Grey", "Maroon", "Beige", "Indigo"];

export function PurchasesWorkspace() {
  const todayDateKey = useMemo(() => getTodayDateKey(), []);

  // Dropdown options from Masters
  const [vendors, setVendors] = useState<LookupOption[]>([]);
  const [products, setProducts] = useState<LookupOption[]>([]);
  const [brands, setBrands] = useState<LookupOption[]>([]);

  // Form fields
  const [invoiceId, setInvoiceId] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [productId, setProductId] = useState("");
  const [brandId, setBrandId] = useState("");
  const [size, setSize] = useState("");
  const [color, setColor] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [purchaseAmount, setPurchaseAmount] = useState("");
  const [billingMrp, setBillingMrp] = useState("");
  const [discountType, setDiscountType] = useState<"%" | "₹">("%");
  const [discountValue, setDiscountValue] = useState("0");
  const [billingSalePrice, setBillingSalePrice] = useState("");

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Today's purchases table + pagination
  const [rows, setRows] = useState<PurchaseRecord[]>([]);
  const [todayCount, setTodayCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageCursors, setPageCursors] = useState<(QueryDocumentSnapshot<DocumentData> | null)[]>([
    null,
  ]);
  const [lastVisibleDoc, setLastVisibleDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);

  const qtyNum = Math.max(0, Number(quantity) || 0);
  const purchaseAmtNum = Math.max(0, Number(purchaseAmount) || 0);
  const perPieceValue = qtyNum > 0 ? purchaseAmtNum / qtyNum : 0;

  const handleMrpOrDiscountChange = (
    nextMrp: string,
    nextDiscount: string,
    nextType: "%" | "₹" = discountType
  ) => {
    setBillingMrp(nextMrp);
    setDiscountValue(nextDiscount);
    setDiscountType(nextType);
    const mrpVal = Number(nextMrp) || 0;
    const rawDisc = Math.max(0, Number(nextDiscount) || 0);
    if (mrpVal > 0) {
      const computed =
        nextType === "%"
          ? mrpVal - (mrpVal * Math.min(100, rawDisc)) / 100
          : Math.max(0, mrpVal - rawDisc);
      setBillingSalePrice(String(Math.round(computed * 100) / 100));
    } else {
      setBillingSalePrice("");
    }
  };

  const loadMasterOptions = useCallback(async () => {
    const db = getDb();
    if (!db) return;

    try {
      const [vSnap, pSnap, bSnap] = await Promise.all([
        getDocs(query(collection(db, "vendors"), orderBy("name", "asc"))),
        getDocs(query(collection(db, "products"), orderBy("name", "asc"))),
        getDocs(query(collection(db, "brands"), orderBy("name", "asc"))),
      ]);

      setVendors(
        vSnap.docs.map((d) => ({ id: d.id, name: String(d.data().name ?? "") }))
      );
      setProducts(
        pSnap.docs.map((d) => ({ id: d.id, name: String(d.data().name ?? "") }))
      );
      setBrands(
        bSnap.docs.map((d) => ({ id: d.id, name: String(d.data().name ?? "") }))
      );
    } catch (err) {
      console.error("Failed to load master lists:", err);
    }
  }, []);

  const fetchTodayCount = useCallback(async () => {
    const db = getDb();
    if (!db) return 0;
    const countQuery = query(
      collection(db, "purchases"),
      where("dateKey", "==", todayDateKey)
    );
    const snap = await getCountFromServer(countQuery);
    const count = snap.data().count;
    setTodayCount(count);
    return count;
  }, [todayDateKey]);

  const fetchTodayPurchases = useCallback(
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
        const colRef = collection(db, "purchases");
        let snapshot;

        try {
          const q = cursor
            ? query(
                colRef,
                where("dateKey", "==", todayDateKey),
                orderBy("createdAt", "desc"),
                startAfter(cursor),
                limit(PAGE_SIZE)
              )
            : query(
                colRef,
                where("dateKey", "==", todayDateKey),
                orderBy("createdAt", "desc"),
                limit(PAGE_SIZE)
              );
          snapshot = await getDocs(q);
        } catch {
          // Fallback if composite index (dateKey + createdAt) is not yet created
          const fallbackQ = cursor
            ? query(
                colRef,
                where("dateKey", "==", todayDateKey),
                startAfter(cursor),
                limit(PAGE_SIZE)
              )
            : query(colRef, where("dateKey", "==", todayDateKey), limit(PAGE_SIZE));
          snapshot = await getDocs(fallbackQ);
        }

        await fetchTodayCount();

        const items: PurchaseRecord[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              purchaseId: String(data.purchaseId ?? ""),
              invoiceId: String(data.invoiceId ?? ""),
              vendorId: String(data.vendorId ?? ""),
              vendorName: String(data.vendorName ?? ""),
              productId: String(data.productId ?? ""),
              productName: String(data.productName ?? ""),
              brandId: String(data.brandId ?? ""),
              brandName: String(data.brandName ?? ""),
              size: String(data.size ?? ""),
              color: String(data.color ?? ""),
              quantity: Number(data.quantity ?? 0),
              purchaseAmount: Number(data.purchaseAmount ?? 0),
              perPieceValue: Number(data.perPieceValue ?? 0),
              billingMrp: Number(data.billingMrp ?? 0),
              discountPercent: Number(data.discountPercent ?? 0),
              billingSalePrice: Number(data.billingSalePrice ?? 0),
              barcodeStart: String(data.barcodeStart ?? ""),
              barcodeEnd: String(data.barcodeEnd ?? ""),
              dateKey: String(data.dateKey ?? ""),
            };
          })
          .sort((a, b) => b.purchaseId.localeCompare(a.purchaseId));

        setErrorMsg(null);
        setRows(items);
        setPageIndex(targetPageIndex);
        setLastVisibleDoc(
          snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null
        );
      } catch (err) {
        console.error("Error fetching today's purchases:", err);
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to load today's purchases."
        );
      } finally {
        setLoading(false);
      }
    },
    [fetchTodayCount, todayDateKey]
  );

  useEffect(() => {
    const init = async () => {
      await Promise.all([loadMasterOptions(), fetchTodayPurchases(0, null)]);
    };
    void init();
  }, [loadMasterOptions, fetchTodayPurchases]);

  const handleRefresh = () => {
    setLoading(true);
    setPageCursors([null]);
    void loadMasterOptions();
    void fetchTodayPurchases(0, null);
  };

  const handleNextPage = () => {
    if (!lastVisibleDoc) return;
    setLoading(true);
    const nextIndex = pageIndex + 1;
    const updatedCursors = [...pageCursors];
    updatedCursors[nextIndex] = lastVisibleDoc;
    setPageCursors(updatedCursors);
    void fetchTodayPurchases(nextIndex, lastVisibleDoc);
  };

  const handlePrevPage = () => {
    if (pageIndex === 0) return;
    setLoading(true);
    const prevIndex = pageIndex - 1;
    const prevCursor = pageCursors[prevIndex] ?? null;
    void fetchTodayPurchases(prevIndex, prevCursor);
  };

  const handleSavePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const db = getDb();
    if (!db) {
      setErrorMsg("Firebase is not configured. Check .env.local.");
      return;
    }

    if (!invoiceId.trim()) {
      setErrorMsg("Invoice ID is required.");
      return;
    }
    if (!productId) {
      setErrorMsg("Please select a Product.");
      return;
    }
    if (!brandId) {
      setErrorMsg("Please select a Brand.");
      return;
    }
    if (qtyNum < 1 || !Number.isInteger(qtyNum)) {
      setErrorMsg("Quantity must be a whole number of at least 1.");
      return;
    }
    if (purchaseAmtNum <= 0) {
      setErrorMsg("Purchase Amount must be greater than 0.");
      return;
    }

    const mrpNum = Number(billingMrp) || 0;
    const rawDiscNum = Math.max(0, Number(discountValue) || 0);
    const discPctNum =
      discountType === "%"
        ? Math.min(100, rawDiscNum)
        : mrpNum > 0
        ? Math.round(((Math.min(mrpNum, rawDiscNum) / mrpNum) * 100) * 100) / 100
        : 0;
    const salePriceNum = Number(billingSalePrice) || 0;
    if (mrpNum <= 0 || salePriceNum <= 0) {
      setErrorMsg("Billing MRP and Billing Sale Price must be greater than 0.");
      return;
    }

    const vendorName = vendors.find((v) => v.id === vendorId)?.name ?? "Direct / Walk-in";
    const productName = products.find((p) => p.id === productId)?.name ?? "";
    const brandName = brands.find((b) => b.id === brandId)?.name ?? "";

    setSaving(true);
    try {
      // 1. Allocate daily sequence for Purchase ID and per-piece Barcode IDs
      const [purchaseSeq, barcodeSeq] = await Promise.all([
        allocateDailySequence(db, "purchase", 1, todayDateKey),
        allocateDailySequence(db, "barcode", qtyNum, todayDateKey),
      ]);

      const generatedPurchaseId = formatPurchaseId(
        purchaseSeq.dateKey,
        purchaseSeq.startSeq
      );
      const barcodeStart = formatBarcodeId(
        barcodeSeq.dateKey,
        barcodeSeq.startSeq
      );
      const barcodeEnd = formatBarcodeId(
        barcodeSeq.dateKey,
        barcodeSeq.startSeq + qtyNum - 1
      );

      // 2. Write Purchase document + Update Product stock in initial batch
      const purchaseDocRef = doc(collection(db, "purchases"));
      const productDocRef = doc(db, "products", productId);

      const headerBatch = writeBatch(db);
      headerBatch.set(purchaseDocRef, {
        purchaseId: generatedPurchaseId,
        dateKey: todayDateKey,
        invoiceId: invoiceId.trim(),
        vendorId,
        vendorName,
        productId,
        productName,
        brandId,
        brandName,
        size: size.trim() || "Free Size",
        color: color.trim() || "Standard",
        quantity: qtyNum,
        purchaseAmount: purchaseAmtNum,
        perPieceValue: Math.round(perPieceValue * 100) / 100,
        billingMrp: mrpNum,
        discountType,
        discountValue: rawDiscNum,
        discountPercent: discPctNum,
        billingSalePrice: salePriceNum,
        barcodeStart,
        barcodeEnd,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      headerBatch.update(productDocRef, {
        stock: increment(qtyNum),
        lastPurchaseRate: Math.round(perPieceValue * 100) / 100,
        lastMrp: mrpNum,
        lastSalePrice: salePriceNum,
        updatedAt: serverTimestamp(),
      });

      await headerBatch.commit();

      // 3. Batch-write unique Barcode document for each piece
      const barcodesCol = collection(db, "barcodes");
      const CHUNK_SIZE = 450;
      for (let offset = 0; offset < qtyNum; offset += CHUNK_SIZE) {
        const chunkEnd = Math.min(offset + CHUNK_SIZE, qtyNum);
        const bcBatch = writeBatch(db);

        for (let i = offset; i < chunkEnd; i++) {
          const barcodeId = formatBarcodeId(
            barcodeSeq.dateKey,
            barcodeSeq.startSeq + i
          );
          const bcRef = doc(barcodesCol);
          bcBatch.set(bcRef, {
            barcodeId,
            dateKey: todayDateKey,
            purchaseId: generatedPurchaseId,
            invoiceId: invoiceId.trim(),
            productId,
            productName,
            brandId,
            brandName,
            vendorId,
            vendorName,
            size: size.trim() || "Free Size",
            color: color.trim() || "Standard",
            costPerPiece: Math.round(perPieceValue * 100) / 100,
            mrp: mrpNum,
            discountType,
            discountValue: rawDiscNum,
            discountPercent: discPctNum,
            salePrice: salePriceNum,
            status: "available",
            createdAt: serverTimestamp(),
          });
        }
        await bcBatch.commit();
      }

      setSuccessMsg(
        `Saved Purchase ${generatedPurchaseId} (+${qtyNum} stock). Barcodes: ${barcodeStart} – ${barcodeEnd}`
      );

      // Reset item-specific fields (keep invoice & vendor for fast multi-line entry)
      setProductId("");
      setBrandId("");
      setSize("");
      setColor("");
      setQuantity("1");
      setPurchaseAmount("");
      setBillingMrp("");
      setDiscountValue("0");
      setBillingSalePrice("");

      setLoading(true);
      setPageCursors([null]);
      await fetchTodayPurchases(0, null);
    } catch (err) {
      console.error("Error saving purchase:", err);
      setErrorMsg(err instanceof Error ? err.message : "Failed to save purchase.");
    } finally {
      setSaving(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(todayCount / PAGE_SIZE));
  const hasNextPage = pageIndex + 1 < totalPages && rows.length === PAGE_SIZE;
  const hasPrevPage = pageIndex > 0;

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Burnt-Orange Sub-header Bar */}
      <div className="bg-[#B8450E] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-[#9A380B]">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2 text-[11px] text-orange-100/90">
            <span>Purchase</span>
            <span>/</span>
            <span className="font-semibold text-white">Purchases</span>
            <span className="bg-[#8C3308] text-orange-50 text-[10px] font-semibold px-2 py-0.5 rounded border border-white/15">
              Today: {todayDateKey}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[17px] font-bold tracking-tight text-white">
              Purchase Entry &amp; Today&apos;s Directory
            </h1>
            <span className="bg-white text-[#B8450E] text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-xs">
              {todayCount} today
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
        {/* Add Purchase Form Card */}
        <form
          onSubmit={handleSavePurchase}
          className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs"
        >
          <div className="bg-[#7BC0E8] px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#63AEDB]">
            <span className="text-[12px] font-bold uppercase tracking-wide text-slate-900">
              Add Purchase
            </span>
            <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-800">
              <span>Purchase ID:</span>
              <code className="bg-white/80 px-2 py-0.5 rounded font-mono text-[#B8450E]">
                {todayDateKey}XXX (Auto)
              </code>
              <span>|</span>
              <span>Barcode:</span>
              <code className="bg-white/80 px-2 py-0.5 rounded font-mono text-[#0369A1]">
                {todayDateKey}XXXXX / pc
              </code>
            </div>
          </div>

          <div className="p-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Invoice ID <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={invoiceId}
                  onChange={(e) => setInvoiceId(e.target.value)}
                  placeholder="Vendor bill / invoice no..."
                  required
                  className="w-full h-9 px-2.5 text-[13px] bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Vendor <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <CustomSelect
                  value={vendorId}
                  onChange={setVendorId}
                  searchable
                  placeholder="Direct / Select vendor..."
                  options={[
                    { value: "", label: "Direct / Walk-in (No Vendor)" },
                    ...vendors.map((v) => ({ value: v.id, label: v.name })),
                  ]}
                  buttonClassName="h-9 px-2.5 bg-white border-slate-300 text-[13px] text-slate-900 focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Product <span className="text-red-600">*</span>
                </label>
                <CustomSelect
                  value={productId}
                  onChange={setProductId}
                  searchable
                  placeholder="Select product..."
                  options={products.map((p) => ({ value: p.id, label: p.name }))}
                  buttonClassName="h-9 px-2.5 bg-white border-slate-300 text-[13px] text-slate-900 focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Brand <span className="text-red-600">*</span>
                </label>
                <CustomSelect
                  value={brandId}
                  onChange={setBrandId}
                  searchable
                  placeholder="Select brand..."
                  options={brands.map((b) => ({ value: b.id, label: b.name }))}
                  buttonClassName="h-9 px-2.5 bg-white border-slate-300 text-[13px] text-slate-900 focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Size
                </label>
                <input
                  type="text"
                  list="menswear-sizes"
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                  placeholder="e.g. M, L, XL, 32..."
                  className="w-full h-9 px-2.5 text-[13px] bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
                />
                <datalist id="menswear-sizes">
                  {COMMON_SIZES.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Color
                </label>
                <input
                  type="text"
                  list="menswear-colors"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="e.g. White, Navy, Olive..."
                  className="w-full h-9 px-2.5 text-[13px] bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0284C7]"
                />
                <datalist id="menswear-colors">
                  {COMMON_COLORS.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Quantity (pcs) <span className="text-red-600">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  required
                  className="w-full h-9 px-2.5 text-[13px] bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Purchase Amount (₹) <span className="text-red-600">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={purchaseAmount}
                  onChange={(e) => setPurchaseAmount(e.target.value)}
                  placeholder="Total purchase amount..."
                  required
                  className="w-full h-9 px-2.5 text-[13px] bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Per Piece Value (Auto)
                </label>
                <div className="w-full h-9 px-2.5 text-[13px] font-bold bg-slate-50 border border-slate-200 rounded-md text-[#0369A1] flex items-center">
                  ₹{perPieceValue.toFixed(2)}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Billing MRP (₹) <span className="text-red-600">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={billingMrp}
                  onChange={(e) =>
                    handleMrpOrDiscountChange(e.target.value, discountValue, discountType)
                  }
                  placeholder="MRP per piece..."
                  required
                  className="w-full h-9 px-2.5 text-[13px] bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Discount ({discountType})
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleMrpOrDiscountChange(billingMrp, discountValue, "%")}
                    className={`h-9 px-2.5 rounded-md text-[12px] font-bold border cursor-pointer transition-colors ${
                      discountType === "%"
                        ? "bg-[#15803D] text-white border-[#15803D]"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    %
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMrpOrDiscountChange(billingMrp, discountValue, "₹")}
                    className={`h-9 px-2.5 rounded-md text-[12px] font-bold border cursor-pointer transition-colors ${
                      discountType === "₹"
                        ? "bg-[#15803D] text-white border-[#15803D]"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    ₹
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={discountType === "%" ? 100 : undefined}
                    step="0.01"
                    value={discountValue}
                    onChange={(e) =>
                      handleMrpOrDiscountChange(billingMrp, e.target.value, discountType)
                    }
                    placeholder="0"
                    className="flex-1 min-w-0 h-9 px-2.5 text-[13px] bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Billing Sale Price (₹) <span className="text-red-600">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={billingSalePrice}
                  onChange={(e) => setBillingSalePrice(e.target.value)}
                  placeholder="Sale price..."
                  required
                  className="w-full h-9 px-2.5 text-[13px] font-semibold bg-emerald-50/40 border border-emerald-300 rounded-md text-[#15803D] focus:outline-none focus:border-[#15803D]"
                />
              </div>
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

              <button
                type="submit"
                disabled={saving}
                className="h-8 px-4 rounded-md bg-[#15803D] hover:bg-[#166534] text-white text-[12px] font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-60 ml-auto"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>{saving ? "Saving & Generating Barcodes..." : "Save Purchase & Add Stock"}</span>
              </button>
            </div>
          </div>
        </form>

        {/* Today's Purchases Table Card */}
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs flex flex-col flex-1">
          <div className="px-3.5 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
            <div className="flex items-center gap-2 text-[13px] font-bold text-slate-900">
              <Barcode className="w-4 h-4 text-[#B8450E]" />
              <span>Today&apos;s Purchases ({todayDateKey})</span>
            </div>

            <div className="flex items-center gap-4 text-[12px] text-slate-600">
              <span>
                Showing: <strong className="text-slate-900">{rows.length}</strong> /{" "}
                {PAGE_SIZE} per page
              </span>
              <span className="text-slate-300">|</span>
              <span>
                Today&apos;s Count:{" "}
                <strong className="text-[#15803D]">{todayCount}</strong>
              </span>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-auto flex flex-col">
            <table className="w-full min-w-[980px] text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#7BC0E8] border-b border-[#63AEDB] text-slate-900">
                  <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider w-10 text-center">
                    #
                  </th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap">
                    PURCHASE_ID
                  </th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap">
                    INVOICE_ID
                  </th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap">
                    VENDOR
                  </th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap">
                    PRODUCT / BRAND
                  </th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap">
                    SIZE / COLOR
                  </th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap">
                    QTY
                  </th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap">
                    PURCHASE_AMT
                  </th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap">
                    PER_PC
                  </th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap">
                    MRP / SALE
                  </th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap">
                    BARCODE_RANGE
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[12.5px] bg-white">
                {loading ? (
                  <tr>
                    <td colSpan={11} className="py-12 text-center text-slate-500">
                      <div className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                        <span>Loading today&apos;s purchases (limit {PAGE_SIZE})...</span>
                      </div>
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-12 text-center text-slate-500">
                      No purchases recorded today yet. Add a purchase above.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2 px-3 text-center text-slate-600 font-medium">
                        {pageIndex * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="py-2 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {row.purchaseId}
                      </td>
                      <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                        {row.invoiceId}
                      </td>
                      <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                        {row.vendorName || "Direct / Walk-in"}
                      </td>
                      <td className="py-2 px-3">
                        <Link
                          href={`/masters/products/${row.productId}`}
                          className="font-semibold text-[#0369A1] hover:underline inline-flex items-center gap-1 leading-tight"
                        >
                          <span>{row.productName}</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                        <div className="text-[11px] text-slate-500 leading-tight mt-0.5">
                          {row.brandName}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                        {row.size} / {row.color}
                      </td>
                      <td className="py-2 px-3 font-bold text-slate-900">
                        {row.quantity}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-800 whitespace-nowrap">
                        ₹{row.purchaseAmount.toLocaleString("en-IN")}
                      </td>
                      <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                        ₹{row.perPieceValue.toFixed(2)}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap bg-[#DCFCE7]/80">
                        <span className="text-slate-500 line-through mr-1.5">
                          ₹{row.billingMrp}
                        </span>
                        <span className="font-bold text-[#15803D]">
                          ₹{row.billingSalePrice}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {row.barcodeStart === row.barcodeEnd
                          ? row.barcodeStart
                          : `${row.barcodeStart} – ${row.barcodeEnd}`}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            <div className="flex-1 bg-[#8D949E] border-t border-slate-300 min-h-[80px]" />
          </div>

          {/* Bottom Pagination Bar */}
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
                {todayCount} today&apos;s purchases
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
