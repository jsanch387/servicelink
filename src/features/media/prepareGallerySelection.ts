import { HeicConverterService } from './heic-converter.service';
import { prepareImageForUpload } from './prepareImageForUpload';

export type GallerySelection =
  | { success: true; file: File; previewUrl: string }
  | { success: false; error: string };

/** iPhone photos need a JPEG before the browser can show them. */
export function gallerySelectionNeedsPrepare(file: File): boolean {
  return HeicConverterService.isHeicFile(file);
}

/** JPEG, PNG, WebP, and iPhone HEIC/HEIF photos. */
export function isGalleryUploadFile(file: File): boolean {
  return (
    file.type.startsWith('image/') || HeicConverterService.isHeicFile(file)
  );
}

/**
 * HEIC cannot be drawn by the browser. Convert and shrink it before preview
 * so the grid shows the photo that will be saved. Other images preview as-is.
 */
export async function prepareGallerySelection(
  file: File
): Promise<GallerySelection> {
  if (!gallerySelectionNeedsPrepare(file)) {
    return {
      success: true,
      file,
      previewUrl: URL.createObjectURL(file),
    };
  }

  const prepared = await prepareImageForUpload(file, 'portfolio');
  if (!prepared.success) {
    return { success: false, error: prepared.error };
  }

  return {
    success: true,
    file: prepared.file,
    previewUrl: URL.createObjectURL(prepared.file),
  };
}
