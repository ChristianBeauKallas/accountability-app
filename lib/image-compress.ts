// Browser-side photo resizing, run just before uploading to Supabase Storage.

export type CompressOptions = {
  maxEdge: number; // longest edge, in px; smaller images are never upscaled
  quality: number; // JPEG quality, 0–1
};

export const CHECKIN_PHOTO: CompressOptions = { maxEdge: 1600, quality: 0.82 };
export const AVATAR_PHOTO: CompressOptions = { maxEdge: 512, quality: 0.82 };

type Decoded = {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
};

function fromBitmap(bitmap: ImageBitmap): Decoded {
  return {
    source: bitmap,
    width: bitmap.width,
    height: bitmap.height,
    release: () => bitmap.close(),
  };
}

async function decodeWithImg(file: File): Promise<Decoded> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Couldn't decode image"));
      img.src = url;
    });
    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      // The URL has to outlive the draw: browsers may decode lazily.
      release: () => URL.revokeObjectURL(url),
    };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

// Decodes with EXIF orientation applied, so phone photos stay upright.
async function decode(file: File): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      return fromBitmap(await createImageBitmap(file, { imageOrientation: "from-image" }));
    } catch {
      /* options unsupported, or undecodable — try the next decoder */
    }
    try {
      return fromBitmap(await createImageBitmap(file));
    } catch {
      /* fall through to <img> */
    }
  }
  return decodeWithImg(file);
}

function isGif(file: File): boolean {
  return file.type === "image/gif" || /\.gif$/i.test(file.name);
}

// Returns a resized JPEG, or the original file when it can't be improved on:
// GIFs (a canvas would flatten the animation), decode/encode failures, and
// results that come out larger than the source. Never throws.
export async function compressImage(
  file: File,
  { maxEdge, quality }: CompressOptions,
): Promise<File> {
  if (isGif(file)) return file;

  let decoded: Decoded | null = null;
  let canvas: HTMLCanvasElement | null = null;
  try {
    decoded = await decode(file);
    const { source, width, height } = decoded;
    if (!width || !height) return file;

    const scale = Math.min(1, maxEdge / Math.max(width, height));
    canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    // JPEG has no alpha; without this, transparent areas would turn black.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

    const target = canvas;
    const blob = await new Promise<Blob | null>((resolve) =>
      target.toBlob(resolve, "image/jpeg", quality),
    );
    if (!blob || blob.type !== "image/jpeg" || blob.size > file.size) return file;

    const base = file.name.replace(/\.[^.]*$/, "") || "photo";
    return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  } finally {
    decoded?.release();
    // iOS Safari holds on to canvas memory until the canvas is resized.
    if (canvas) canvas.width = canvas.height = 0;
  }
}

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/avif": ".avif",
  "image/heic": ".heic",
  "image/heif": ".heif",
};

// Storage-path extension (with the dot) matching the file's content type,
// falling back to the one in its name, or "" if neither is known.
export function imageExtension(file: File): string {
  return EXTENSIONS[file.type] ?? file.name.match(/\.[a-z0-9]{1,5}$/i)?.[0].toLowerCase() ?? "";
}
