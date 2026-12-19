import type { BusinessSettings } from "@/lib/business-settings";
import type { InvoiceData } from "@/lib/invoice-pdf";

const STORAGE_KEY = "ff_saved_printer";

export interface SavedPrinterInfo {
  type: "usb" | "bluetooth";
  name: string;
  vendorId?: number;
  productId?: number;
  bluetoothId?: string;
}

interface UsbEndpointLike {
  direction: "in" | "out";
  endpointNumber: number;
}

interface UsbAlternateLike {
  interfaceClass: number;
  endpoints: UsbEndpointLike[];
}

interface UsbInterfaceLike {
  interfaceNumber: number;
  alternates: UsbAlternateLike[];
}

interface UsbDeviceLike {
  vendorId: number;
  productId: number;
  productName?: string;
  opened: boolean;
  configuration?: { interfaces: UsbInterfaceLike[] };
  open: () => Promise<void>;
  close: () => Promise<void>;
  selectConfiguration: (configValue: number) => Promise<void>;
  claimInterface: (interfaceNumber: number) => Promise<void>;
  transferOut: (endpointNumber: number, data: BufferSource) => Promise<unknown>;
}

interface BtCharacteristicLike {
  properties: { write?: boolean; writeWithoutResponse?: boolean };
  writeValue: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
}

interface BtServiceLike {
  getCharacteristics: () => Promise<BtCharacteristicLike[]>;
}

interface BtServerLike {
  connected: boolean;
  connect: () => Promise<BtServerLike>;
  disconnect: () => void;
  getPrimaryServices: () => Promise<BtServiceLike[]>;
}

interface BtDeviceLike {
  id: string;
  name?: string;
  gatt?: BtServerLike;
}

const BLE_PRINTER_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
];

let activeUsb: { device: UsbDeviceLike; endpointNumber: number } | null = null;
let activeBt: { device: BtDeviceLike; characteristic: BtCharacteristicLike } | null = null;
let activePrinterInfo: SavedPrinterInfo | null = null;

function notifyPrinterChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("thermal-printer-changed"));
  }
}

export function getSavedPrinterInfo(): SavedPrinterInfo | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedPrinterInfo) : null;
  } catch {
    return null;
  }
}

export function getConnectedPrinter(): SavedPrinterInfo | null {
  return activePrinterInfo;
}

async function openUsbDevice(device: UsbDeviceLike): Promise<SavedPrinterInfo> {
  if (!device.opened) {
    await device.open();
  }
  if (!device.configuration) {
    await device.selectConfiguration(1);
  }

  const interfaces = device.configuration?.interfaces ?? [];
  let claimedInterface = 0;
  let outEndpoint = 1;

  for (const iface of interfaces) {
    for (const alt of iface.alternates) {
      const ep = alt.endpoints.find((e) => e.direction === "out");
      if (ep) {
        claimedInterface = iface.interfaceNumber;
        outEndpoint = ep.endpointNumber;
        break;
      }
    }
  }

  await device.claimInterface(claimedInterface);
  activeUsb = { device, endpointNumber: outEndpoint };
  activeBt = null;

  const info: SavedPrinterInfo = {
    type: "usb",
    name: device.productName || `USB Printer (${device.vendorId}:${device.productId})`,
    vendorId: device.vendorId,
    productId: device.productId,
  };
  activePrinterInfo = info;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(info));
  notifyPrinterChanged();
  return info;
}

async function openBluetoothDevice(device: BtDeviceLike): Promise<SavedPrinterInfo> {
  if (!device.gatt) {
    throw new Error("Bluetooth GATT is not available on this device.");
  }
  const server = device.gatt.connected ? device.gatt : await device.gatt.connect();
  const services = await server.getPrimaryServices();

  let writableChar: BtCharacteristicLike | null = null;
  for (const svc of services) {
    const chars = await svc.getCharacteristics();
    const found = chars.find(
      (c) => c.properties.writeWithoutResponse || c.properties.write
    );
    if (found) {
      writableChar = found;
      break;
    }
  }

  if (!writableChar) {
    throw new Error("No writable print characteristic found on Bluetooth printer.");
  }

  activeBt = { device, characteristic: writableChar };
  activeUsb = null;

  const info: SavedPrinterInfo = {
    type: "bluetooth",
    name: device.name || `Bluetooth Printer (${device.id.slice(0, 6)})`,
    bluetoothId: device.id,
  };
  activePrinterInfo = info;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(info));
  notifyPrinterChanged();
  return info;
}

export async function connectUsbPrinter(): Promise<SavedPrinterInfo> {
  const nav = navigator as unknown as {
    usb?: {
      requestDevice: (opts: { filters: unknown[] }) => Promise<UsbDeviceLike>;
    };
  };
  if (!nav.usb) {
    throw new Error("WebUSB is not supported in this browser. Use Chrome or Edge.");
  }
  const device = await nav.usb.requestDevice({ filters: [] });
  return openUsbDevice(device);
}

export async function connectBluetoothPrinter(): Promise<SavedPrinterInfo> {
  const nav = navigator as unknown as {
    bluetooth?: {
      requestDevice: (opts: {
        acceptAllDevices: boolean;
        optionalServices: string[];
      }) => Promise<BtDeviceLike>;
    };
  };
  if (!nav.bluetooth) {
    throw new Error(
      "Web Bluetooth is not supported in this browser. Use Chrome or Edge."
    );
  }
  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: BLE_PRINTER_SERVICES,
  });
  return openBluetoothDevice(device);
}

