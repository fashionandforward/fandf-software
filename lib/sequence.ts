import { doc, runTransaction, serverTimestamp, type Firestore } from "firebase/firestore";

/**
 * Returns local date formatted as DDMMYYYY (e.g. "19122026").
 */
export function getTodayDateKey(date: Date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = String(date.getFullYear());
  return `${dd}${mm}${yyyy}`;
}

/**
 * Atomically reserves `count` sequential numbers for today's dateKey in Firestore.
 * Returns the starting sequence number (1-based) and the dateKey.
 */
export async function allocateDailySequence(
  db: Firestore,
  prefix: "purchase" | "barcode",
  count: number = 1,
  dateKey: string = getTodayDateKey()
): Promise<{ dateKey: string; startSeq: number }> {
  const counterRef = doc(db, "counters", `${prefix}_${dateKey}`);

  const startSeq = await runTransaction(db, async (tx) => {
    const snap = await tx.get(counterRef);
    const currentLast = snap.exists() ? Number(snap.data().lastSeq ?? 0) : 0;
    const nextLast = currentLast + count;

    tx.set(
      counterRef,
      {
        prefix,
        dateKey,
        lastSeq: nextLast,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    return currentLast + 1;
  });

  return { dateKey, startSeq };
}

export function formatPurchaseId(dateKey: string, seq: number): string {
  return `${dateKey}${String(seq).padStart(3, "0")}`;
}

export function formatBarcodeId(dateKey: string, seq: number): string {
  return `${dateKey}${String(seq).padStart(5, "0")}`;
}
