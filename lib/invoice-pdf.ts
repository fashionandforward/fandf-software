import { jsPDF } from "jspdf";
import {
  DEFAULT_BUSINESS_SETTINGS,
  type BusinessSettings,
} from "@/lib/business-settings";

export interface InvoiceLine {
  barcodeId: string;
  productName: string;
  subTitle?: string;
  qty: number;
  mrp: number;
  rate: number;
  discPercent: number;
  addDis: number;
}

export interface InvoiceData {
  invoiceNo: string;
  dateText: string;
  customerName: string;
  customerPhone: string;
  paymentMode: string;
  subTotal: number;
  totalDiscount: number;
  roundOff: number;
  netAmount: number;
  totalUnits: number;
  notes?: string;
  lines: InvoiceLine[];
}

export interface PdfDownloadOptions {
  settings?: BusinessSettings;
  logoDataUrl?: string | null;
}

function calcLineNet(line: InvoiceLine): number {
  const gross = line.rate * line.qty;
  const disc = (gross * (line.discPercent || 0)) / 100 + (line.addDis || 0);
  return Math.max(0, Math.round(gross - disc));
}

function numberToIndianWords(num: number): string {
  const n = Math.round(Math.abs(num));
  if (n === 0) return "Zero";

  const ones = [
    "",
    "One",
    "Two",
    "Three",
    "Four",
    "Five",
    "Six",
    "Seven",
    "Eight",
    "Nine",
    "Ten",
    "Eleven",
    "Twelve",
    "Thirteen",
    "Fourteen",
    "Fifteen",
    "Sixteen",
    "Seventeen",
    "Eighteen",
    "Nineteen",
  ];
  const tens = [
    "",
    "",
    "Twenty",
    "Thirty",
    "Forty",
    "Fifty",
    "Sixty",
    "Seventy",
    "Eighty",
    "Ninety",
  ];

  const twoDigits = (v: number): string => {
    if (v < 20) return ones[v];
    return `${tens[Math.floor(v / 10)]}${v % 10 ? " " + ones[v % 10] : ""}`;
  };

  const threeDigits = (v: number): string => {
    const h = Math.floor(v / 100);
    const rem = v % 100;
    return `${h ? ones[h] + " Hundred" : ""}${h && rem ? " " : ""}${
      rem ? twoDigits(rem) : ""
    }`;
  };

  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;

  const parts: string[] = [];
  if (crore) parts.push(`${twoDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (rest) parts.push(threeDigits(rest));

  return `Rupees ${parts.join(" ")} Only`;
}

/**
 * Reliable cross-platform PDF download for iOS (Safari & WhatsApp WebView),
 * macOS, Android, and Windows.
 */
function triggerPdfDownload(doc: jsPDF, filename: string) {
  const blob = doc.output("blob");
  const isIOS =
    typeof navigator !== "undefined" &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

  if (isIOS) {
    // 1. Try native iOS Share Sheet with PDF File (best UX on iOS Safari & WKWebView)
    try {
      const file = new File([blob], filename, { type: "application/pdf" });
      if (
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        void navigator
          .share({ files: [file], title: filename })
          .catch((err: unknown) => {
            if (err instanceof Error && err.name === "AbortError") return;
            const fallbackUrl = URL.createObjectURL(blob);
            window.location.assign(fallbackUrl);
          });
        return;
      }
    } catch {
      // Fall through to QuickLook URL navigation
    }

    // 2. Fallback for iOS browsers without Web Share File support: open PDF in viewer
    const blobUrl = URL.createObjectURL(blob);
    const opened = window.open(blobUrl, "_blank");
    if (!opened) {
      window.location.assign(blobUrl);
    }
    setTimeout(() => {
      URL.revokeObjectURL(blobUrl);
    }, 60000);
    return;
  }

  // Android, Windows, macOS Desktop
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = filename;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 60000);
}

export function downloadA4InvoicePdf(
  invoice: InvoiceData,
  options: PdfDownloadOptions = {}
) {
  const settings = options.settings ?? DEFAULT_BUSINESS_SETTINGS;
  const logoDataUrl = options.logoDataUrl ?? null;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  // Top Accent Bar
  doc.setFillColor(184, 69, 14); // #B8450E
  doc.rect(0, 0, pageWidth, 3.5, "F");

  // Header Left: Logo + Business Info
  let textStartX = margin;
  if (settings.a4ShowLogo && logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, margin, y, 22, 16, undefined, "FAST");
      textStartX = margin + 26;
    } catch {
      textStartX = margin;
    }
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(settings.businessName || "FASHION & FORWARD", textStartX, y + 5);

  let leftY = y + 9.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);

  if (settings.tagline) {
    doc.text(settings.tagline, textStartX, leftY);
    leftY += 4;
  }

  const addrParts = [
    settings.address,
    settings.city,
    settings.state,
    settings.pincode,
  ].filter(Boolean);
  if (addrParts.length > 0) {
    const addrLines = doc.splitTextToSize(addrParts.join(", "), 88) as string[];
    doc.text(addrLines, textStartX, leftY);
    leftY += addrLines.length * 3.8;
  }

  const contactParts = [
    settings.phone ? `Ph: ${settings.phone}` : "",
    settings.email ? settings.email : "",
  ].filter(Boolean);
  if (contactParts.length > 0) {
    doc.text(contactParts.join("  |  "), textStartX, leftY);
    leftY += 4;
  }

  if (settings.gstin) {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text(`GSTIN: ${settings.gstin.toUpperCase()}`, textStartX, leftY);
    leftY += 4;
  }

  // Header Right: Invoice Title & Badge
  doc.setTextColor(184, 69, 14);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(settings.a4Title || "TAX INVOICE", pageWidth - margin, y + 6, {
    align: "right",
  });

  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Invoice No: #${invoice.invoiceNo}`, pageWidth - margin, y + 12.5, {
    align: "right",
  });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Date: ${invoice.dateText}`, pageWidth - margin, y + 17, {
    align: "right",
  });
  doc.text(`Payment: ${invoice.paymentMode}`, pageWidth - margin, y + 21.5, {
    align: "right",
  });

  y = Math.max(leftY + 4, y + 27);

  // Divider
  doc.setDrawColor(184, 69, 14);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageWidth - margin, y);
  y += 5;

  // Billed To & Summary Metadata Box
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, y, contentWidth, 18, 1.5, 1.5, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text("BILLED TO", margin + 4, y + 5.5);
  doc.text("BILL SUMMARY", pageWidth - margin - 4, y + 5.5, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(invoice.customerName || "Walk-in Buyer", margin + 4, y + 10.5);
  doc.text(
    `${invoice.lines.length} Items  (${invoice.totalUnits} pcs)`,
    pageWidth - margin - 4,
    y + 10.5,
    { align: "right" }
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    invoice.customerPhone ? `Mobile: ${invoice.customerPhone}` : "Retail Walk-in Customer",
    margin + 4,
    y + 15
  );
  doc.text(`Mode: ${invoice.paymentMode}`, pageWidth - margin - 4, y + 15, {
    align: "right",
  });

  y += 23;

  // Structured Items Table Header
  const drawTableHeader = (headerY: number) => {
    doc.setFillColor(30, 41, 59); // #1E293B
    doc.rect(margin, headerY, contentWidth, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);

    doc.text("#", margin + 3, headerY + 5.3);
    doc.text("ITEM DESCRIPTION & BARCODE", margin + 11, headerY + 5.3);
    doc.text("QTY", margin + 108, headerY + 5.3, { align: "right" });
    doc.text("MRP", margin + 128, headerY + 5.3, { align: "right" });
    doc.text("RATE", margin + 148, headerY + 5.3, { align: "right" });
    doc.text("DISC", margin + 165, headerY + 5.3, { align: "right" });
    doc.text("AMOUNT", pageWidth - margin - 3, headerY + 5.3, { align: "right" });
  };

  drawTableHeader(y);
  y += 8;

  // Table Rows
  invoice.lines.forEach((line, idx) => {
    if (y > 245) {
      doc.addPage();
      y = 16;
      drawTableHeader(y);
      y += 8;
    }

    const rowHeight = 11.5;
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowHeight, "F");
    }

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);

    const lineNet = calcLineNet(line);
    const lineSaved = Math.max(0, Math.round(line.mrp * line.qty - lineNet));

    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.text(String(idx + 1), margin + 3, y + 5);

    doc.setFont("helvetica", "bold");
    doc.text(line.productName.slice(0, 44), margin + 11, y + 5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.3);
    doc.setTextColor(100, 116, 139);
    const sub = line.subTitle ? `${line.barcodeId}  |  ${line.subTitle}` : line.barcodeId;
    doc.text(sub.slice(0, 56), margin + 11, y + 9.2);

    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(String(line.qty), margin + 108, y + 6.2, { align: "right" });
    doc.text(`Rs.${line.mrp}`, margin + 128, y + 6.2, { align: "right" });
    doc.text(`Rs.${line.rate}`, margin + 148, y + 6.2, { align: "right" });
    doc.setTextColor(185, 28, 28);
    doc.text(lineSaved > 0 ? `Rs.${lineSaved}` : "-", margin + 165, y + 6.2, {
      align: "right",
    });
    doc.setFont("helvetica", "bold");
    doc.setTextColor(21, 128, 61);
    doc.text(`Rs.${lineNet}`, pageWidth - margin - 3, y + 6.2, { align: "right" });

    y += rowHeight;
  });

  // Outer Table Border
  y += 6;
  if (y > 225) {
    doc.addPage();
    y = 18;
  }

  // Bottom 2-Column Footer: Left (Words + Bank + Terms) | Right (Totals + Signatory)
  const leftColW = 104;
  const rightColX = margin + leftColW + 6;
  const rightColW = contentWidth - leftColW - 6;

  let leftFooterY = y;

  // Amount in Words
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, leftFooterY, leftColW, 13, 1, 1, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text("AMOUNT IN WORDS", margin + 3, leftFooterY + 4.5);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  const wordsLines = doc.splitTextToSize(
    numberToIndianWords(invoice.netAmount),
    leftColW - 6
  ) as string[];
  doc.text(wordsLines[0] ?? "", margin + 3, leftFooterY + 9.5);
  leftFooterY += 16;

  // Bank Details (if enabled)
  const hasBank =
    settings.a4ShowBankDetails &&
    (settings.bankName || settings.accountNumber || settings.upiId);
  if (hasBank) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, leftFooterY, leftColW, 22, 1, 1, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(184, 69, 14);
    doc.text("BANK & PAYMENT DETAILS", margin + 3, leftFooterY + 4.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(51, 65, 85);
    let bY = leftFooterY + 8.8;
    if (settings.bankName) {
      doc.text(
        `Bank: ${settings.bankName}${settings.branch ? ` (${settings.branch})` : ""}`,
        margin + 3,
        bY
      );
      bY += 4;
    }
    if (settings.accountNumber) {
      doc.text(
        `A/C: ${settings.accountNumber}${settings.ifscCode ? `  |  IFSC: ${settings.ifscCode}` : ""}`,
        margin + 3,
        bY
      );
      bY += 4;
    }
    if (settings.upiId) {
      doc.text(`UPI ID: ${settings.upiId}`, margin + 3, bY);
    }
    leftFooterY += 25;
  }

  // Terms & Conditions
  if (settings.a4Terms) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text("TERMS & CONDITIONS", margin, leftFooterY + 3);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    const termLines = doc.splitTextToSize(settings.a4Terms, leftColW) as string[];
    doc.text(termLines.slice(0, 4), margin, leftFooterY + 7);
  }

  // Right Footer: Totals Box + Signatory
  let rightFooterY = y;
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(rightColX, rightFooterY, rightColW, 33, 1.5, 1.5, "FD");

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text("Sub Total", rightColX + 4, rightFooterY + 6);
  doc.text(`Rs.${Math.round(invoice.subTotal)}`, rightColX + rightColW - 4, rightFooterY + 6, {
    align: "right",
  });

  doc.setTextColor(21, 128, 61);
  doc.text("Total Discount Saved", rightColX + 4, rightFooterY + 12);
  doc.text(
    `-Rs.${Math.round(invoice.totalDiscount)}`,
    rightColX + rightColW - 4,
    rightFooterY + 12,
    { align: "right" }
  );

  doc.setTextColor(100, 116, 139);
  doc.text("Round Off", rightColX + 4, rightFooterY + 18);
  doc.text(invoice.roundOff.toFixed(2), rightColX + rightColW - 4, rightFooterY + 18, {
    align: "right",
  });

  // Net Amount Highlight Strip
  doc.setFillColor(220, 252, 231);
  doc.rect(rightColX + 0.5, rightFooterY + 21.5, rightColW - 1, 11, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(21, 128, 61);
  doc.text("Net Amount", rightColX + 4, rightFooterY + 28.5);
  doc.text(
    `Rs.${Math.round(invoice.netAmount)}`,
    rightColX + rightColW - 4,
    rightFooterY + 28.5,
    { align: "right" }
  );

  rightFooterY += 38;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(
    settings.a4Signatory || `For ${settings.businessName}`,
    rightColX + rightColW - 2,
    rightFooterY + 12,
    { align: "right" }
  );
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.2);
  doc.setTextColor(148, 163, 184);
  doc.text("Authorized Signatory", rightColX + rightColW - 2, rightFooterY + 16, {
    align: "right",
  });

  // Bottom Footer Line
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Thank you for shopping at ${settings.businessName || "FASHION & FORWARD"}!`,
    pageWidth / 2,
    286,
    { align: "center" }
  );

  triggerPdfDownload(doc, `Invoice-${invoice.invoiceNo}-A4.pdf`);
}

