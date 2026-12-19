"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import {
  AlertCircle,
  ArrowLeft,
  Barcode,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
  RefreshCw,
  ShoppingCart,
} from "lucide-react";
import { getDb } from "@/lib/firebase";

const PAGE_SIZE = 24;

interface ProductDetailData {
  id: string;
  name: string;
  hsnCode: string;
  stock: number;
  lastPurchaseRate?: number;
  lastMrp?: number;
  lastSalePrice?: number;
}

interface BarcodeItem {
  id: string;
  barcodeId: string;
  purchaseId: string;
  invoiceId: string;
  brandName: string;
  size: string;
  color: string;
  costPerPiece: number;
  mrp: number;
  salePrice: number;
  status: string;
}

export function ProductDetailView({ productId }: { productId: string }) {
  const [activeTab, setActiveTab] = useState<"info" | "stock">("info");

  const [product, setProduct] = useState<ProductDetailData | null>(null);
  const [loadingProduct, setLoadingProduct] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Stock & Barcodes state
  const [availableCount, setAvailableCount] = useState(0);
  const [totalBarcodeCount, setTotalBarcodeCount] = useState(0);
  const [barcodes, setBarcodes] = useState<BarcodeItem[]>([]);
  const [loadingBarcodes, setLoadingBarcodes] = useState(true);

  const [pageIndex, setPageIndex] = useState(0);
  const [pageCursors, setPageCursors] = useState<(QueryDocumentSnapshot<DocumentData> | null)[]>([
    null,
  ]);
  const [lastVisibleDoc, setLastVisibleDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);

  const fetchProduct = useCallback(async () => {
    const db = getDb();
    if (!db) {
      setErrorMsg("Firebase is not configured. Check .env.local.");
      setLoadingProduct(false);
      return;
    }

    try {
      const snap = await getDoc(doc(db, "products", productId));
      if (!snap.exists()) {
        setErrorMsg("Product not found.");
        setProduct(null);
      } else {
        const d = snap.data();
        setProduct({
          id: snap.id,
          name: String(d.name ?? ""),
          hsnCode: String(d.hsnCode ?? ""),
          stock: Number(d.stock ?? 0),
          lastPurchaseRate: d.lastPurchaseRate !== undefined ? Number(d.lastPurchaseRate) : undefined,
          lastMrp: d.lastMrp !== undefined ? Number(d.lastMrp) : undefined,
          lastSalePrice: d.lastSalePrice !== undefined ? Number(d.lastSalePrice) : undefined,
        });
        setErrorMsg(null);
      }
    } catch (err) {
      console.error("Failed to fetch product:", err);
      setErrorMsg(err instanceof Error ? err.message : "Failed to load product.");
    } finally {
      setLoadingProduct(false);
    }
  }, [productId]);

  const fetchBarcodeCounts = useCallback(async () => {
    const db = getDb();
    if (!db) return;

    const colRef = collection(db, "barcodes");
    const [availSnap, totalSnap] = await Promise.all([
      getCountFromServer(
        query(colRef, where("productId", "==", productId), where("status", "==", "available"))
      ),
      getCountFromServer(query(colRef, where("productId", "==", productId))),
    ]);

    setAvailableCount(availSnap.data().count);
    setTotalBarcodeCount(totalSnap.data().count);
  }, [productId]);

  const fetchBarcodesPage = useCallback(
    async (
      targetPageIndex: number,
      cursor: QueryDocumentSnapshot<DocumentData> | null
    ) => {
      const db = getDb();
      if (!db) {
        setLoadingBarcodes(false);
        return;
      }

      try {
        const colRef = collection(db, "barcodes");
        let snapshot;

        try {
          const q = cursor
            ? query(
                colRef,
                where("productId", "==", productId),
                orderBy("createdAt", "desc"),
                startAfter(cursor),
                limit(PAGE_SIZE)
              )
            : query(
                colRef,
                where("productId", "==", productId),
                orderBy("createdAt", "desc"),
                limit(PAGE_SIZE)
              );
          snapshot = await getDocs(q);
        } catch {
          const fallbackQ = cursor
            ? query(
                colRef,
                where("productId", "==", productId),
                startAfter(cursor),
                limit(PAGE_SIZE)
              )
            : query(colRef, where("productId", "==", productId), limit(PAGE_SIZE));
          snapshot = await getDocs(fallbackQ);
        }

        await fetchBarcodeCounts();

        const items: BarcodeItem[] = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              barcodeId: String(data.barcodeId ?? ""),
              purchaseId: String(data.purchaseId ?? ""),
              invoiceId: String(data.invoiceId ?? ""),
              brandName: String(data.brandName ?? ""),
              size: String(data.size ?? ""),
              color: String(data.color ?? ""),
              costPerPiece: Number(data.costPerPiece ?? 0),
              mrp: Number(data.mrp ?? 0),
              salePrice: Number(data.salePrice ?? 0),
              status: String(data.status ?? "available"),
            };
          })
          .sort((a, b) => b.barcodeId.localeCompare(a.barcodeId));

        setBarcodes(items);
        setPageIndex(targetPageIndex);
        setLastVisibleDoc(
          snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null
        );
      } catch (err) {
        console.error("Failed to load barcodes:", err);
      } finally {
        setLoadingBarcodes(false);
      }
    },
    [fetchBarcodeCounts, productId]
  );

  useEffect(() => {
    const init = async () => {
      await Promise.all([fetchProduct(), fetchBarcodesPage(0, null)]);
    };
    void init();
  }, [fetchProduct, fetchBarcodesPage]);

  const handleRefresh = () => {
    setLoadingProduct(true);
    setLoadingBarcodes(true);
    setPageCursors([null]);
    void fetchProduct();
    void fetchBarcodesPage(0, null);
  };

  const handleNextPage = () => {
    if (!lastVisibleDoc) return;
    setLoadingBarcodes(true);
    const nextIndex = pageIndex + 1;
    const updated = [...pageCursors];
    updated[nextIndex] = lastVisibleDoc;
    setPageCursors(updated);
    void fetchBarcodesPage(nextIndex, lastVisibleDoc);
  };

  const handlePrevPage = () => {
    if (pageIndex === 0) return;
    setLoadingBarcodes(true);
    const prevIndex = pageIndex - 1;
    void fetchBarcodesPage(prevIndex, pageCursors[prevIndex] ?? null);
  };

  const totalPages = Math.max(1, Math.ceil(totalBarcodeCount / PAGE_SIZE));
  const hasNextPage = pageIndex + 1 < totalPages && barcodes.length === PAGE_SIZE;
  const hasPrevPage = pageIndex > 0;
  const soldCount = Math.max(0, totalBarcodeCount - availableCount);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Burnt-Orange Sub-header Bar */}
      <div className="bg-[#B8450E] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-[#9A380B]">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2 text-[11px] text-orange-100/90">
            <Link href="/masters/products" className="hover:underline">
              Masters
            </Link>
            <span>/</span>
            <Link href="/masters/products" className="hover:underline">
              Product Master
            </Link>
            <span>/</span>
            <span className="font-semibold text-white">
              {product?.name ?? "Product Details"}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[17px] font-bold tracking-tight text-white">
              {loadingProduct ? "Loading Product..." : product?.name ?? "Product Not Found"}
            </h1>
            {product && (
              <>
                <span className="bg-[#8C3308] text-orange-50 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border border-white/15">
                  HSN: {product.hsnCode || "—"}
                </span>
                <span className="bg-white text-[#15803D] text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-xs">
                  Available Stock: {availableCount} pcs
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/masters/products"
            className="bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-semibold px-3 py-1.5 rounded-md flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-600" />
            <span>Back to Products</span>
          </Link>

          <button
            type="button"
            onClick={handleRefresh}
            className="bg-white hover:bg-slate-50 text-slate-800 text-[12px] font-semibold px-3 py-1.5 rounded-md flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-slate-600 ${
                loadingProduct || loadingBarcodes ? "animate-spin" : ""
              }`}
            />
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

      {/* Tabs Strip */}
      <div className="bg-white border-b border-slate-200 px-4 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("info")}
          className={`px-3.5 py-2.5 text-[13px] font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            activeTab === "info"
              ? "border-[#B8450E] text-[#B8450E]"
              : "border-transparent text-slate-600 hover:text-slate-900"
          }`}
        >
          <Info className="w-4 h-4" />
          <span>Info</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("stock")}
          className={`px-3.5 py-2.5 text-[13px] font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            activeTab === "stock"
              ? "border-[#B8450E] text-[#B8450E]"
              : "border-transparent text-slate-600 hover:text-slate-900"
          }`}
        >
          <Boxes className="w-4 h-4" />
          <span>Stock</span>
          <span className="bg-emerald-50 text-[#15803D] border border-emerald-200 text-[11px] font-bold px-2 py-0.2 rounded-full">
            {availableCount}
          </span>
        </button>
      </div>

      {/* Tab Content */}
      <div className="flex-1 p-4 flex flex-col gap-3">
        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-md text-[13px] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {activeTab === "info" && product && (
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs">
            <div className="bg-[#7BC0E8] px-4 py-2 border-b border-[#63AEDB] flex items-center justify-between">
              <span className="text-[12px] font-bold uppercase tracking-wide text-slate-900">
                Product Information
              </span>
              <span className="text-[11px] font-mono text-slate-800">
                ID: {product.id}
              </span>
            </div>

            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-[13px]">
              <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Product Name
                </div>
                <div className="text-[15px] font-bold text-slate-900">{product.name}</div>
              </div>

              <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  HSN Code
                </div>
                <div className="text-[15px] font-bold font-mono text-slate-900">
                  {product.hsnCode || "—"}
                </div>
              </div>

              <div className="p-3 rounded-md bg-emerald-50/70 border border-emerald-200">
                <div className="text-[11px] font-semibold uppercase text-emerald-700 mb-1">
                  Total Available Stock
                </div>
                <div className="text-[15px] font-bold text-[#15803D]">
                  {availableCount} pcs
                </div>
              </div>

              <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Last Purchase Rate / Pc
                </div>
                <div className="text-[14px] font-semibold text-slate-800">
                  {product.lastPurchaseRate !== undefined
                    ? `₹${product.lastPurchaseRate.toFixed(2)}`
                    : "—"}
                </div>
              </div>

              <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Last Billing MRP
                </div>
                <div className="text-[14px] font-semibold text-slate-800">
                  {product.lastMrp !== undefined ? `₹${product.lastMrp}` : "—"}
                </div>
              </div>

              <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold uppercase text-slate-500 mb-1">
                  Last Billing Sale Price
                </div>
                <div className="text-[14px] font-semibold text-[#15803D]">
                  {product.lastSalePrice !== undefined ? `₹${product.lastSalePrice}` : "—"}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "stock" && (
          <div className="flex flex-col gap-3 flex-1">
            {/* Available Stock Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-white border border-emerald-200 rounded-md p-3.5 shadow-2xs">
                <div className="text-[11px] font-bold uppercase text-emerald-700">
                  Total Available Stock
                </div>
                <div className="text-[22px] font-bold text-[#15803D] mt-0.5">
                  {availableCount} pcs
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-md p-3.5 shadow-2xs">
                <div className="text-[11px] font-bold uppercase text-slate-500">
                  Sold Pieces
                </div>
                <div className="text-[22px] font-bold text-slate-800 mt-0.5">
                  {soldCount} pcs
                </div>
              </div>

              <div className="bg-white border border-sky-200 rounded-md p-3.5 shadow-2xs">
                <div className="text-[11px] font-bold uppercase text-[#0369A1]">
                  Total Barcodes Generated
                </div>
                <div className="text-[22px] font-bold text-slate-900 mt-0.5">
                  {totalBarcodeCount}
                </div>
              </div>
            </div>

            {/* Barcode IDs Table */}
            <div className="bg-white border border-slate-200 rounded-md overflow-hidden shadow-2xs flex flex-col flex-1">
              <div className="px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between bg-white">
                <div className="flex items-center gap-2 text-[13px] font-bold text-slate-900">
                  <Barcode className="w-4 h-4 text-[#B8450E]" />
                  <span>Barcode IDs</span>
                </div>
                <span className="text-[12px] text-slate-600">
                  Total Barcodes:{" "}
                  <strong className="text-[#15803D]">{totalBarcodeCount}</strong>
                </span>
              </div>

              <div className="flex-1 min-h-0 overflow-auto flex flex-col">
                <table className="w-full min-w-[840px] text-left border-collapse">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-[#7BC0E8] border-b border-[#63AEDB] text-slate-900">
                      <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider w-10 text-center">
                        #
                      </th>
                      <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider">
                        BARCODE_ID
                      </th>
                      <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider">
                        PURCHASE_ID
                      </th>
                      <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider">
                        INVOICE_ID
                      </th>
                      <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider">
                        BRAND
                      </th>
                      <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider">
                        SIZE / COLOR
                      </th>
                      <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider">
                        COST_PC
                      </th>
                      <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider">
                        MRP
                      </th>
                      <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider">
                        SALE_PRICE
                      </th>
                      <th className="py-2 px-3 text-[11px] font-bold uppercase tracking-wider">
                        STATUS
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-[12.5px] bg-white">
                    {loadingBarcodes ? (
                      <tr>
                        <td colSpan={10} className="py-12 text-center text-slate-500">
                          <div className="inline-flex items-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                            <span>Loading barcodes...</span>
                          </div>
                        </td>
                      </tr>
                    ) : barcodes.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-12 text-center text-slate-500">
                          No stock barcodes found for this product yet. Add a purchase to generate barcodes.
                        </td>
                      </tr>
                    ) : (
                      barcodes.map((bc, idx) => (
                        <tr key={bc.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-2 px-3 text-center text-slate-600 font-medium">
                            {pageIndex * PAGE_SIZE + idx + 1}
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-slate-900">
                            {bc.barcodeId}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-700">
                            {bc.purchaseId}
                          </td>
                          <td className="py-2 px-3 text-slate-700">{bc.invoiceId}</td>
                          <td className="py-2 px-3 text-slate-700">{bc.brandName}</td>
                          <td className="py-2 px-3 text-slate-700">
                            {bc.size} / {bc.color}
                          </td>
                          <td className="py-2 px-3 text-slate-600">
                            ₹{bc.costPerPiece.toFixed(2)}
                          </td>
                          <td className="py-2 px-3 text-slate-600">₹{bc.mrp}</td>
                          <td className="py-2 px-3 bg-[#DCFCE7]/80 font-bold text-[#15803D]">
                            ₹{bc.salePrice}
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                bc.status === "available"
                                  ? "bg-emerald-50 text-[#15803D] border border-emerald-200"
                                  : "bg-slate-100 text-slate-600 border border-slate-200"
                              }`}
                            >
                              {bc.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                <div className="flex-1 bg-[#8D949E] border-t border-slate-300 min-h-[80px]" />
              </div>

              {/* Pagination */}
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
                    {totalBarcodeCount} total barcodes
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrevPage}
                    disabled={!hasPrevPage || loadingBarcodes}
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
                    disabled={!hasNextPage || loadingBarcodes}
                    className="h-7 px-2.5 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
