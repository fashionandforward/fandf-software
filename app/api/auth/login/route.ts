import { NextResponse } from "next/server";
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import { getDb } from "@/lib/firebase";
import {
  encryptSession,
  SESSION_COOKIE_NAME,
  type SessionPayload,
} from "@/lib/auth-crypto";
import { sha256Hex } from "@/lib/hash";

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function setSessionCookie(res: NextResponse, payload: SessionPayload) {
  const token = encryptSession(payload);
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      mode?: "admin" | "staff";
      idToken?: string;
      phone?: string;
      mpin?: string;
    };

    if (body.mode === "admin") {
      const idToken = String(body.idToken ?? "").trim();
      const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
      if (!idToken || !apiKey) {
        return NextResponse.json(
          { ok: false, error: "Missing Firebase ID token or API key." },
          { status: 400 }
        );
      }

      const verifyRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken }),
        }
      );

      const verifyJson = (await verifyRes.json()) as {
        users?: Array<{ localId?: string; email?: string; displayName?: string }>;
        error?: { message?: string };
      };

      if (!verifyRes.ok || !verifyJson.users || verifyJson.users.length === 0) {
        return NextResponse.json(
          {
            ok: false,
            error: verifyJson.error?.message || "Invalid Firebase Admin credentials.",
          },
          { status: 401 }
        );
      }

      const fbUser = verifyJson.users[0];
      const payload: SessionPayload = {
        uid: fbUser.localId || "admin",
        role: "admin",
        name: fbUser.displayName || "Admin",
        identifier: fbUser.email || "admin",
        allowedPaths: [],
        exp: Date.now() + SESSION_TTL_MS,
      };

      const res = NextResponse.json({ ok: true, user: payload });
      setSessionCookie(res, payload);
      return res;
    }

    if (body.mode === "staff") {
      const rawPhone = String(body.phone ?? "").replace(/\D/g, "");
      const mpin = String(body.mpin ?? "").trim();
      if (!rawPhone || !mpin) {
        return NextResponse.json(
          { ok: false, error: "Mobile number and MPIN are required." },
          { status: 400 }
        );
      }

      const db = getDb();
      if (!db) {
        return NextResponse.json(
          { ok: false, error: "Firestore is not configured." },
          { status: 500 }
        );
      }

      const phoneCandidates = Array.from(
        new Set([rawPhone, rawPhone.slice(-10)])
      ).filter(Boolean);

      let matchedDoc: { id: string; data: Record<string, unknown> } | null = null;
      for (const candidate of phoneCandidates) {
        const snap = await getDocs(
          query(collection(db, "users"), where("phone", "==", candidate), limit(1))
        );
        if (!snap.empty) {
          matchedDoc = { id: snap.docs[0].id, data: snap.docs[0].data() };
          break;
        }
      }

      if (!matchedDoc) {
        return NextResponse.json(
          { ok: false, error: "Invalid mobile number or MPIN." },
          { status: 401 }
        );
      }

      const userData = matchedDoc.data;
      if (String(userData.status ?? "Active") !== "Active") {
        return NextResponse.json(
          { ok: false, error: "This user account is inactive. Contact Admin." },
          { status: 403 }
        );
      }

      const expectedHash = String(userData.mpinHash ?? "");
      const actualHash = await sha256Hex(mpin);
      if (!expectedHash || expectedHash !== actualHash) {
        return NextResponse.json(
          { ok: false, error: "Invalid mobile number or MPIN." },
          { status: 401 }
        );
      }

      const allowedPaths = Array.isArray(userData.allowedPaths)
        ? (userData.allowedPaths as string[])
        : [];

      const payload: SessionPayload = {
        uid: matchedDoc.id,
        role: "staff",
        name: String(userData.name ?? "Staff"),
        identifier: String(userData.phone ?? rawPhone),
        allowedPaths,
        exp: Date.now() + SESSION_TTL_MS,
      };

      const res = NextResponse.json({
        ok: true,
        user: payload,
        redirectTo: allowedPaths[0] || "/unauthorized",
      });
      setSessionCookie(res, payload);
      return res;
    }

    return NextResponse.json(
      { ok: false, error: "Invalid login mode." },
      { status: 400 }
    );
  } catch (err) {
    console.error("Login API error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Login failed" },
      { status: 500 }
    );
  }
}
