import axios from "axios";

export interface AiImageMetadataResult {
  fileName: string;
  alt: string;
  caption: string;
}

export interface RequestAiImageMetadataOptions {
  file?: File | null;
  imageElement?: HTMLImageElement | null;
  crop?: { x: number; y: number; w: number; h: number };
  imageUrl?: string;
  postTitle?: string;
  focusKeyword?: string;
  extension?: string;
}

const MAX_AI_IMAGE_SIDE = 1024;

function canvasToCompactJpeg(
  source: HTMLImageElement,
  crop?: { x: number; y: number; w: number; h: number }
): string {
  const sx = crop ? crop.x : 0;
  const sy = crop ? crop.y : 0;
  const sw = crop ? Math.max(1, crop.w) : source.naturalWidth || source.width;
  const sh = crop ? Math.max(1, crop.h) : source.naturalHeight || source.height;

  const scale = Math.min(1, MAX_AI_IMAGE_SIDE / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement("canvas");
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Không thể khởi tạo Canvas");
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, dw, dh);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, dw, dh);
  return canvas.toDataURL("image/jpeg", 0.82);
}

function fileToCompactJpeg(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const dataUrl = canvasToCompactJpeg(img);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        // Fallback đọc trực tiếp bằng FileReader nếu ảnh là SVG hoặc không vẽ canvas được
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(err);
        reader.readAsDataURL(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Không thể đọc file ảnh"));
      reader.readAsDataURL(file);
    };
    img.src = objectUrl;
  });
}

export async function generateAiImageMetadata(
  options: RequestAiImageMetadataOptions
): Promise<AiImageMetadataResult> {
  let imageBase64: string | undefined;

  if (options.file) {
    imageBase64 = await fileToCompactJpeg(options.file);
  } else if (options.imageElement) {
    try {
      imageBase64 = canvasToCompactJpeg(options.imageElement, options.crop);
    } catch {
      imageBase64 = undefined;
    }
  }

  const payload: Record<string, any> = {
    postTitle: options.postTitle || "",
    focusKeyword: options.focusKeyword || "",
    extension: options.extension || ".webp",
  };

  if (imageBase64) {
    payload.imageBase64 = imageBase64;
  } else if (options.imageUrl) {
    payload.imageUrl = options.imageUrl;
  } else {
    throw new Error("Không có dữ liệu hình ảnh để phân tích bằng AI");
  }

  const { data } = await axios.post("/api/ai/image-metadata", payload, {
    timeout: 40000,
  });

  return {
    fileName: data.fileName || "",
    alt: data.alt || "",
    caption: data.caption || "",
  };
}
