// Downscales a camera photo client-side before it's sent to the AI
// estimate endpoint — a raw phone photo can be several MB, which is both
// slow to upload and needlessly expensive in image tokens for something
// the model only needs to see at modest resolution to judge a plate of food.
export async function resizeImageToJpegBase64(file: File, maxDimension = 1024, quality = 0.8): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context not available');
    ctx.drawImage(bitmap, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const commaIndex = dataUrl.indexOf(',');
    return commaIndex === -1 ? dataUrl : dataUrl.slice(commaIndex + 1);
  } finally {
    bitmap.close();
  }
}