export async function tryAutoReconnectPrinter(): Promise<SavedPrinterInfo | null> {
  if (activePrinterInfo) return activePrinterInfo;
  const saved = getSavedPrinterInfo();
  if (!saved) return null;

  try {
    if (saved.type === "usb") {
      const nav = navigator as unknown as {
        usb?: { getDevices: () => Promise<UsbDeviceLike[]> };
      };
      if (!nav.usb?.getDevices) return null;
      const devices = await nav.usb.getDevices();
      const match = devices.find(
        (d) => d.vendorId === saved.vendorId && d.productId === saved.productId
      );
      if (match) {
        return await openUsbDevice(match);
      }
    } else if (saved.type === "bluetooth") {
      const nav = navigator as unknown as {
        bluetooth?: { getDevices?: () => Promise<BtDeviceLike[]> };
      };
      if (!nav.bluetooth?.getDevices) return null;
      const devices = await nav.bluetooth.getDevices();
      const match = devices.find((d) => d.id === saved.bluetoothId);
      if (match) {
        return await openBluetoothDevice(match);
      }
    }
  } catch (err) {
    console.warn("Auto-reconnect printer skipped:", err);
  }
  return null;
}

export async function disconnectPrinter(): Promise<void> {
  try {
    if (activeUsb?.device.opened) {
      await activeUsb.device.close();
    }
    if (activeBt?.device.gatt?.connected) {
      activeBt.device.gatt.disconnect();
    }
  } catch {
    // Ignore disconnect errors
  }
  activeUsb = null;
  activeBt = null;
  activePrinterInfo = null;
  if (typeof window !== "undefined") {
    localStorage.removeItem(STORAGE_KEY);
    notifyPrinterChanged();
  }
}

function buildEscPosBytes(
  invoice: InvoiceData,
  settings: BusinessSettings
): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: number[] = [];

  const pushBytes = (...bytes: number[]) => chunks.push(...bytes);
  const pushText = (txt: string) => {
    chunks.push(...Array.from(encoder.encode(txt + "\n")));
  };

  // Init
  pushBytes(0x1b, 0x40);
  // Center align + Bold
  pushBytes(0x1b, 0x61, 0x01, 0x1b, 0x45, 0x01);
  pushText(settings.businessName || "FASHION & FORWARD");
  pushBytes(0x1b, 0x45, 0x00);
  pushText(settings.thermalHeaderNote || "RETAIL BILLING RECEIPT");
  if (settings.phone) pushText(`Ph: ${settings.phone}`);
  if (settings.thermalShowGstin && settings.gstin) {
    pushText(`GSTIN: ${settings.gstin.toUpperCase()}`);
  }

  // Left align
  pushBytes(0x1b, 0x61, 0x00);
  pushText("--------------------------------");
  pushText(`Bill No : #${invoice.invoiceNo}`);
  pushText(`Date    : ${invoice.dateText}`);
  pushText(`Customer: ${invoice.customerName || "Walk-in"}`);
  if (invoice.customerPhone) pushText(`Mobile  : ${invoice.customerPhone}`);
  pushText(`Payment : ${invoice.paymentMode}`);
  pushText("--------------------------------");

  for (const line of invoice.lines) {
    const gross = line.rate * line.qty;
    const disc = (gross * (line.discPercent || 0)) / 100 + (line.addDis || 0);
    const net = Math.max(0, Math.round(gross - disc));
    pushText(`${line.productName.slice(0, 22)} x${line.qty}  Rs.${net}`);
  }

  pushText("--------------------------------");
  pushText(`Sub Total : Rs.${Math.round(invoice.subTotal)}`);
  pushText(`Discount  : -Rs.${Math.round(invoice.totalDiscount)}`);
  pushBytes(0x1b, 0x45, 0x01);
  pushText(`NET AMOUNT: Rs.${Math.round(invoice.netAmount)}`);
  pushBytes(0x1b, 0x45, 0x00);
  pushText("--------------------------------");

  pushBytes(0x1b, 0x61, 0x01);
  pushText(settings.thermalFooterNote || "Thank you for choosing us!");
  pushBytes(0x0a, 0x0a, 0x0a);
  // Partial cut
  pushBytes(0x1d, 0x56, 0x41, 0x00);

  return new Uint8Array(chunks);
}

export async function printReceiptToConnectedPrinter(
  invoice: InvoiceData,
  settings: BusinessSettings
): Promise<boolean> {
  if (!activePrinterInfo) {
    await tryAutoReconnectPrinter();
  }
  if (!activeUsb && !activeBt) {
    return false;
  }

  const data = buildEscPosBytes(invoice, settings);

  if (activeUsb) {
    await activeUsb.device.transferOut(
      activeUsb.endpointNumber,
      data.buffer as ArrayBuffer
    );
    return true;
  }

  if (activeBt) {
    const CHUNK = 20;
    for (let i = 0; i < data.length; i += CHUNK) {
      const slice = data.slice(i, i + CHUNK).buffer as ArrayBuffer;
      if (activeBt.characteristic.writeValueWithoutResponse) {
        await activeBt.characteristic.writeValueWithoutResponse(slice);
      } else {
        await activeBt.characteristic.writeValue(slice);
      }
    }
    return true;
  }

  return false;
}
