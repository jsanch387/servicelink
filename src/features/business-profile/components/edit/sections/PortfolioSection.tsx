'use client';

import { Button, GlassCard } from '@/components/shared';
import { ROUTES } from '@/constants/routes';
import { CompleteBusinessProfile } from '@/features/business-profile/types/businessProfile';
import { ImageFormData } from '@/features/business-profile/utils/editing/editingHelpers';
import {
  getWorkPhotoSrc,
  getWorkPhotoThumbSrc,
} from '@/features/business-profile/utils/workPhotoSrc';
import {
  FREE_MAX_PORTFOLIO_IMAGES,
  PRO_MAX_PORTFOLIO_IMAGES,
} from '@/features/pricing/types';
import {
  gallerySelectionNeedsPrepare,
  isGalleryUploadFile,
  prepareGallerySelection,
} from '@/features/media/prepareGallerySelection';
import {
  CameraIcon,
  ExclamationTriangleIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import Image from 'next/image';
import React, { useRef, useState } from 'react';

interface PortfolioSectionProps {
  images: ImageFormData[];
  onImagesChange: (images: ImageFormData[]) => void;
  onFilesChange: (files: File[]) => void;
  businessProfile: CompleteBusinessProfile;
  isLoading: boolean;
  /** When true, show upgrade CTA when at image limit (free tier). */
  isFreeTier?: boolean;
}

const GALLERY_PREVIEW_FALLBACK =
  'https://placehold.co/400x400/374151/E5E7EB?text=No+Preview';

function galleryEditorPreviewSrc(image: ImageFormData): string {
  const src = getWorkPhotoSrc(image);
  if (!src) return GALLERY_PREVIEW_FALLBACK;
  return getWorkPhotoThumbSrc(src);
}

// Smart Image Preview Component with Mobile-First Design
const SmartImagePreview: React.FC<{
  src: string;
  alt: string;
  onRemove: () => void;
}> = ({ src, alt, onRemove }) => {
  const [showConfirmation, setShowConfirmation] = useState(false);

  const handleRemoveClick = () => {
    setShowConfirmation(true);
  };

  const confirmRemove = () => {
    onRemove();
    setShowConfirmation(false);
  };

  return (
    <div className="relative group">
      {/* Fixed Square Container - Always maintains consistent size */}
      <div className="aspect-square w-full rounded-xl overflow-hidden border border-white/10 bg-white/[0.02]">
        <Image
          src={src}
          alt={alt}
          width={400}
          height={400}
          className="h-full w-full object-cover"
          unoptimized={
            src.startsWith('http') ||
            src.startsWith('blob:') ||
            src.startsWith('data:')
          }
          loading="lazy"
          decoding="async"
          sizes="(max-width: 640px) 33vw, (max-width: 1024px) 25vw, 20vw"
          onError={e => {
            e.currentTarget.src =
              'https://placehold.co/400x400/374151/E5E7EB?text=No+Preview';
          }}
        />
      </div>

      <button
        type="button"
        onClick={handleRemoveClick}
        className="absolute right-1.5 top-1.5 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-black/70 text-white hover:bg-black/85"
        aria-label="Remove image"
      >
        <XMarkIcon className="h-4 w-4" />
      </button>

      {showConfirmation ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-xl bg-black/80 p-2">
          <p className="text-center text-xs font-medium text-white">Remove?</p>
          <div className="flex w-full gap-1">
            <button
              type="button"
              onClick={() => setShowConfirmation(false)}
              className="min-h-9 flex-1 cursor-pointer rounded-lg bg-white/15 text-xs font-medium text-white hover:bg-white/25"
            >
              Keep
            </button>
            <button
              type="button"
              onClick={confirmRemove}
              className="min-h-9 flex-1 cursor-pointer rounded-lg bg-red-600 text-xs font-medium text-white hover:bg-red-500"
            >
              Remove
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

// Enhanced Upload Component with Better UX
const EnhancedImageUpload: React.FC<{
  onImageSelect: (_file: File) => void;
  disabled: boolean;
  maxCount: number;
  isPreparing?: boolean;
  variant?: 'zone' | 'tile';
}> = ({
  onImageSelect,
  disabled,
  maxCount,
  isPreparing = false,
  variant = 'zone',
}) => {
  const [dragActive, setDragActive] = useState(false);
  const busy = disabled || isPreparing;

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onImageSelect(file);
    }
    event.target.value = '';
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      onImageSelect(e.dataTransfer.files[0]);
    }
  };

  const zoneClass =
    variant === 'tile'
      ? 'aspect-square min-h-0 p-2'
      : 'min-h-[120px] p-5 sm:min-h-[140px] sm:p-6';

  return (
    <label
      className={`
        flex flex-col items-center justify-center w-full rounded-xl border-2 border-dashed touch-manipulation transition duration-200
        ${zoneClass}
        ${
          busy
            ? 'cursor-not-allowed border-white/10 bg-white/[0.02] opacity-50'
            : dragActive
              ? 'cursor-pointer border-white/30 bg-white/[0.04]'
              : 'cursor-pointer border-white/10 bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04] active:bg-white/[0.06]'
        }
      `}
      htmlFor="portfolio-file-upload"
      onDragEnter={handleDrag}
      onDragLeave={handleDrag}
      onDragOver={handleDrag}
      onDrop={handleDrop}
    >
      <CameraIcon
        className={`flex-shrink-0 text-white/60 ${
          variant === 'tile' ? 'h-6 w-6' : 'mb-2 h-9 w-9 sm:h-10 sm:w-10'
        }`}
      />
      <p
        className={`font-medium text-white ${
          variant === 'tile' ? 'mt-1 text-xs' : 'text-sm'
        }`}
      >
        {isPreparing
          ? 'Preparing…'
          : dragActive
            ? 'Drop here'
            : variant === 'tile'
              ? 'Add'
              : 'Add photo'}
      </p>
      {variant === 'zone' ? (
        <p className="mt-0.5 text-xs text-white/60">
          {isPreparing
            ? 'Converting this iPhone photo'
            : `JPG or PNG, up to ${maxCount}`}
        </p>
      ) : null}
      <input
        id="portfolio-file-upload"
        type="file"
        accept="image/*,.heic,.heif"
        className="hidden"
        onChange={handleFileChange}
        disabled={disabled || isPreparing}
      />
    </label>
  );
};

export const PortfolioSection: React.FC<PortfolioSectionProps> = ({
  images,
  onImagesChange,
  onFilesChange,
  businessProfile: _businessProfile,
  isLoading,
  isFreeTier = false,
}) => {
  const [isPreparing, setIsPreparing] = useState(false);
  const [selectError, setSelectError] = useState<string | null>(null);
  const preparingRef = useRef(false);
  const selectedFilesRef = useRef<File[]>([]);
  const imagesRef = useRef(images);
  imagesRef.current = images;

  const publishSelectedFiles = (next: File[]) => {
    selectedFilesRef.current = next;
    onFilesChange(next);
  };
  const maxImages = isFreeTier
    ? FREE_MAX_PORTFOLIO_IMAGES
    : PRO_MAX_PORTFOLIO_IMAGES;

  const handleImageSelect = async (file: File) => {
    if (preparingRef.current) return;

    if (imagesRef.current.length >= maxImages) {
      setSelectError(`You can add up to ${maxImages} photos.`);
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setSelectError('That photo is over 10MB.');
      return;
    }

    if (!isGalleryUploadFile(file)) {
      setSelectError('Choose a photo to add.');
      return;
    }

    const heic = gallerySelectionNeedsPrepare(file);

    if (heic) {
      preparingRef.current = true;
      setIsPreparing(true);
      setSelectError(null);
    }

    try {
      const prepared = await prepareGallerySelection(file);
      if (!prepared.success) {
        setSelectError(prepared.error);
        return;
      }

      setSelectError(null);
      publishSelectedFiles([...selectedFilesRef.current, prepared.file]);

      const currentImages = imagesRef.current;
      const previewImage: ImageFormData = {
        id: `preview-${Date.now()}`,
        storage_path: '',
        position: currentImages.length + 1,
        preview_url: prepared.previewUrl,
        file_type: prepared.file.type,
        original_type: file.type,
      };

      onImagesChange([...currentImages, previewImage]);
    } catch {
      setSelectError(
        'Could not prepare this image for upload. Try a different photo.'
      );
    } finally {
      if (heic) {
        preparingRef.current = false;
        setIsPreparing(false);
      }
    }
  };

  const removeImage = (index: number) => {
    const imageToRemove = images[index];

    // If it's a preview image, remove from selected files
    if (imageToRemove.id?.toString().startsWith('preview-')) {
      const previewIndex = images
        .filter(img => img.id?.toString().startsWith('preview-'))
        .indexOf(imageToRemove);
      if (previewIndex >= 0) {
        publishSelectedFiles(
          selectedFilesRef.current.filter((_, i) => i !== previewIndex)
        );
      }
    }

    // Clean up preview URL to prevent memory leaks
    if (imageToRemove.preview_url) {
      URL.revokeObjectURL(imageToRemove.preview_url);
    }

    // Remove from images list
    onImagesChange(images.filter((_, i) => i !== index));
  };

  const hasReachedLimit = images.length >= maxImages;

  return (
    <div className="w-full max-w-full text-left">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium text-gray-200">Gallery</p>
        <p className="text-sm text-white/60">
          {images.length} of {maxImages}
        </p>
      </div>
      <p className="mt-1 text-sm text-white/60">
        Customers see these as they scroll the gallery. The first photos show up
        first.
      </p>

      <GlassCard
        padding="sm"
        rounded="rounded-xl"
        className="mt-3 w-full space-y-3"
      >
        {images.length === 0 && !hasReachedLimit ? (
          <EnhancedImageUpload
            onImageSelect={handleImageSelect}
            disabled={isLoading}
            maxCount={maxImages}
            isPreparing={isPreparing}
          />
        ) : null}

        {selectError ? (
          <p className="text-sm text-red-400">{selectError}</p>
        ) : null}

        {hasReachedLimit ? (
          <div className="space-y-3">
            <div className="flex items-start gap-3 rounded-lg bg-white/[0.04] p-3">
              <ExclamationTriangleIcon className="mt-0.5 h-5 w-5 flex-shrink-0 text-white/60" />
              <p className="text-sm text-white/60">
                {isFreeTier && images.length > FREE_MAX_PORTFOLIO_IMAGES
                  ? `Customers see only your first ${FREE_MAX_PORTFOLIO_IMAGES} photos. Upgrade to show all ${images.length}.`
                  : `You've reached ${maxImages} photos.${isFreeTier ? ' Upgrade to add more.' : ' Remove one to add another.'}`}
              </p>
            </div>
            {isFreeTier ? (
              <Button
                href={ROUTES.DASHBOARD.UPGRADE}
                variant="inverse"
                className="w-full sm:w-auto"
              >
                {images.length > FREE_MAX_PORTFOLIO_IMAGES
                  ? 'Upgrade to show all photos'
                  : 'Upgrade to add more photos'}
              </Button>
            ) : null}
          </div>
        ) : null}

        {images.length > 0 ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
            {!hasReachedLimit ? (
              <EnhancedImageUpload
                onImageSelect={handleImageSelect}
                disabled={isLoading}
                maxCount={maxImages}
                isPreparing={isPreparing}
                variant="tile"
              />
            ) : null}
            {images.map((image, index) => (
              <SmartImagePreview
                key={image.id || index}
                src={galleryEditorPreviewSrc(image)}
                alt={`Gallery image ${index + 1}`}
                onRemove={() => removeImage(index)}
              />
            ))}
          </div>
        ) : null}
      </GlassCard>
    </div>
  );
};
