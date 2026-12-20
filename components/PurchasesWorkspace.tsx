"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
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
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import {
  AlertCircle,
  Barcode,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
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
import { CustomSelect } from "@/components/CustomSelect";
import { CustomDatePicker } from "@/components/CustomDatePicker";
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
  discountType: "%" | "₹";
  discountValue: number;
  discountPercent: number;
  billingSalePrice: number;
  barcodeStart: string;
  barcodeEnd: string;
  dateKey: string;
}

const COMMON_SIZES = ["S", "M", "L", "XL", "XXL", "3XL", "28", "30", "32", "34", "36", "38", "40", "42", "Free Size"];
const COMMON_COLORS = ["White", "Black", "Navy", "Sky Blue", "Olive", "Khaki", "Charcoal", "Grey", "Maroon", "Beige", "Indigo"];

function isoToDateKey(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [y, m, d] = iso.split("-");
  return `${d}${m}${y}`;
}

function formatDateKeyDisplay(dateKey: string): string {
  if (!dateKey || dateKey.length !== 8) return dateKey || "—";
  return `${dateKey.slice(0, 2)}/${dateKey.slice(2, 4)}/${dateKey.slice(4, 8)}`;
}

export function PurchasesWorkspace() {
  const todayDateKey = useMemo(() => getTodayDateKey(), []);
  const todayIso = useMemo(() => {
    return `${todayDateKey.slice(4, 8)}-${todayDateKey.slice(2, 4)}-${todayDateKey.slice(0, 2)}`;
  }, [todayDateKey]);

  const [isAdmin, setIsAdmin] = useState(false);

  // Dropdown options from Masters
  const [vendors, setVendors] = useState<LookupOption[]>([]);
  const [products, setProducts] = useState<LookupOption[]>([]);
  const [brands, setBrands] = useState<LookupOption[]>([]);

  // Form fields
  const [editingPurchase, setEditingPurchase] = useState<PurchaseRecord | null>(null);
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
  const [deleteTarget, setDeleteTarget] = useState<PurchaseRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filters: All Time by default, Product selector, Search Invoice ID
  const [searchTerm, setSearchTerm] = useState("");
  const [filterProductId, setFilterProductId] = useState("");
  const [dateFilter, setDateFilter] = useState<"ALL" | "TODAY" | "CUSTOM">("ALL");
  const [customDateIso, setCustomDateIso] = useState(todayIso);

  // Purchases table + pagination
  const [rows, setRows] = useState<PurchaseRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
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

  const buildFilterConstraints = useCallback((): QueryConstraint[] => {
    const constraints: QueryConstraint[] = [];
    if (dateFilter === "TODAY") {
      constraints.push(where("dateKey", "==", todayDateKey));
    } else if (dateFilter === "CUSTOM") {
      const dk = isoToDateKey(customDateIso);
      if (dk) {
        constraints.push(where("dateKey", "==", dk));
      }
    }
    if (filterProductId) {
      constraints.push(where("productId", "==", filterProductId));
    }
    return constraints;
  }, [customDateIso, dateFilter, filterProductId, todayDateKey]);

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

  const fetchPurchasesCount = useCallback(async () => {
    const db = getDb();
    if (!db) return 0;
    const constraints = buildFilterConstraints();
    const colRef = collection(db, "purchases");
    const countQuery = constraints.length > 0 ? query(colRef, ...constraints) : colRef;
    const snap = await getCountFromServer(countQuery);
    const count = snap.data().count;
    setTotalCount(count);
    return count;
  }, [buildFilterConstraints]);

  const fetchPurchases = useCallback(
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
        const constraints = buildFilterConstraints();
        let snapshot;

        try {
          const q = cursor
            ? query(
                colRef,
                ...constraints,
                orderBy("createdAt", "desc"),
                startAfter(cursor),
                limit(PAGE_SIZE)
              )
            : query(
                colRef,
                ...constraints,
                orderBy("createdAt", "desc"),
                limit(PAGE_SIZE)
              );
          snapshot = await getDocs(q);
        } catch {
          const fallbackQ = cursor
            ? query(colRef, ...constraints, startAfter(cursor), limit(PAGE_SIZE))
            : query(colRef, ...constraints, limit(PAGE_SIZE));
          snapshot = await getDocs(fallbackQ);
        }

        await fetchPurchasesCount();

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
              discountType: (data.discountType === "₹" ? "₹" : "%") as "%" | "₹",
              discountValue: Number(
                data.discountValue ?? data.discountPercent ?? 0
              ),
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
        console.error("Error fetching purchases:", err);
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to load purchases."
        );
      } finally {
        setLoading(false);
      }
    },
    [buildFilterConstraints, fetchPurchasesCount]
  );

  useEffect(() => {
    const init = async () => {
      try {
        const authRes = await fetch("/api/auth/me").then((r) => r.json());
        setIsAdmin((authRes as { user?: { role?: string } })?.user?.role === "admin");
      } catch {
        setIsAdmin(false);
      }
      await Promise.all([loadMasterOptions(), fetchPurchases(0, null)]);
    };
    void init();
  }, [loadMasterOptions, fetchPurchases]);

  const handleRefresh = () => {
    setLoading(true);
    setPageCursors([null]);
    void loadMasterOptions();
    void fetchPurchases(0, null);
  };

  const handleNextPage = () => {
    if (!lastVisibleDoc) return;
    setLoading(true);
    const nextIndex = pageIndex + 1;
    const updatedCursors = [...pageCursors];
    updatedCursors[nextIndex] = lastVisibleDoc;
    setPageCursors(updatedCursors);
    void fetchPurchases(nextIndex, lastVisibleDoc);
  };

  const handlePrevPage = () => {
    if (pageIndex === 0) return;
    setLoading(true);
    const prevIndex = pageIndex - 1;
    const prevCursor = pageCursors[prevIndex] ?? null;
    void fetchPurchases(prevIndex, prevCursor);
  };

  const resetFormFields = () => {
    setEditingPurchase(null);
    setProductId("");
    setBrandId("");
    setSize("");
    setColor("");
    setQuantity("1");
    setPurchaseAmount("");
    setBillingMrp("");
    setDiscountType("%");
    setDiscountValue("0");
    setBillingSalePrice("");
  };

  const handleEditPurchase = (row: PurchaseRecord) => {
    setEditingPurchase(row);
    setInvoiceId(row.invoiceId);
    setVendorId(row.vendorId);
    setProductId(row.productId);
    setBrandId(row.brandId);
    setSize(row.size);
    setColor(row.color);
    setQuantity(String(row.quantity));
    setPurchaseAmount(String(row.purchaseAmount));
    setBillingMrp(String(row.billingMrp));
    setDiscountType(row.discountType);
    setDiscountValue(String(row.discountValue));
    setBillingSalePrice(String(row.billingSalePrice));
    setErrorMsg(null);
    setSuccessMsg(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleConfirmDeletePurchase = async () => {
    if (!isAdmin || !deleteTarget) return;
    const db = getDb();
    if (!db) return;

    const target = deleteTarget;
    setDeleting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, "purchases", target.id));

      if (target.productId && target.quantity > 0) {
        const prodRef = doc(db, "products", target.productId);
        const prodSnap = await getDoc(prodRef);
        if (prodSnap.exists()) {
          batch.update(prodRef, {
            stock: increment(-target.quantity),
            updatedAt: serverTimestamp(),
          });
        }
      }

      const bcSnap = await getDocs(
        query(
          collection(db, "barcodes"),
          where("purchaseId", "==", target.purchaseId),
          where("status", "==", "available")
        )
      );
      if (!bcSnap.empty) {
        for (const d of bcSnap.docs.slice(0, 400)) {
          batch.delete(d.ref);
        }
      }

      await batch.commit();

      if (editingPurchase?.id === target.id) {
        resetFormFields();
      }
      setDeleteTarget(null);
      setTotalCount((prev) => Math.max(0, prev - 1));
      setSuccessMsg(`Deleted Purchase #${target.purchaseId} and updated product stock.`);
      setLoading(true);
      await fetchPurchases(pageIndex, pageCursors[pageIndex] ?? null);
    } catch (err) {
      console.error("Failed to delete purchase:", err);
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete purchase.");
    } finally {
      setDeleting(false);
    }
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
      if (editingPurchase && isAdmin) {
        const updateBatch = writeBatch(db);
        const purchaseRef = doc(db, "purchases", editingPurchase.id);
        let nextBarcodeEnd = editingPurchase.barcodeEnd;

        // 1. Sync products.stock safely (with exists() checks)
        if (editingPurchase.productId === productId) {
          const delta = qtyNum - editingPurchase.quantity;
          const prodRef = doc(db, "products", productId);
          const prodSnap = await getDoc(prodRef);
          if (prodSnap.exists()) {
            updateBatch.update(prodRef, {
              ...(delta !== 0 ? { stock: increment(delta) } : {}),
              lastPurchaseRate: Math.round(perPieceValue * 100) / 100,
              lastMrp: mrpNum,
              lastSalePrice: salePriceNum,
              updatedAt: serverTimestamp(),
            });
          }
        } else {
          if (editingPurchase.productId && editingPurchase.quantity > 0) {
            const oldProdRef = doc(db, "products", editingPurchase.productId);
            const oldProdSnap = await getDoc(oldProdRef);
            if (oldProdSnap.exists()) {
              updateBatch.update(oldProdRef, {
                stock: increment(-editingPurchase.quantity),
                updatedAt: serverTimestamp(),
              });
            }
          }
          const newProdRef = doc(db, "products", productId);
          const newProdSnap = await getDoc(newProdRef);
          if (newProdSnap.exists()) {
            updateBatch.update(newProdRef, {
              stock: increment(qtyNum),
              lastPurchaseRate: Math.round(perPieceValue * 100) / 100,
              lastMrp: mrpNum,
              lastSalePrice: salePriceNum,
              updatedAt: serverTimestamp(),
            });
          }
        }

        // 2. Sync available barcodes for this purchase
        const availSnap = await getDocs(
          query(
            collection(db, "barcodes"),
            where("purchaseId", "==", editingPurchase.purchaseId),
            where("status", "==", "available")
          )
        );
        const availDocs = [...availSnap.docs].sort((a, b) =>
          String(a.data().barcodeId ?? "").localeCompare(String(b.data().barcodeId ?? ""))
        );

        const qtyDelta = qtyNum - editingPurchase.quantity;
        const docsToDelete =
          qtyDelta < 0 ? availDocs.slice(Math.max(0, availDocs.length + qtyDelta)) : [];
        const deleteIds = new Set(docsToDelete.map((d) => d.id));

        for (const d of docsToDelete) {
          updateBatch.delete(d.ref);
        }

        for (const d of availDocs) {
          if (deleteIds.has(d.id)) continue;
          updateBatch.update(d.ref, {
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
          });
        }

        if (qtyDelta > 0) {
          const extraSeq = await allocateDailySequence(
            db,
            "barcode",
            qtyDelta,
            editingPurchase.dateKey || todayDateKey
          );
          const barcodesCol = collection(db, "barcodes");
          for (let i = 0; i < qtyDelta; i++) {
            const barcodeId = formatBarcodeId(
              extraSeq.dateKey,
              extraSeq.startSeq + i
            );
            nextBarcodeEnd = barcodeId;
            updateBatch.set(doc(barcodesCol), {
              barcodeId,
              dateKey: editingPurchase.dateKey || todayDateKey,
              purchaseId: editingPurchase.purchaseId,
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
        }

        updateBatch.update(purchaseRef, {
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
          barcodeEnd: nextBarcodeEnd,
          updatedAt: serverTimestamp(),
        });

        await updateBatch.commit();
        setSuccessMsg(
          `Updated Purchase #${editingPurchase.purchaseId} and synced stock & barcodes.`
        );
        resetFormFields();
        setLoading(true);
        await fetchPurchases(pageIndex, pageCursors[pageIndex] ?? null);
        return;
      }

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

      resetFormFields();
      setLoading(true);
      setPageCursors([null]);
      await fetchPurchases(0, null);
    } catch (err) {
      console.error("Error saving purchase:", err);
      setErrorMsg(err instanceof Error ? err.message : "Failed to save purchase.");
    } finally {
      setSaving(false);
    }
  };

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.invoiceId.toLowerCase().includes(q) ||
        r.purchaseId.toLowerCase().includes(q) ||
        r.productName.toLowerCase().includes(q) ||
        r.vendorName.toLowerCase().includes(q) ||
        r.brandName.toLowerCase().includes(q)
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
            <span>Purchase</span>
            <span>/</span>
            <span className="font-semibold text-white">Purchases</span>
            <span className="bg-[#8C3308] text-orange-50 text-[10px] font-semibold px-2 py-0.5 rounded border border-white/15">
              {dateFilter === "ALL"
                ? "All Time"
                : dateFilter === "TODAY"
                ? `Today: ${todayDateKey}`
                : formatDateKeyDisplay(isoToDateKey(customDateIso))}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[17px] font-bold tracking-tight text-white">
              Purchase Entry &amp; Directory
            </h1>
            <span className="bg-white text-[#B8450E] text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-xs">
              {totalCount} purchases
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
        {/* Add / Edit Purchase Form Card */}
        <form
          onSubmit={handleSavePurchase}
          className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs"
        >
          <div className="bg-[#7BC0E8] px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#63AEDB]">
            <span className="text-[12px] font-bold uppercase tracking-wide text-slate-900">
              {editingPurchase
                ? `Edit Purchase #${editingPurchase.purchaseId}`
                : "Add Purchase"}
            </span>
            <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-800">
              <span>Purchase ID:</span>
              <code className="bg-white/80 px-2 py-0.5 rounded font-mono text-[#B8450E]">
                {editingPurchase
                  ? editingPurchase.purchaseId
                  : `${todayDateKey}XXX (Auto)`}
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

              <div className="flex items-center gap-2 ml-auto">
                {editingPurchase && (
                  <button
                    type="button"
                    onClick={resetFormFields}
                    className="h-8 px-3 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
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
                      : editingPurchase
                      ? "Update Purchase"
                      : "Save Purchase & Add Stock"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </form>

        {/* Purchases Table Card */}
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs flex flex-col flex-1 min-h-0">
          {/* Filter Bar: Invoice Search, Product Selector, Date Filter */}
          <div className="px-3.5 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              <div className="flex items-center gap-1.5 text-[13px] font-bold text-slate-900 mr-1">
                <Barcode className="w-4 h-4 text-[#B8450E]" />
                <span>Purchases</span>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search Invoice ID, Purchase ID..."
                  className="w-full h-8 pl-8 pr-3 text-[12px] bg-slate-50 border border-slate-200 rounded-md text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#0284C7]"
                />
              </div>

              <CustomSelect
                value={filterProductId}
                onChange={(val) => {
                  setLoading(true);
                  setPageCursors([null]);
                  setFilterProductId(val);
                }}
                searchable
                placeholder="All Products"
                className="w-full sm:w-52"
                buttonClassName="h-8 px-2.5 bg-white border-slate-200 text-[12px] font-medium text-slate-800"
                options={[
                  { value: "", label: "All Products" },
                  ...products.map((p) => ({ value: p.id, label: p.name })),
                ]}
              />

              <CustomSelect
                value={dateFilter}
                onChange={(val) => {
                  setLoading(true);
                  setPageCursors([null]);
                  setDateFilter(val as "ALL" | "TODAY" | "CUSTOM");
                }}
                className="w-full sm:w-36"
                buttonClassName="h-8 px-2.5 bg-white border-slate-200 text-[12px] font-medium text-slate-800"
                options={[
                  { value: "ALL", label: "All Time" },
                  { value: "TODAY", label: "Today" },
                  { value: "CUSTOM", label: "Select Date" },
                ]}
              />

              {dateFilter === "CUSTOM" && (
                <CustomDatePicker
                  value={customDateIso}
                  onChange={(iso) => {
                    setLoading(true);
                    setPageCursors([null]);
                    setCustomDateIso(iso || todayIso);
                  }}
                  className="w-full sm:w-40"
                  buttonClassName="h-8 px-2.5 bg-white border-slate-200 text-[12px] text-slate-800"
                />
              )}
            </div>

            <div className="flex items-center gap-4 text-[12px] text-slate-600">
              <span>
                Showing: <strong className="text-slate-900">{filteredRows.length}</strong> /{" "}
                {PAGE_SIZE} per page
              </span>
              <span className="text-slate-300">|</span>
              <span>
                Total Purchases:{" "}
                <strong className="text-[#15803D]">{totalCount}</strong>
              </span>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-auto flex flex-col">
            <table className="w-full min-w-[1020px] text-left border-collapse">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#7BC0E8] border-b border-[#63AEDB] text-slate-900">
                  <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider w-10 text-center">
                    #
                  </th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap">
                    PURCHASE_ID
                  </th>
                  <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider whitespace-nowrap">
                    DATE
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
                  {isAdmin && (
                    <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider text-right w-24">
                      ACTIONS
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-[12.5px] bg-white">
                {loading ? (
                  <tr>
                    <td colSpan={isAdmin ? 13 : 12} className="py-12 text-center text-slate-500">
                      <div className="inline-flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                        <span>Loading purchases (limit {PAGE_SIZE})...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 13 : 12} className="py-12 text-center text-slate-500">
                      No purchases found for the selected filter.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2 px-3 text-center text-slate-600 font-medium">
                        {pageIndex * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="py-2 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {row.purchaseId}
                      </td>
                      <td className="py-2 px-3 text-slate-600 whitespace-nowrap font-mono text-[11.5px]">
                        {formatDateKeyDisplay(row.dateKey)}
                      </td>
                      <td className="py-2 px-3 text-slate-700 whitespace-nowrap font-medium">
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
                      {isAdmin && (
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleEditPurchase(row)}
                              title="Edit Purchase"
                              className="p-1.5 rounded-md bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[#0284C7] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(row)}
                              title="Delete Purchase"
                              className="p-1.5 rounded-md bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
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
                {totalCount} total purchases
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

      {/* Custom Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/45 z-[9999] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-[#B8450E] text-white px-4 py-2.5 flex items-center justify-between">
              <span className="font-bold text-[13.5px]">Confirm Delete Purchase</span>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="text-orange-100 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 text-[13px] text-slate-700 flex flex-col gap-3">
              <p>
                Are you sure you want to delete Purchase{" "}
                <strong className="font-mono text-slate-900">
                  #{deleteTarget.purchaseId}
                </strong>
                ?
              </p>
              <div className="p-3 rounded bg-slate-50 border border-slate-200 text-[12px] flex flex-col gap-1">
                <div>
                  <span className="text-slate-500">Invoice ID:</span>{" "}
                  <strong className="text-slate-900">{deleteTarget.invoiceId}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Product:</span>{" "}
                  <strong className="text-slate-900">{deleteTarget.productName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Quantity / Amount:</span>{" "}
                  <strong className="text-slate-900">
                    {deleteTarget.quantity} pcs (₹
                    {deleteTarget.purchaseAmount.toLocaleString("en-IN")})
                  </strong>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className="h-8 px-3.5 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleConfirmDeletePurchase()}
                  className="h-8 px-4 rounded-md bg-red-600 hover:bg-red-700 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {deleting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>{deleting ? "Deleting..." : "Delete Purchase"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
