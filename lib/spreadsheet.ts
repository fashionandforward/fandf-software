import * as XLSX from "xlsx";
import { buildCsv, parseCsvText } from "@/lib/csv";

export function downloadSampleCsvFile(
  filename: string,
  headers: string[],
  rows: Record<string, string | number>[]
) {
  const csvContent = buildCsv(headers, rows);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadSampleExcelFile(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: Record<string, string | number>[]
) {
  const orderedRows = rows.map((row) => {
    const obj: Record<string, string | number> = {};
    for (const h of headers) {
      obj[h] = row[h] ?? "";
    }
    return obj;
  });

  const worksheet = XLSX.utils.json_to_sheet(orderedRows, { header: headers });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename);
}

export async function parseSpreadsheetFile(file: File): Promise<{
  headers: string[];
  rows: Record<string, string>[];
}> {
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith(".csv")) {
    const text = await file.text();
    return parseCsvText(text);
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return { headers: [], rows: [] };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  if (rawObjects.length === 0) {
    return { headers: [], rows: [] };
  }

  const headerSet = new Set<string>();
  const rows: Record<string, string>[] = rawObjects.map((obj) => {
    const normalized: Record<string, string> = {};
    for (const [key, val] of Object.entries(obj)) {
      const cleanKey = key.trim();
      headerSet.add(cleanKey);
      normalized[cleanKey] = val === undefined || val === null ? "" : String(val).trim();
    }
    return normalized;
  });

  return {
    headers: Array.from(headerSet),
    rows,
  };
}
