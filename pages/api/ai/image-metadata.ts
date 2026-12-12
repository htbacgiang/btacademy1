import type { NextApiRequest, NextApiResponse } from "next";
import { lookup } from "dns/promises";
import net from "net";
import path from "path";
import fs from "fs/promises";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { requireAdmin } from "../../../lib/adminAuth";
import r2Client, { R2_BUCKET_NAME, R2_PUBLIC_URL, isR2Configured } from "../../../lib/r2";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "8mb",
    },
  },
};

const MAX_FETCH_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB
const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 15000;

const isPrivateIp = (ip: string): boolean => {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v === "::" || v === "::1") return true;
    if (v.startsWith("fc") || v.startsWith("fd")) return true;
    if (/^fe[89ab]/.test(v)) return true;
    if (v.startsWith("ff")) return true;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIp(mapped[1]);
    return false;
  }
  return true;
};

const assertPublicUrl = async (raw: string): Promise<URL> => {
  const url = new URL(raw);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Chỉ hỗ trợ URL http/https");
  }
  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new Error("Cổng URL không được phép");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = net.isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true, verbatim: true });
  if (addresses.length === 0 || addresses.some((a) => isPrivateIp(a.address))) {
    throw new Error("Địa chỉ URL không được phép");
  }
  return url;
};

function detectImageMimeFromBuffer(buf: Buffer): string | null {
  if (buf.length < 4) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  // GIF: GIF87a / GIF89a
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return "image/gif";
  // WEBP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  // AVIF / HEIC
  if (buf.length >= 12 && buf.toString("ascii", 4, 8) === "ftyp") {
    const brand = buf.toString("ascii", 8, 12).toLowerCase();
    if (brand.includes("avif") || brand.includes("avis")) return "image/avif";
    if (brand.includes("heic") || brand.includes("heix") || brand.includes("mif1")) return "image/heic";
  }
  // BMP
  if (buf[0] === 0x42 && buf[1] === 0x4d) return "image/bmp";
  return null;
}

function extractR2KeyFromUrl(imageUrl: string): string | null {
  if (!isR2Configured()) return null;
  const trimmed = imageUrl.trim();
  if (R2_PUBLIC_URL && trimmed.startsWith(`${R2_PUBLIC_URL}/`)) {
    const rawPath = trimmed.slice(R2_PUBLIC_URL.length + 1).split("?")[0];
    return decodeURIComponent(rawPath);
  }
  try {
    const u = new URL(trimmed);
    if (u.hostname.endsWith(".r2.cloudflarestorage.com")) {
      return decodeURIComponent(u.pathname.replace(/^\/+/, ""));
    }
  } catch {
    // ignore
  }
  return null;
}

async function readImageFromR2(key: string): Promise<{ data: string; mimeType: string } | null> {
  if (!isR2Configured() || !key) return null;
  try {
    const obj = await r2Client.send(
      new GetObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: key,
      })
    );
    if (!obj.Body) return null;
    const chunks: Uint8Array[] = [];
    let total = 0;
    for await (const chunk of obj.Body as any) {
      const bufChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += bufChunk.byteLength;
      if (total > MAX_FETCH_IMAGE_BYTES) {
        throw new Error("Ảnh quá lớn để phân tích bằng AI (tối đa 10MB)");
      }
      chunks.push(bufChunk);
    }
    const fullBuffer = Buffer.concat(chunks);
    const headerMime = (obj.ContentType || "").split(";")[0].trim();
    const detectedMime = detectImageMimeFromBuffer(fullBuffer);
    const mimeType =
      detectedMime || (/^image\/[a-z0-9.+-]+$/i.test(headerMime) ? headerMime : "image/jpeg");

    return {
      data: fullBuffer.toString("base64"),
      mimeType,
    };
  } catch (err) {
    console.warn("Đọc trực tiếp từ R2 không thành công, fallback HTTP fetch:", err);
    return null;
  }
}

async function readLocalPublicImage(relativeUrl: string): Promise<{ data: string; mimeType: string }> {
  const cleanRel = decodeURIComponent(relativeUrl.split("?")[0]).replace(/^\/+/, "");
  const publicDir = path.resolve(process.cwd(), "public");
  const fullPath = path.resolve(publicDir, cleanRel);
  if (!fullPath.startsWith(publicDir + path.sep)) {
    throw new Error("Đường dẫn ảnh nội bộ không hợp lệ");
  }
  const buf = await fs.readFile(fullPath);
  if (buf.byteLength > MAX_FETCH_IMAGE_BYTES) {
    throw new Error("Ảnh quá lớn để phân tích bằng AI (tối đa 10MB)");
  }
  const detected = detectImageMimeFromBuffer(buf);
  if (!detected) {
    throw new Error("File nội bộ không phải định dạng ảnh hợp lệ");
  }
  return { data: buf.toString("base64"), mimeType: detected };
}

