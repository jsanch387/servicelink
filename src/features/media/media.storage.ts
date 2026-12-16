/**
 * Media Storage Utilities
 *
 * Handles Supabase Storage operations for media files.
 * Provides upload, delete, and URL generation functionality.
 */

import { createClient } from '@/libs/supabase';
import {
  extractMediaTypeFromPath,
  generateStoragePath,
  storagePathForPreparedFile,
} from './media.paths';
import { MEDIA_CONFIG, MediaType, UploadResult } from './media.types';
import {
  PREPARE_IMAGE_ERROR,
  prepareImageForUpload,
} from './prepareImageForUpload';

export class MediaStorage {
  private static supabase = createClient();

  /**
   * Browser cache for a stored photo. Each upload gets a new path and is never
   * overwritten, so a later visit can reuse the file instead of downloading it.
   * Supabase serves this as `Cache-Control: public, max-age=31536000`.
   */
  private static readonly cacheControl = '31536000';

  /**
   * Uploads one logo, cover, or gallery file.
   * Converts HEIC to JPEG, shrinks the pixels, then stores that single file.
   */
  static async uploadFile(
    file: File,
    storagePath: string,
    _onProgress?: (_progress: number) => void
  ): Promise<UploadResult> {
    try {
      if (file.size > MEDIA_CONFIG.maxFileSize) {
        return {
          success: false,
          error: `File size must be less than ${MEDIA_CONFIG.maxFileSize / (1024 * 1024)}MB`,
        };
      }

      const mediaType = extractMediaTypeFromPath(storagePath);
      if (!mediaType) {
        return { success: false, error: PREPARE_IMAGE_ERROR };
      }

      const prepared = await prepareImageForUpload(file, mediaType);
      if (!prepared.success) {
        return { success: false, error: prepared.error };
      }

      const finalPath = storagePathForPreparedFile(storagePath, prepared.file);
      return this.uploadFileDirect(prepared.file, finalPath);
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Upload failed',
      };
    }
  }

  /**
   * Gets public URL for a storage path with cache-busting
   */
  static getPublicUrl(
    storagePath: string,
    useCacheBuster: boolean = true
  ): string {
    const { data } = this.supabase.storage
      .from(MEDIA_CONFIG.bucketName)
      .getPublicUrl(storagePath);

    // Add cache-buster to prevent CDN caching issues after deletions/updates
    if (useCacheBuster) {
      return `${data.publicUrl}?v=${Date.now()}`;
    }

    return data.publicUrl;
  }

  /**
   * Deletes a single file from storage
   */
  static async deleteFile(
    storagePath: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabase.storage
        .from(MEDIA_CONFIG.bucketName)
        .remove([storagePath]);

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete file',
      };
    }
  }

  /**
   * Deletes multiple files from storage
   */
  static async deleteFiles(
    storagePaths: string[]
  ): Promise<{ success: boolean; error?: string }> {
    if (storagePaths.length === 0) {
      return { success: true };
    }

    try {
      const { error } = await this.supabase.storage
        .from(MEDIA_CONFIG.bucketName)
        .remove(storagePaths);

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (error) {
      return {
        success: false,
        error:
          error instanceof Error ? error.message : 'Failed to delete files',
      };
    }
  }

  /**
   * Validates a file before upload
   */
  private static validateFile(file: File): {
    isValid: boolean;
    error?: string;
  } {
    // Check file size
    if (file.size > MEDIA_CONFIG.maxFileSize) {
      return {
        isValid: false,
        error: `File size must be less than ${MEDIA_CONFIG.maxFileSize / (1024 * 1024)}MB`,
      };
    }

    // Check file type
    if (!MEDIA_CONFIG.allowedTypes.includes(file.type)) {
      return {
        isValid: false,
        error: `File type must be one of: ${MEDIA_CONFIG.allowedTypes.join(', ')}`,
      };
    }

    return { isValid: true };
  }

  /**
   * Uploads multiple files with progress tracking.
   * Each file is converted and shrunk the same way as `uploadFile`.
   */
  static async uploadMultipleFiles(
    files: File[],
    businessId: string,
    mediaType: MediaType,
    onProgress?: (_fileIndex: number, _progress: number) => void
  ): Promise<UploadResult[]> {
    const results: UploadResult[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const storagePath = generateStoragePath(businessId, mediaType, file);
      const result = await this.uploadFile(file, storagePath);
      onProgress?.(i, 100);
      results.push(result);
    }

    return results;
  }

  /**
   * Uploads an already prepared file. Callers must shrink before this.
   */
  private static async uploadFileDirect(
    file: File,
    storagePath: string
  ): Promise<UploadResult> {
    try {
      // Validate file
      const validation = this.validateFile(file);
      if (!validation.isValid) {
        return {
          success: false,
          error: validation.error,
        };
      }

      // Upload file
      const { data, error } = await this.supabase.storage
        .from(MEDIA_CONFIG.bucketName)
        .upload(storagePath, file, {
          cacheControl: this.cacheControl,
          upsert: false,
        });

      if (error) {
        return {
          success: false,
          error: error.message,
        };
      }

      // Generate public URL
      const publicUrl = this.getPublicUrl(storagePath, false);

      return {
        success: true,
        storagePath: data.path,
        publicUrl,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Upload failed',
      };
    }
  }
}
