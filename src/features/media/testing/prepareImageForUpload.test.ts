import { afterEach, describe, expect, it, vi } from 'vitest';
import { storagePathForPreparedFile } from '../media.paths';
import {
  PREPARE_IMAGE_ERROR,
  STORED_JPEG_QUALITY,
  planStoredImage,
  prepareImageForUpload,
} from '../prepareImageForUpload';

const originalToBlob = HTMLCanvasElement.prototype.toBlob;

afterEach(() => {
  HTMLCanvasElement.prototype.toBlob = originalToBlob;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubBitmap(width: number, height: number) {
  const close = vi.fn();
  const decode = vi.fn(async () => ({ width, height, close }));
  vi.stubGlobal('createImageBitmap', decode);
  return { decode, close };
}

function stubCanvas(
  blob: Blob | null,
  onDraw?: (canvas: HTMLCanvasElement, type?: string, quality?: number) => void
) {
  const fillRect = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    fillStyle: '',
    fillRect,
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D);

  HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
    onDraw?.(this, type, quality);
    callback(blob);
  };

  return { fillRect };
}

describe('planStoredImage', () => {
  it('shrinks a gallery photo to a 1600px jpeg', () => {
    expect(
      planStoredImage({
        width: 4032,
        height: 3024,
        mimeType: 'image/jpeg',
        mediaType: 'portfolio',
      })
    ).toEqual({
      width: 1600,
      height: 1200,
      mimeType: 'image/jpeg',
      quality: STORED_JPEG_QUALITY,
      passthrough: false,
    });
  });

  it('shrinks a portrait gallery photo on the long edge', () => {
    expect(
      planStoredImage({
        width: 3024,
        height: 4032,
        mimeType: 'image/jpeg',
        mediaType: 'portfolio',
      })
    ).toMatchObject({
      width: 1200,
      height: 1600,
      mimeType: 'image/jpeg',
      passthrough: false,
    });
  });

  it('keeps a gallery jpeg that is already within 1600', () => {
    expect(
      planStoredImage({
        width: 1200,
        height: 800,
        mimeType: 'image/jpeg',
        mediaType: 'portfolio',
      })
    ).toEqual({
      width: 1200,
      height: 800,
      mimeType: 'image/jpeg',
      quality: undefined,
      passthrough: true,
    });
  });

  it('turns a small gallery png into a jpeg without enlarging it', () => {
    expect(
      planStoredImage({
        width: 800,
        height: 600,
        mimeType: 'image/png',
        mediaType: 'portfolio',
      })
    ).toEqual({
      width: 800,
      height: 600,
      mimeType: 'image/jpeg',
      quality: STORED_JPEG_QUALITY,
      passthrough: false,
    });
  });

  it('shrinks a cover the same way as a gallery photo', () => {
    expect(
      planStoredImage({
        width: 5000,
        height: 2000,
        mimeType: 'image/jpeg',
        mediaType: 'banner',
      })
    ).toMatchObject({
      width: 1600,
      height: 640,
      mimeType: 'image/jpeg',
      passthrough: false,
    });
  });

  it('shrinks a png logo to 512 and keeps png', () => {
    expect(
      planStoredImage({
        width: 2000,
        height: 1000,
        mimeType: 'image/png',
        mediaType: 'logo',
      })
    ).toEqual({
      width: 512,
      height: 256,
      mimeType: 'image/png',
      quality: undefined,
      passthrough: false,
    });
  });

  it('keeps a small png logo as-is', () => {
    expect(
      planStoredImage({
        width: 200,
        height: 200,
        mimeType: 'image/png',
        mediaType: 'logo',
      }).passthrough
    ).toBe(true);
  });

  it('does not drop a 1px edge when scaling a very wide photo', () => {
    expect(
      planStoredImage({
        width: 1,
        height: 10000,
        mimeType: 'image/jpeg',
        mediaType: 'portfolio',
      })
    ).toMatchObject({ width: 1, height: 1600 });
  });
});

