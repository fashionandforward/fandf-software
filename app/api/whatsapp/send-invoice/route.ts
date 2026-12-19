import { NextResponse } from "next/server";

interface SendInvoiceRequest {
  phone: string;
  customerName: string;
  invoiceNo: string;
  amount: string;
  dateText: string;
}

function normalizeWhatsAppPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Partial<SendInvoiceRequest>;
    const rawPhone = String(body.phone ?? "").trim();
    const customerName = String(body.customerName ?? "Customer").trim() || "Customer";
    const invoiceNo = String(body.invoiceNo ?? "").trim();
    const amount = String(body.amount ?? "0").trim();
    const dateText = String(body.dateText ?? "").trim();

    if (!rawPhone || !invoiceNo) {
      return NextResponse.json(
        { ok: false, error: "Phone and invoiceNo are required." },
        { status: 400 }
      );
    }

    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const templateName =
      process.env.WHATSAPP_TEMPLATE_NAME || "client_invoice_notification";
    const templateLang = process.env.WHATSAPP_TEMPLATE_LANG || "en";
    const apiVersion = process.env.WHATSAPP_API_VERSION || "v21.0";

    if (
      !phoneNumberId ||
      !accessToken ||
      phoneNumberId.startsWith("your_") ||
      accessToken.startsWith("your_")
    ) {
      return NextResponse.json({
        ok: false,
        skipped: true,
        reason: "WhatsApp Cloud API credentials are not configured in .env.local.",
      });
    }

    const to = normalizeWhatsAppPhone(rawPhone);
    if (to.length < 10) {
      return NextResponse.json(
        { ok: false, error: "Invalid customer phone number for WhatsApp." },
        { status: 400 }
      );
    }

    const payload = {
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: templateName,
        language: {
          code: templateLang,
        },
        components: [
          {
            type: "body",
            parameters: [
              { type: "text", text: customerName },
              { type: "text", text: invoiceNo },
              { type: "text", text: amount },
              { type: "text", text: dateText },
            ],
          },
          {
            type: "button",
            sub_type: "url",
            index: "0",
            parameters: [{ type: "text", text: invoiceNo }],
          },
        ],
      },
    };

    const metaRes = await fetch(
      `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }
    );

    const metaData = await metaRes.json();
    if (!metaRes.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: metaData?.error?.message || "WhatsApp API request failed.",
          details: metaData,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, data: metaData });
  } catch (err) {
    console.error("WhatsApp send-invoice error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Internal server error" },
      { status: 500 }
    );
  }
}
