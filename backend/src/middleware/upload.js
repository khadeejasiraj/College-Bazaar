import multer from 'multer';
import { config } from '../config/env.js';
import { ALLOWED_IMAGE_MIME } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';

const storage = multer.memoryStorage();

const fileFilter = (_req, file, cb) => {
  if (!ALLOWED_IMAGE_MIME.includes(file.mimetype)) {
    return cb(ApiError.badRequest('Only JPEG, JPG, PNG and WebP images are allowed.', 'INVALID_IMAGE'));
  }
  cb(null, true);
};

/** Checks the real file signature — the client-sent mimetype can be spoofed. */
const detectImageType = (buf) => {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
};

const verifySignatures = (req, _res, next) => {
  const files = req.files ? (Array.isArray(req.files) ? req.files : Object.values(req.files).flat()) : [];
  if (req.file) files.push(req.file);
  for (const f of files) {
    const ext = detectImageType(f.buffer);
    if (!ext) return next(ApiError.badRequest(`"${f.originalname}" is not a valid image file.`, 'INVALID_IMAGE'));
    f.detectedExt = ext;
  }
  next();
};

const wrap = (mw) => (req, res, next) =>
  mw(req, res, (err) => {
    if (!err) return next();
    if (err instanceof ApiError) return next(err);
    if (err instanceof multer.MulterError) {
      const map = {
        LIMIT_FILE_SIZE: [`Each image must be ${config.MAX_IMAGE_SIZE_MB} MB or smaller.`, 'IMAGE_TOO_LARGE'],
        LIMIT_FILE_COUNT: [`You can upload at most ${config.MAX_PRODUCT_IMAGES} images.`, 'TOO_MANY_IMAGES'],
        LIMIT_UNEXPECTED_FILE: [`Unexpected file field or more than ${config.MAX_PRODUCT_IMAGES} images.`, 'TOO_MANY_IMAGES'],
      };
      const [msg, code] = map[err.code] || ['Invalid file upload.', 'UPLOAD_ERROR'];
      return next(ApiError.badRequest(msg, code));
    }
    next(err);
  });

const limits = { fileSize: config.maxImageBytes, fields: 30, fieldSize: 20 * 1024 };

export const productImagesUpload = [
  wrap(multer({ storage, fileFilter, limits: { ...limits, files: config.MAX_PRODUCT_IMAGES } }).array('images', config.MAX_PRODUCT_IMAGES)),
  verifySignatures,
];

export const profileImageUpload = [
  wrap(multer({ storage, fileFilter, limits: { ...limits, files: 1 } }).single('profileImage')),
  verifySignatures,
];