export function downloadThermalInvoicePdf(
  invoice: InvoiceData,
  options: PdfDownloadOptions = {}
) {
  const settings = options.settings ?? DEFAULT_BUSINESS_SETTINGS;
  const logoDataUrl = options.logoDataUrl ?? null;
  const paperWidth = settings.thermalPaperWidth === "58" ? 58 : 80;
  const hasLogo = settings.thermalShowLogo && Boolean(logoDataUrl);

  const estimatedHeight = Math.max(
    130,
    (hasLogo ? 22 : 0) + 78 + invoice.lines.length * 11 + 42
  );

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [paperWidth, estimatedHeight],
  });

  const w = paperWidth;
  const pad = 4;
  let y = 7;

  if (hasLogo && logoDataUrl) {
    try {
      const logoW = paperWidth === 58 ? 16 : 20;
      const logoH = 13;
      doc.addImage(logoDataUrl, (w - logoW) / 2, y, logoW, logoH, undefined, "FAST");
      y += logoH + 4;
    } catch {
      // Ignore logo decode failure
    }
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(paperWidth === 58 ? 10 : 12);
  doc.text(settings.businessName || "FASHION & FORWARD", w / 2, y, {
    align: "center",
  });

  y += 4.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.text(settings.thermalHeaderNote || "RETAIL BILLING RECEIPT", w / 2, y, {
    align: "center",
  });

  if (settings.phone) {
    y += 3.8;
    doc.text(`Ph: ${settings.phone}`, w / 2, y, { align: "center" });
  }
  if (settings.thermalShowGstin && settings.gstin) {
    y += 3.8;
    doc.text(`GSTIN: ${settings.gstin.toUpperCase()}`, w / 2, y, { align: "center" });
  }

  y += 3.5;
  doc.setDrawColor(148, 163, 184);
  doc.line(pad, y, w - pad, y);
  y += 4.5;

  doc.setFontSize(7.5);
  doc.text(`Bill No : #${invoice.invoiceNo}`, pad, y);
  y += 3.8;
  doc.text(`Date    : ${invoice.dateText}`, pad, y);
  y += 3.8;
  doc.text(
    `Customer: ${(invoice.customerName || "Walk-in").slice(0, paperWidth === 58 ? 18 : 26)}`,
    pad,
    y
  );
  if (invoice.customerPhone) {
    y += 3.8;
    doc.text(`Mobile  : ${invoice.customerPhone}`, pad, y);
  }
  y += 3.8;
  doc.text(`Payment : ${invoice.paymentMode}`, pad, y);

  y += 3;
  doc.line(pad, y, w - pad, y);
  y += 4;

  const qtyX = w - (paperWidth === 58 ? 22 : 29);
  const rateX = w - (paperWidth === 58 ? 13 : 17);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.2);
  doc.text("ITEM", pad, y);
  doc.text("QTY", qtyX, y, { align: "right" });
  doc.text("RATE", rateX, y, { align: "right" });
  doc.text("AMT", w - pad, y, { align: "right" });

  y += 2.2;
  doc.line(pad, y, w - pad, y);
  y += 4;

  invoice.lines.forEach((line) => {
    const net = calcLineNet(line);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.text(line.productName.slice(0, paperWidth === 58 ? 16 : 24), pad, y);
    doc.setFont("helvetica", "normal");
    doc.text(String(line.qty), qtyX, y, { align: "right" });
    doc.text(String(line.rate), rateX, y, { align: "right" });
    doc.setFont("helvetica", "bold");
    doc.text(String(net), w - pad, y, { align: "right" });

    y += 3.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.text(`#${line.barcodeId}  MRP:${line.mrp}`, pad, y);
    y += 4.2;
  });

  doc.line(pad, y, w - pad, y);
  y += 4.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.text("Sub Total:", pad, y);
  doc.text(`Rs.${Math.round(invoice.subTotal)}`, w - pad, y, { align: "right" });
  y += 3.8;

  doc.text("Discount Saved:", pad, y);
  doc.text(`-Rs.${Math.round(invoice.totalDiscount)}`, w - pad, y, { align: "right" });
  y += 5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text("NET AMOUNT:", pad, y);
  doc.text(`Rs.${Math.round(invoice.netAmount)}`, w - pad, y, { align: "right" });

  y += 5.5;
  doc.line(pad, y, w - pad, y);
  y += 4.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  const footerLines = doc.splitTextToSize(
    settings.thermalFooterNote || "Thank you for choosing us!",
    w - pad * 2
  ) as string[];
  doc.text(footerLines, w / 2, y, { align: "center" });

  triggerPdfDownload(doc, `Invoice-${invoice.invoiceNo}-Thermal.pdf`);
}
