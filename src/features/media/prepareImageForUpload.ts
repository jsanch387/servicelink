import { HeicConverterService } from './heic-converter.service';
import type { MediaType } from './media.types';

/** Longest edge stored for a new gallery photo. The lightbox still requests 1200. */
export const STORED_GALLERY_MAX_EDGE = 1600;
/** Longest edge stored for a new cover. The page still requests 1080. */
export const STORED_COVER_MAX_EDGE = 1600;
/** Longest edge stored for a new logo. The page still requests 256. */
export const STORED_LOGO_MAX_EDGE = 512;
/** Stored JPEG quality. Display transforms apply their own quality on top. */
export const STORED_JPEG_QUALITY = 0.85;

export const PREPARE_IMAGE_ERROR =
  'Could not prepare this image for upload. Try a different photo.';

export type StoredImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export type StoredImagePlan = {
  width: number;
  height: number;
  mimeType: StoredImageMime;
  quality?: number;
  passthrough: boolean;
};

export type PrepareImageResult =
  | { success: true; file: File }
  | { success: false; error: string };

function normalizeStoredMime(mimeType: string): StoredImageMime {
  const mime = mimeType.toLowerCase();
  if (mime === 'image/png') return 'image/png';
  if (mime === 'image/webp') return 'image/webp';
  return 'image/jpeg';
}

function maxEdgeFor(mediaType: MediaType): number {
  if (mediaType === 'logo') return STORED_LOGO_MAX_EDGE;
  if (mediaType === 'banner') return STORED_COVER_MAX_EDGE;
  return STORED_GALLERY_MAX_EDGE;
}

/**
 * Decides the stored size and format. Does not enlarge.
 * Gallery and cover are JPEG. Logos keep PNG or WebP so transparency survives.
 */
export function planStoredImage(input: {
  width: number;
  height: number;
  mimeType: string;
  mediaType: MediaType;
}): StoredImagePlan {
  const sourceMime = normalizeStoredMime(input.mimeType);
  const outputMime = input.mediaType === 'logo' ? sourceMime : 'image/jpeg';
  const longEdge = Math.max(input.width, input.height);
  const maxEdge = maxEdgeFor(input.mediaType);
  const scale = longEdge > maxEdge ? maxEdge / longEdge : 1;
  const passthrough = scale === 1 && outputMime === sourceMime;

  return {
    width: Math.max(1, Math.round(input.width * scale)),
    height: Math.max(1, Math.round(input.height * scale)),
    mimeType: outputMime,
    quality:
      passthrough || outputMime === 'image/png'
        ? undefined
        : STORED_JPEG_QUALITY,
    passthrough,
  };
}

async function decodeOrientedBitmap(file: File): Promise<ImageBitmap | null> {
  if (typeof createImageBitmap !== 'function') return null;
  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: 'from-image',
    });
    if (!bitmap.width || !bitmap.height) {
      bitmap.close();
      return null;
    }
    return bitmap;
  } catch {
    return null;
  }
}

function encodeBitmap(
  bitmap: ImageBitmap,
  plan: StoredImagePlan
): Promise<File | null> {
  if (typeof document === 'undefined') return Promise.resolve(null);

  const canvas = document.createElement('canvas');
  canvas.width = plan.width;
  canvas.height = plan.height;
  const context = canvas.getContext('2d');
  if (!context) return Promise.resolve(null);

  if (plan.mimeType === 'image/jpeg') {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, plan.width, plan.height);
  }
  context.drawImage(bitmap, 0, 0, plan.width, plan.height);

  const extension =
    plan.mimeType === 'image/png'
      ? 'png'
      : plan.mimeType === 'image/webp'
        ? 'webp'
        : 'jpg';

  return new Promise(resolve => {
    if (typeof canvas.toBlob !== 'function') {
      resolve(null);
      return;
    }
    canvas.toBlob(
      blob => {
        if (!blob) {
          resolve(null);
          return;
        }
        resolve(
          new File([blob], `photo.${extension}`, { type: plan.mimeType })
        );
      },
      plan.mimeType,
      plan.quality
    );
  });
}

/**
 * HEIC becomes JPEG first. Then the file is shrunk for storage.
 * A failed shrink returns no file, so the caller must not upload the original.
 */
export async function prepareImageForUpload(
  file: File,
  mediaType: MediaType
): Promise<PrepareImageResult> {
  let bitmap: ImageBitmap | null = null;
  try {
    const conversion = await HeicConverterService.processFile(file);
    if (!conversion.success || !conversion.jpegFile) {
      return {
        success: false,
        error: conversion.error || PREPARE_IMAGE_ERROR,
      };
    }

    const processed = conversion.jpegFile;
    bitmap = await decodeOrientedBitmap(processed);
    if (!bitmap) {
      return { success: false, error: PREPARE_IMAGE_ERROR };
    }

    const plan = planStoredImage({
      width: bitmap.width,
      height: bitmap.height,
      mimeType: processed.type || 'image/jpeg',
      mediaType,
    });

    if (plan.passthrough) {
      return { success: true, file: processed };
    }

    const encoded = await encodeBitmap(bitmap, plan);
    if (!encoded) {
      return { success: false, error: PREPARE_IMAGE_ERROR };
    }

    return { success: true, file: encoded };
  } catch {
    return { success: false, error: PREPARE_IMAGE_ERROR };
  } finally {
    try {
      bitmap?.close();
    } catch {
      // The bitmap was already released.
    }
  }
}
