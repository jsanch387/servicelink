import { describe, expect, it } from 'vitest';
import { isGalleryUploadFile } from '../prepareGallerySelection';

describe('isGalleryUploadFile', () => {
  it('accepts a jpeg and an iPhone photo with an empty type', () => {
    expect(
      isGalleryUploadFile(
        new File([new Uint8Array([1])], 'photo.jpg', { type: 'image/jpeg' })
      )
    ).toBe(true);
    expect(
      isGalleryUploadFile(
        new File([new Uint8Array([1])], 'IMG_0760.HEIC', { type: '' })
      )
    ).toBe(true);
  });

  it('rejects a file that is not a photo', () => {
    expect(
      isGalleryUploadFile(
        new File([new Uint8Array([1])], 'notes.txt', { type: 'text/plain' })
      )
    ).toBe(false);
  });
});
