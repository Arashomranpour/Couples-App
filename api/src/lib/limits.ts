/** Per-couple photo storage (full-size + thumbnails). Change here to offer bigger plans later. */
export const STORAGE_LIMIT_BYTES = (Number(process.env.STORAGE_LIMIT_MB) || 2048) * 1024 * 1024;
/** Largest single image the app accepts (the browser shrinks photos to ~0.3–1 MB, so this is generous). */
export const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
export const MAX_PHOTOS_PER_PRESIGN = 10;
/** Upload requests allowed per couple per day, to stop runaway scripts. */
export const DAILY_UPLOADS = 600;
export const TERMS_VERSION = '2026-12-08';
export const WYR_COUNT = 500;