async function fetchImageAsBase64(imageUrl: string): Promise<{ data: string; mimeType: string }> {
  // 1. Hỗ trợ ảnh nội bộ trong thư mục public/ (ví dụ /images/...)
  if (imageUrl.startsWith("/")) {
    return readLocalPublicImage(imageUrl);
  }

  // 2. Nếu là ảnh thuộc Cloudflare R2 của hệ thống -> đọc trực tiếp qua S3 API (tránh lỗi WAF/CORS/octet-stream)
  const r2Key = extractR2KeyFromUrl(imageUrl);
  if (r2Key) {
    const r2Result = await readImageFromR2(r2Key);
    if (r2Result) return r2Result;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    let current = await assertPublicUrl(imageUrl);
    let upstream: Response | null = null;

    for (let i = 0; i <= MAX_REDIRECTS; i++) {
      upstream = await fetch(current, {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          Accept: "image/avif,image/webp,image/apng,image/png,image/jpeg,image/*,*/*;q=0.8",
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        },
      });
      if (upstream.status >= 300 && upstream.status < 400) {
        const location = upstream.headers.get("location");
        if (!location || i === MAX_REDIRECTS) {
          throw new Error("Quá nhiều lần chuyển hướng khi tải ảnh");
        }
        current = await assertPublicUrl(new URL(location, current).toString());
        continue;
      }
      break;
    }

    if (!upstream || !upstream.ok || !upstream.body) {
      throw new Error(`Không tải được ảnh từ URL (HTTP ${upstream?.status ?? "?"})`);
    }

    const headerMime = (upstream.headers.get("content-type") || "").split(";")[0].trim();

    const reader = upstream.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_FETCH_IMAGE_BYTES) {
        controller.abort();
        throw new Error("Ảnh quá lớn để phân tích bằng AI (tối đa 10MB)");
      }
      chunks.push(value);
    }

    const fullBuffer = Buffer.concat(chunks);
    const detectedMime = detectImageMimeFromBuffer(fullBuffer);

    // Chấp nhận nếu header là image/* hoặc magic bytes xác nhận là ảnh (phòng trường hợp R2/CDN trả application/octet-stream)
    const mimeType =
      detectedMime || (/^image\/[a-z0-9.+-]+$/i.test(headerMime) ? headerMime : null);

    if (!mimeType) {
      throw new Error(
        `URL không trả về dữ liệu hình ảnh hợp lệ (Content-Type: ${headerMime || "unknown"}).`
      );
    }

    return {
      data: fullBuffer.toString("base64"),
      mimeType,
    };
  } finally {
    clearTimeout(timer);
  }
}

function slugifyFileName(rawName: string, extension = ".webp"): string {
  const cleanExt = extension.startsWith(".") ? extension.toLowerCase() : `.${extension.toLowerCase()}`;
  const withoutExt = (rawName || "")
    .trim()
    .replace(/\.(webp|png|jpe?g|gif|avif|svg)$/i, "");

  const slug = withoutExt
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 75)
    .replace(/-+$/, "");

  return `${slug || `bt-academy-image-${Date.now().toString().slice(-6)}`}${cleanExt}`;
}

