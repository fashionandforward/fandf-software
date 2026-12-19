import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
    if (!privateKey || privateKey.startsWith("your_")) {
      return NextResponse.json(
        {
          ok: false,
          error: "IMAGEKIT_PRIVATE_KEY is not configured in .env.local.",
        },
        { status: 400 }
      );
    }

    const incoming = await req.formData();
    const file = incoming.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: "No image file provided." },
        { status: 400 }
      );
    }

    const uploadForm = new FormData();
    uploadForm.append("file", file);
    uploadForm.append("fileName", file.name || `logo-${Date.now()}.png`);
    uploadForm.append("folder", "/fandf-logo");

    const basicAuth = Buffer.from(`${privateKey}:`).toString("base64");
    const ikRes = await fetch("https://upload.imagekit.io/api/v1/files/upload", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
      },
      body: uploadForm,
    });

    const ikData = await ikRes.json();
    if (!ikRes.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: ikData?.message || "ImageKit upload failed.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      url: ikData.url,
      fileId: ikData.fileId,
    });
  } catch (err) {
    console.error("ImageKit upload error:", err);
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Upload failed" },
      { status: 500 }
    );
  }
}
