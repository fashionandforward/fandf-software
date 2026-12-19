import { jsPDF } from "jspdf";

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

function calcLineNet(line: InvoiceLine): number {
  const gross = line.rate * line.qty;
  const disc = (gross * (line.discPercent || 0)) / 100 + (line.addDis || 0);
  return Math.max(0, Math.round(gross - disc));
}

export function downloadA4InvoicePdf(invoice: InvoiceData) {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 16;

  // Store Header
  doc.setFillColor(184, 69, 14); // #B8450E
  doc.rect(14, y - 6, pageWidth - 28, 18, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("FASHION & FORWARD", 18, y + 3);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text("RETAIL TAX INVOICE (A4)", pageWidth - 18, y + 3, { align: "right" });

  y += 20;
  doc.setTextColor(15, 23, 42);

  // Invoice & Customer Info Box
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.rect(14, y, pageWidth - 28, 24, "FD");

  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text(`Invoice No: #${invoice.invoiceNo}`, 18, y + 7);
  doc.text(`Date: ${invoice.dateText}`, pageWidth - 18, y + 7, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.text(`Customer: ${invoice.customerName || "Walk-in Buyer"}`, 18, y + 14);
  doc.text(`Payment: ${invoice.paymentMode}`, pageWidth - 18, y + 14, { align: "right" });

  if (invoice.customerPhone) {
    doc.text(`Mobile: ${invoice.customerPhone}`, 18, y + 20);
  }
  doc.text(`Total Units: ${invoice.totalUnits} pcs`, pageWidth - 18, y + 20, {
    align: "right",
  });

  y += 32;

  // Table Header
  doc.setFillColor(123, 192, 232); // #7BC0E8
  doc.rect(14, y, pageWidth - 28, 8, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);

  doc.text("#", 17, y + 5.5);
  doc.text("ITEM / BARCODE", 25, y + 5.5);
  doc.text("QTY", 122, y + 5.5, { align: "right" });
  doc.text("MRP", 144, y + 5.5, { align: "right" });
  doc.text("RATE", 168, y + 5.5, { align: "right" });
  doc.text("AMOUNT", pageWidth - 17, y + 5.5, { align: "right" });

  y += 10;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);

  invoice.lines.forEach((line, idx) => {
    if (y > 260) {
      doc.addPage();
      y = 20;
    }

    const lineNet = calcLineNet(line);
    const title = line.productName.slice(0, 48);

    doc.setFont("helvetica", "bold");
    doc.text(String(idx + 1), 17, y + 4);
    doc.text(title, 25, y + 4);

    doc.setFont("helvetica", "normal");
    doc.text(String(line.qty), 122, y + 4, { align: "right" });
    doc.text(`Rs.${line.mrp}`, 144, y + 4, { align: "right" });
    doc.text(`Rs.${line.rate}`, 168, y + 4, { align: "right" });
    doc.setFont("helvetica", "bold");
    doc.text(`Rs.${lineNet}`, pageWidth - 17, y + 4, { align: "right" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const sub = line.subTitle ? `${line.barcodeId} | ${line.subTitle}` : line.barcodeId;
    doc.text(sub.slice(0, 60), 25, y + 8.5);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9);

    y += 12;
    doc.setDrawColor(241, 245, 249);
    doc.line(14, y - 1, pageWidth - 14, y - 1);
  });

  y += 6;
  const summaryX = pageWidth - 78;
  doc.setFontSize(9.5);
  doc.setFont("helvetica", "normal");
  doc.text("Sub Total:", summaryX, y);
  doc.text(`Rs.${Math.round(invoice.subTotal)}`, pageWidth - 17, y, { align: "right" });

  y += 6;
  doc.setTextColor(21, 128, 61);
  doc.text("Total Discount Saved:", summaryX, y);
  doc.text(`-Rs.${Math.round(invoice.totalDiscount)}`, pageWidth - 17, y, {
    align: "right",
  });

  y += 6;
  doc.setTextColor(100, 116, 139);
  doc.text("Round Off:", summaryX, y);
  doc.text(invoice.roundOff.toFixed(2), pageWidth - 17, y, { align: "right" });

  y += 8;
  doc.setFillColor(220, 252, 231);
  doc.rect(summaryX - 4, y - 5, 68, 10, "F");
  doc.setTextColor(21, 128, 61);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Net Amount:", summaryX, y + 1.5);
  doc.text(`Rs.${Math.round(invoice.netAmount)}`, pageWidth - 17, y + 1.5, {
    align: "right",
  });

  y += 18;
  doc.setTextColor(100, 116, 139);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text("Thank you for shopping at FASHION & FORWARD!", pageWidth / 2, y, {
    align: "center",
  });

  doc.save(`Invoice-${invoice.invoiceNo}-A4.pdf`);
}

export function downloadThermalInvoicePdf(invoice: InvoiceData) {
  const estimatedHeight = Math.max(120, 72 + invoice.lines.length * 12 + 38);
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [80, estimatedHeight],
  });

  const w = 80;
  let y = 8;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("FASHION & FORWARD", w / 2, y, { align: "center" });

  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text("RETAIL BILLING RECEIPT", w / 2, y, { align: "center" });

  y += 4;
  doc.setDrawColor(148, 163, 184);
  doc.line(4, y, w - 4, y);
  y += 5;

  doc.text(`Bill No : #${invoice.invoiceNo}`, 4, y);
  y += 4;
  doc.text(`Date    : ${invoice.dateText}`, 4, y);
  y += 4;
  doc.text(`Customer: ${(invoice.customerName || "Walk-in").slice(0, 26)}`, 4, y);
  if (invoice.customerPhone) {
    y += 4;
    doc.text(`Mobile  : ${invoice.customerPhone}`, 4, y);
  }
  y += 4;
  doc.text(`Payment : ${invoice.paymentMode}`, 4, y);

  y += 3;
  doc.line(4, y, w - 4, y);
  y += 4.5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("ITEM", 4, y);
  doc.text("QTY", 47, y, { align: "right" });
  doc.text("RATE", 60, y, { align: "right" });
  doc.text("AMT", w - 4, y, { align: "right" });

  y += 2.5;
  doc.line(4, y, w - 4, y);
  y += 4;

  doc.setFont("helvetica", "normal");
  invoice.lines.forEach((line) => {
    const net = calcLineNet(line);
    doc.setFont("helvetica", "bold");
    doc.text(line.productName.slice(0, 24), 4, y);
    doc.setFont("helvetica", "normal");
    doc.text(String(line.qty), 47, y, { align: "right" });
    doc.text(String(line.rate), 60, y, { align: "right" });
    doc.setFont("helvetica", "bold");
    doc.text(String(net), w - 4, y, { align: "right" });

    y += 3.8;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.text(`#${line.barcodeId}  MRP:${line.mrp}`, 4, y);
    doc.setFontSize(7.5);
    y += 4.5;
  });

  doc.line(4, y, w - 4, y);
  y += 4.5;

  doc.setFont("helvetica", "normal");
  doc.text("Sub Total:", 4, y);
  doc.text(`Rs.${Math.round(invoice.subTotal)}`, w - 4, y, { align: "right" });
  y += 4;

  doc.text("Discount Saved:", 4, y);
  doc.text(`-Rs.${Math.round(invoice.totalDiscount)}`, w - 4, y, { align: "right" });
  y += 5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("NET AMOUNT:", 4, y);
  doc.text(`Rs.${Math.round(invoice.netAmount)}`, w - 4, y, { align: "right" });

  y += 6;
  doc.line(4, y, w - 4, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.text("Thank you for choosing us!", w / 2, y, { align: "center" });

  doc.save(`Invoice-${invoice.invoiceNo}-Thermal.pdf`);
}