describe('prepareImageForUpload', () => {
  it('encodes a camera gallery photo as a 1600px jpeg', async () => {
    const { decode } = stubBitmap(4000, 3000);
    let drawn: {
      width: number;
      height: number;
      type?: string;
      quality?: number;
    } = { width: 0, height: 0 };
    stubCanvas(
      new Blob([new Uint8Array([1])], { type: 'image/jpeg' }),
      (canvas, type, quality) => {
        drawn = { width: canvas.width, height: canvas.height, type, quality };
      }
    );

    const file = new File([new Uint8Array([1, 2, 3])], 'camera.jpg', {
      type: 'image/jpeg',
    });
    const result = await prepareImageForUpload(file, 'portfolio');

    expect(decode).toHaveBeenCalledWith(file, {
      imageOrientation: 'from-image',
    });
    expect(drawn).toEqual({
      width: 1600,
      height: 1200,
      type: 'image/jpeg',
      quality: STORED_JPEG_QUALITY,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.file).not.toBe(file);
      expect(result.file.type).toBe('image/jpeg');
    }
  });

  it('keeps a transparent logo as png at 512px on the long edge', async () => {
    stubBitmap(2000, 1000);
    let drawn: { width: number; height: number; type?: string } = {
      width: 0,
      height: 0,
    };
    const { fillRect } = stubCanvas(
      new Blob([new Uint8Array([1])], { type: 'image/png' }),
      (canvas, type) => {
        drawn = { width: canvas.width, height: canvas.height, type };
      }
    );

    const file = new File([new Uint8Array([1])], 'logo.png', {
      type: 'image/png',
    });
    const result = await prepareImageForUpload(file, 'logo');

    expect(fillRect).not.toHaveBeenCalled();
    expect(drawn).toEqual({ width: 512, height: 256, type: 'image/png' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.file.type).toBe('image/png');
    }
  });

  it('leaves a small jpeg untouched', async () => {
    stubBitmap(800, 600);
    const toBlob = vi.fn();
    HTMLCanvasElement.prototype.toBlob =
      toBlob as typeof HTMLCanvasElement.prototype.toBlob;

    const file = new File([new Uint8Array([1])], 'small.jpg', {
      type: 'image/jpeg',
    });
    const result = await prepareImageForUpload(file, 'portfolio');

    expect(toBlob).not.toHaveBeenCalled();
    expect(result).toEqual({ success: true, file });
  });

  it('returns no file when the image cannot be read', async () => {
    vi.stubGlobal('createImageBitmap', async () => {
      throw new Error('decode failed');
    });
    const file = new File([new Uint8Array([1])], 'broken.jpg', {
      type: 'image/jpeg',
    });

    await expect(prepareImageForUpload(file, 'portfolio')).resolves.toEqual({
      success: false,
      error: PREPARE_IMAGE_ERROR,
    });
  });

  it('returns no file when shrinking fails', async () => {
    stubBitmap(4000, 3000);
    stubCanvas(null);
    const file = new File([new Uint8Array([1, 2, 3])], 'camera.jpg', {
      type: 'image/jpeg',
    });

    await expect(prepareImageForUpload(file, 'portfolio')).resolves.toEqual({
      success: false,
      error: PREPARE_IMAGE_ERROR,
    });
  });
});

describe('storagePathForPreparedFile', () => {
  it('stores a gallery jpeg on a jpg path', () => {
    const file = new File([new Uint8Array([1])], 'photo.jpg', {
      type: 'image/jpeg',
    });
    expect(
      storagePathForPreparedFile('businesses/biz/portfolio/abc.png', file)
    ).toBe('businesses/biz/portfolio/abc.jpg');
  });

  it('keeps a png logo on a png path', () => {
    const file = new File([new Uint8Array([1])], 'logo.png', {
      type: 'image/png',
    });
    expect(
      storagePathForPreparedFile('businesses/biz/logo/abc.png', file)
    ).toBe('businesses/biz/logo/abc.png');
  });
});
