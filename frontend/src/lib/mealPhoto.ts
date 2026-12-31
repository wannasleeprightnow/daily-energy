// Leave space for multipart headers and the description under nginx's 1 MiB cap.
const MAX_UPLOAD = 900 * 1024;

export async function compressMealPhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);

  try {
    const img = new Image();

    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { alpha: false });

    if (!context) throw new Error("Не удалось подготовить фото");

    // Keep digits legible: resize only when necessary and never crop the scale.
    for (const [limit, quality] of [[2000, 0.9], [2000, 0.77], [1500, 0.8], [1100, 0.72]]) {
      const scale = Math.min(1, limit / Math.max(img.naturalWidth, img.naturalHeight));

      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));

      if (jpeg && jpeg.size <= MAX_UPLOAD) return jpeg;
    }
    throw new Error("Фото слишком большое");
  } catch {
    throw new Error("Не удалось подготовить фото. Попробуй снимок в JPEG или PNG.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
