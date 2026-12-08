import { put } from "@vercel/blob";
import { writeFile, mkdir } from "fs/promises";
import path from "path";

/**
 * Uploads to Vercel Blob when configured (production). Falls back to writing
 * into public/uploads for local development, where BLOB_READ_WRITE_TOKEN isn't set.
 */
export async function uploadPhoto(
  fileName: string,
  data: Buffer,
  contentType: string,
): Promise<string> {
  // SVG can carry script, so it is refused along with anything that is not a picture.
  if (!/^image\/(jpe?g|png|webp|gif|heic|heif|avif)$/i.test(contentType)) {
    throw new Error("Only photo files can be uploaded.");
  }

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(fileName, data, { access: "public", contentType });
    return blob.url;
  }

  const uploadsDir = path.join(process.cwd(), "public", "uploads");
  await mkdir(uploadsDir, { recursive: true });
  // The extension comes from the checked type, not from the uploaded name.
  const extension = contentType.split("/")[1].toLowerCase().replace("jpeg", "jpg");
  const baseName = fileName.replace(/\.[^.]*$/, "").replace(/[^a-zA-Z0-9_-]/g, "_");
  const uniqueName = `${Date.now()}-${baseName}.${extension}`;
  await writeFile(path.join(uploadsDir, uniqueName), data);
  return `/uploads/${uniqueName}`;
}