async function callGeminiVision(
  prompt: string,
  imageBase64: string,
  mimeType: string,
  apiKey: string
): Promise<string> {
  const models = [
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-2.0-flash",
    "gemini-3-flash-preview",
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
  ];
  let lastError = "";

  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000);

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: imageBase64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.35,
            responseMimeType: "application/json",
          },
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (res.ok && text) {
        return text;
      }

      lastError = data?.error?.message || `Model ${model} trả về mã ${res.status}`;
      console.warn(`Gemini Vision model ${model} issue:`, lastError);
    } catch (err: any) {
      lastError = err?.message || `Lỗi kết nối tới ${model}`;
      console.warn(`Gemini Vision model ${model} fetch exception:`, lastError);
    }
  }

  throw new Error(lastError || "Tất cả các mô hình Gemini Vision đều không phản hồi.");
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ error: `Method ${req.method} not allowed` });
  }

  if (!(await requireAdmin(req, res))) return;

  const apiKey = process.env.GEMINI_API_KEY?.trim() || "";
  if (!apiKey) {
    return res.status(500).json({
      error: "Chưa cấu hình GEMINI_API_KEY trong file .env.",
    });
  }

  const {
    imageBase64,
    mimeType,
    imageUrl,
    postTitle,
    focusKeyword,
    extension = ".webp",
  } = req.body || {};

  try {
    let resolvedBase64 = "";
    let resolvedMime = "image/jpeg";

    if (typeof imageBase64 === "string" && imageBase64.trim()) {
      const dataUrlMatch = imageBase64.trim().match(/^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i);
      if (dataUrlMatch) {
        resolvedMime = dataUrlMatch[1];
        resolvedBase64 = dataUrlMatch[2];
      } else {
        resolvedMime =
          typeof mimeType === "string" && /^image\/[a-z0-9.+-]+$/i.test(mimeType)
            ? mimeType
            : "image/jpeg";
        resolvedBase64 = imageBase64.trim();
      }
    } else if (typeof imageUrl === "string" && imageUrl.trim()) {
      const fetched = await fetchImageAsBase64(imageUrl.trim());
      resolvedBase64 = fetched.data;
      resolvedMime = fetched.mimeType;
    } else {
      return res.status(400).json({
        error: "Thiếu dữ liệu hình ảnh (imageBase64 hoặc imageUrl).",
      });
    }

    const cleanTitle = typeof postTitle === "string" ? postTitle.trim() : "";
    const cleanKeyword = typeof focusKeyword === "string" ? focusKeyword.trim() : "";

    const contextLines = [
      cleanTitle ? `- Tiêu đề bài viết liên quan: "${cleanTitle}"` : "",
      cleanKeyword ? `- Từ khóa SEO chính của bài viết: "${cleanKeyword}"` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const prompt = `Bạn là chuyên gia SEO hình ảnh và biên tập nội dung tiếng Việt cho BT Academy (Học viện đào tạo MC, phát thanh viên, luyện giọng nói, thuyết trình và kỹ năng giao tiếp).

Hãy quan sát thật kỹ hình ảnh đính kèm${contextLines ? " và tham khảo ngữ cảnh bài viết bên dưới" : ""} để tạo ra 3 thông tin chuẩn SEO:
${contextLines ? `${contextLines}\n` : ""}
1. "fileName": Tên file ảnh chuẩn SEO tiếng Việt KHÔNG DẤU, chữ thường, các từ nối bằng dấu gạch ngang (-), ngắn gọn 4-9 từ mô tả đúng nội dung ảnh (KHÔNG kèm đuôi mở rộng như .webp hay .jpg, KHÔNG chứa ký tự đặc biệt). Ví dụ: "hoc-vien-thuc-hanh-dan-chuong-trinh-bt-academy".
2. "alt": Thẻ Alt text chuẩn SEO bằng tiếng Việt CÓ DẤU (khoảng 60-125 ký tự), mô tả chính xác, tự nhiên những gì đang hiển thị trong ảnh. KHÔNG bắt đầu bằng các cụm thừa như "Hình ảnh về...", "Ảnh chụp...". Nếu phù hợp với nội dung ảnh và ngữ cảnh, lồng ghép tự nhiên từ khóa chính hoặc "BT Academy".
3. "caption": Chú thích (Caption) hiển thị bên dưới ảnh trong bài viết bằng tiếng Việt CÓ DẤU (1 câu ngắn gọn, tự nhiên, giàu thông tin, khoảng 60-140 ký tự), khác cách diễn đạt một chút so với Alt text để người đọc thấy cuốn hút.

BẮT BUỘC trả về DUY NHẤT một JSON object hợp lệ, KHÔNG bọc trong markdown \`\`\`json, KHÔNG thêm bất kỳ lời giải thích nào khác:
{
  "fileName": "...",
  "alt": "...",
  "caption": "..."
}`;

    const rawText = await callGeminiVision(prompt, resolvedBase64, resolvedMime, apiKey);
    let cleanJson = rawText.replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();
    const jsonMatch = cleanJson.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      cleanJson = jsonMatch[0];
    }

    const parsed = JSON.parse(cleanJson);
    const safeExt =
      typeof extension === "string" && /^\.?[a-z0-9]{2,5}$/i.test(extension.trim())
        ? extension.trim()
        : ".webp";

    const fileName = slugifyFileName(parsed?.fileName || parsed?.alt || "", safeExt);
    const alt = String(parsed?.alt || "").trim().replace(/^["']|["']$/g, "");
    const caption = String(parsed?.caption || "").trim().replace(/^["']|["']$/g, "");

    if (!alt && !caption) {
      throw new Error("Gemini AI không trả về được mô tả hợp lệ cho hình ảnh này.");
    }

    return res.status(200).json({
      fileName,
      alt: alt || caption,
      caption: caption || alt,
    });
  } catch (error: any) {
    console.error("Lỗi Gemini Vision image-metadata:", error);
    const msg = error?.message || "";
    let userMsg = msg;
    if (msg.includes("API key not valid") || msg.includes("UNAUTHENTICATED")) {
      userMsg =
        "API Key Gemini không hợp lệ. Vui lòng kiểm tra GEMINI_API_KEY trong file .env rồi khởi động lại server.";
    }
    return res.status(500).json({
      error: userMsg || "Không thể phân tích hình ảnh bằng Gemini AI. Vui lòng thử lại sau.",
    });
  }
}
