"use client";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/**
 * Compresses an uploaded poster image into a small JPEG/WebP data URL
 * suitable for inline storage in Firestore (strictly raster, never SVG).
 */
export async function compressPosterImage(file: File): Promise<string> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error("Please select a JPEG, PNG, or WebP image.");
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error("Source image must be under 15 MB.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image file."));
      el.src = objectUrl;
    });

    const maxDim = 480;
    let width = img.naturalWidth || maxDim;
    let height = img.naturalHeight || maxDim;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.max(1, Math.round((height / width) * maxDim));
        width = maxDim;
      } else {
        width = Math.max(1, Math.round((width / height) * maxDim));
        height = maxDim;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas image compression is unavailable.");
    }
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL("image/jpeg", 0.78);
    if (dataUrl.length > 320000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.55);
    }
    if (dataUrl.length > 345000) {
      throw new Error("Compressed poster is still too large. Choose a simpler image.");
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
