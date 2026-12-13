import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { config } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Image storage abstraction.
 *  - CLOUDINARY (production): used automatically when all three CLOUDINARY_* variables are set.
 *  - LOCAL (development fallback): files are written to backend/uploads and served at /uploads.
 * Only URLs + metadata are stored in PostgreSQL, never image binaries.
 */
export const storageProvider = config.cloudinaryEnabled ? 'CLOUDINARY' : 'LOCAL';
export const uploadRoot = path.resolve(config.UPLOAD_DIR);

if (config.cloudinaryEnabled) {
  cloudinary.config({
    cloud_name: config.CLOUDINARY_CLOUD_NAME,
    api_key: config.CLOUDINARY_API_KEY,
    api_secret: config.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

const uploadToCloudinary = (buffer, folder) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: `${config.CLOUDINARY_FOLDER}/${folder}`, resource_type: 'image', allowed_formats: ['jpg', 'jpeg', 'png', 'webp'] },
      (err, result) => (err ? reject(err) : resolve(result)),
    );
    stream.end(buffer);
  });

/** @returns {Promise<{url:string, publicId:string, provider:'CLOUDINARY'|'LOCAL'}>} */
export const uploadImage = async (file, folder) => {
  try {
    if (storageProvider === 'CLOUDINARY') {
      const r = await uploadToCloudinary(file.buffer, folder);
      return { url: r.secure_url, publicId: r.public_id, provider: 'CLOUDINARY' };
    }
    const key = `${folder}/${crypto.randomUUID()}.${file.detectedExt || 'jpg'}`;
    const dest = path.join(uploadRoot, key);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, file.buffer);
    return { url: `/uploads/${key}`, publicId: key, provider: 'LOCAL' };
  } catch (err) {
    if (!config.isTest) console.error('Image upload failed:', err?.message);
    throw new ApiError(502, 'IMAGE_UPLOAD_FAILED', 'Image upload failed. Please try again.');
  }
};

export const uploadImages = async (files, folder) => {
  const results = await Promise.allSettled(files.map((f) => uploadImage(f, folder)));
  const ok = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  if (ok.length !== files.length) {
    await deleteImages(ok); // roll back partial uploads so nothing is orphaned
    throw new ApiError(502, 'IMAGE_UPLOAD_FAILED', 'One or more images failed to upload. Please try again.');
  }
  return ok;
};

/** Best-effort delete; failures are logged, never thrown (DB state is the source of truth). */
export const deleteImage = async ({ publicId, provider }) => {
  if (!publicId) return;
  try {
    if (provider === 'CLOUDINARY') {
      if (config.cloudinaryEnabled) await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
    } else {
      const target = path.resolve(uploadRoot, publicId);
      if (!target.startsWith(uploadRoot + path.sep)) return; // path traversal guard
      await fs.rm(target, { force: true });
    }
  } catch (err) {
    if (!config.isTest) console.warn(`Could not delete image ${publicId}:`, err?.message);
  }
};

export const deleteImages = (items) => Promise.all(items.map(deleteImage));
