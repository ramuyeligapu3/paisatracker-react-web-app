// frontend/src/utils/imageOptimizer.js

const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

export const MAX_BANNER_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Decodes an image in-browser to verify integrity, extract natural dimensions,
 * and compress/resize oversized raster images to WebP before direct S3 upload.
 */
export const optimizeBannerImage = (
  file,
  { maxWidth = 1920, maxHeight = 1080, quality = 0.86 } = {}
) =>
  new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No file selected'));
      return;
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      reject(new Error('Unsupported image format. Use JPG, PNG, WEBP, GIF, or AVIF.'));
      return;
    }
    if (file.size > MAX_BANNER_BYTES) {
      reject(new Error('Image must be 5 MB or smaller.'));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      const naturalW = img.naturalWidth;
      const naturalH = img.naturalHeight;
      URL.revokeObjectURL(objectUrl);

      if (!naturalW || !naturalH) {
        reject(new Error('Invalid image dimensions.'));
        return;
      }

      // Preserve animated GIFs without re-encoding
      if (file.type === 'image/gif') {
        resolve({
          file,
          width: naturalW,
          height: naturalH,
          originalSize: file.size,
          optimizedSize: file.size,
        });
        return;
      }

      const scale = Math.min(1, maxWidth / naturalW, maxHeight / naturalH);
      const targetW = Math.max(1, Math.round(naturalW * scale));
      const targetH = Math.max(1, Math.round(naturalH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({
          file,
          width: naturalW,
          height: naturalH,
          originalSize: file.size,
          optimizedSize: file.size,
        });
        return;
      }

      ctx.drawImage(img, 0, 0, targetW, targetH);

      const outputMime = file.type === 'image/png' || file.type === 'image/webp'
        ? 'image/webp'
        : 'image/jpeg';

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve({
              file,
              width: naturalW,
              height: naturalH,
              originalSize: file.size,
              optimizedSize: file.size,
            });
            return;
          }

          // Keep original if resizing wasn't needed and original is already smaller
          if (scale === 1 && blob.size >= file.size) {
            resolve({
              file,
              width: naturalW,
              height: naturalH,
              originalSize: file.size,
              optimizedSize: file.size,
            });
            return;
          }

          const ext = outputMime === 'image/webp' ? '.webp' : '.jpg';
          const baseName = file.name.replace(/\.[^.]+$/, '');
          const optimizedFile = new File([blob], `${baseName}${ext}`, { type: outputMime });

          resolve({
            file: optimizedFile,
            width: targetW,
            height: targetH,
            originalSize: file.size,
            optimizedSize: optimizedFile.size,
          });
        },
        outputMime,
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Unable to read image file. It may be corrupted.'));
    };

    img.src = objectUrl;
  });
