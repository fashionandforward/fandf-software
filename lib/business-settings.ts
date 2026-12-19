import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { getDb } from "@/lib/firebase";

export interface BusinessSettings {
  // Business Info
  businessName: string;
  tagline: string;
  logoUrl: string;
  gstin: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  city: string;
  state: string;
  pincode: string;

  // Bank Details
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  ifscCode: string;
  branch: string;
  upiId: string;

  // Thermal Print Settings
  thermalShowLogo: boolean;
  thermalPaperWidth: "80" | "58";
  thermalShowGstin: boolean;
  thermalHeaderNote: string;
  thermalFooterNote: string;

  // A4 Invoice Settings
  a4ShowLogo: boolean;
  a4ShowBankDetails: boolean;
  a4Title: string;
  a4Signatory: string;
  a4Terms: string;
}

export const DEFAULT_BUSINESS_SETTINGS: BusinessSettings = {
  businessName: "FASHION & FORWARD",
  tagline: "Menswear & Retail Clothing",
  logoUrl: "",
  gstin: "",
  phone: "",
  email: "",
  website: "https://software.fashionandforward.com",
  address: "",
  city: "",
  state: "",
  pincode: "",

  bankName: "",
  accountHolder: "",
  accountNumber: "",
  ifscCode: "",
  branch: "",
  upiId: "",

  thermalShowLogo: true,
  thermalPaperWidth: "80",
  thermalShowGstin: true,
  thermalHeaderNote: "RETAIL BILLING RECEIPT",
  thermalFooterNote: "Thank you for choosing us! Exchange within 7 days with tag & bill.",

  a4ShowLogo: true,
  a4ShowBankDetails: true,
  a4Title: "TAX INVOICE",
  a4Signatory: "For FASHION & FORWARD",
  a4Terms:
    "1. Goods once sold can be exchanged within 7 days with original tag & invoice.\n2. No cash refund on discounted items.\n3. Subject to local jurisdiction.",
};

export async function loadBusinessSettings(): Promise<BusinessSettings> {
  const db = getDb();
  if (!db) return DEFAULT_BUSINESS_SETTINGS;

  try {
    const snap = await getDoc(doc(db, "settings", "business"));
    if (!snap.exists()) return DEFAULT_BUSINESS_SETTINGS;
    return {
      ...DEFAULT_BUSINESS_SETTINGS,
      ...(snap.data() as Partial<BusinessSettings>),
    };
  } catch (err) {
    console.error("Failed to load business settings:", err);
    return DEFAULT_BUSINESS_SETTINGS;
  }
}

export async function saveBusinessSettings(settings: BusinessSettings): Promise<void> {
  const db = getDb();
  if (!db) {
    throw new Error("Firebase is not configured.");
  }
  await setDoc(
    doc(db, "settings", "business"),
    {
      ...settings,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

/**
 * Preloads an image URL as a base64 DataURL so jsPDF can embed it synchronously
 * during a user click (preserving iOS/macOS Safari download permissions).
 */
export async function preloadImageAsDataUrl(url: string): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { mode: "cors" });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}
