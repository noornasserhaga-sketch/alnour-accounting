/**
 * ضغط الصور قبل حفظها في المرفقات (Base64) لتقليل حجم التخزين والنسخ الاحتياطي
 * من عدة ميجابايت إلى ~100-250 كيلوبايت مع الحفاظ على وضوح النصوص والأرقام.
 */

const MAX_DIMENSION = 1400;
const JPEG_QUALITY = 0.78;
const MAX_RAW_FILE_BYTES = 10 * 1024 * 1024; // 10MB max input
const MAX_NON_IMAGE_BYTES = 2 * 1024 * 1024; // 2MB max for non-image files

export async function readAndCompressAttachment(file: File): Promise<string> {
  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('حجم الملف كبير جداً، الحد الأقصى 10 ميجابايت.');
  }

  const isImage = file.type.startsWith('image/');
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة الملف المحدد.'));
    reader.readAsDataURL(file);
  });

  if (!isImage) {
    if (file.size > MAX_NON_IMAGE_BYTES) {
      throw new Error('حجم المستند كبير جداً، يرجى اختيار ملف أصغر من 2 ميجابايت.');
    }
    return rawDataUrl;
  }

  // ضغط الصورة عبر Canvas
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('تعذر معالجة الصورة'));
      el.src = rawDataUrl;
    });

    let { width, height } = img;
    if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
      const ratio = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawDataUrl;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const compressed = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    // إذا كان المضغوط أصغر نُرجعه، وإلا نُرجع الأصل
    return compressed.length < rawDataUrl.length ? compressed : rawDataUrl;
  } catch {
    return rawDataUrl;
  }
}

