import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

// Set up worker
if (typeof window !== 'undefined' && (pdfjsLib as any).GlobalWorkerOptions) {
  try {
    (pdfjsLib as any).GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  } catch (e) {
    console.warn('Setting workerSrc failed, using main thread:', e);
  }
}

export interface ParsedEtaInvoice {
  fileName: string;
  sellerName: string;
  sellerTaxNumber: string;
  sellerAddress?: string;
  buyerName: string;
  buyerTaxNumber: string;
  buyerAddress?: string;
  invoiceNumber: string;
  uuid: string;
  date: string;
  amountBeforeTax: number;
  taxAmount: number;
  taxRate: number;
  totalAmount: number;
  description: string;
  commissionRate: number;
  commissionAmount: number;
  alreadyExists?: boolean;
  isExistingClient?: boolean;
  isExistingCompany?: boolean;
}

export function toWesternNumber(str: any): number {
  if (str === null || str === undefined) return 0;
  if (typeof str === 'number') return isNaN(str) ? 0 : str;

  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  let s = str.toString().trim();
  for (let i = 0; i < 10; i++) {
    s = s.replaceAll(arabicDigits[i], i.toString());
  }
  // استبدال فاصل الآلاف والكسور باللغة العربية
  s = s.replaceAll('٫', '.').replaceAll('٬', ',');
  // تنظيف أي رموز غير الأرقام والفواصل والإشارة السالبة
  s = s.replace(/[^\d.,-]/g, '').trim();
  if (!s) return 0;

  // تحديد نوع الفواصل (هل الفاصلة العشرية نقطة أم فاصلة إنجليزية/لاتينية)
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');

  if (lastDot !== -1 && lastComma !== -1) {
    if (lastDot > lastComma) {
      // صيغة قياسية: 1,250,500.00 (الفاصلة للآلاف والنقطة للعشرية)
      s = s.replace(/,/g, '');
    } else {
      // صيغة لاتينية: 1.250.500,00 (النقطة للآلاف والفاصلة للعشرية)
      s = s.replace(/\./g, '').replace(',', '.');
    }
  } else if (lastComma !== -1) {
    const commaCount = (s.match(/,/g) || []).length;
    if (commaCount > 1) {
      s = s.replace(/,/g, '');
    } else {
      const parts = s.split(',');
      if (parts[1] && parts[1].length === 3 && parseInt(parts[0], 10) > 0 && parts[1] === '000') {
        s = s.replace(',', '');
      } else {
        s = s.replace(',', '.');
      }
    }
  } else if (lastDot !== -1) {
    const dotCount = (s.match(/\./g) || []).length;
    if (dotCount > 1) {
      s = s.replace(/\./g, '');
    }
  }

  const n = parseFloat(s);
  return isNaN(n) ? 0 : Math.round((n + Number.EPSILON) * 100) / 100;
}

export function parseArabicDate(str: string): string {
  if (!str) return new Date().toISOString().split('T')[0];
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  let s = str;
  for (let i = 0; i < 10; i++) {
    s = s.replaceAll(arabicDigits[i], i.toString());
  }
  const m = s.match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (m) {
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }
  return new Date().toISOString().split('T')[0];
}

/**
 * Clusters Arabic character stream by X coordinates into words and preserves natural word spaces.
 */
export function reconstructWordsInLine(items: Array<{ str: string; transform: number[] }>): string {
  const validItems = items.filter((i) => i.str && i.str.trim() !== '');
  if (validItems.length === 0) return '';

  const words: string[] = [];
  let currentWord = '';
  let prevX: number | null = null;

  for (const it of validItems) {
    const s = it.str.trim();
    if (!s) continue;
    const x = it.transform[4];

    if (prevX === null) {
      currentWord = s;
      prevX = x;
    } else {
      const delta = prevX - x;
      // In Arabic within a single word, letters have decreasing X coordinates
      if (delta >= -1 && delta <= 9) {
        currentWord += s;
        prevX = x;
      } else {
        words.push(currentWord);
        currentWord = s;
        prevX = x;
      }
    }
  }
  if (currentWord) {
    words.push(currentWord);
  }

  // Normalize Unicode presentation forms to standard Arabic letters
  const normalizedWords = words.map((w) => w.normalize('NFKD'));

  // ETA text stream is output in RTL order (first word in stream is leftmost on page)
  const reversedWords = normalizedWords.slice().reverse();
  return reversedWords.join(' ').replace(/\s+/g, ' ').trim();
}

export function cleanArabicName(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/.*الاسم\s*:\s*/, '')
    .replace(/.*مسلاا\s*:\s*/, '')
    .replace(/#\d+/, '')
    .replace(/[#:\(\)]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts invoice information from an Egyptian Tax Authority (ETA) e-invoice PDF.
 */
export async function parseEtaPdf(file: File, defaultCommissionRate: number = 2.5): Promise<ParsedEtaInvoice> {
  const arrayBuffer = await file.arrayBuffer();
  const uint8Array = new Uint8Array(arrayBuffer);

  let doc: any;
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: uint8Array,
      useSystemFonts: true,
    });
    doc = await loadingTask.promise;
  } catch (err) {
    console.warn('Primary worker load failed, falling back to main-thread execution:', err);
    try {
      if (pdfjsLib.GlobalWorkerOptions) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = '';
      }
      const fallbackTask = pdfjsLib.getDocument({
        data: uint8Array,
        useSystemFonts: true,
      });
      doc = await fallbackTask.promise;
    } catch (fallbackErr) {
      throw new Error(`تعذر قراءة ملف PDF: ${(fallbackErr as any)?.message || fallbackErr}`);
    }
  }

  const page = await doc.getPage(1);
  const textContent = await page.getTextContent();
  const items = textContent.items as Array<{
    str: string;
    transform: number[];
    width: number;
    height: number;
  }>;

  // Group items by line Y coordinate
  const linesMap = new Map<number, typeof items>();
  for (const item of items) {
    if (!item.str || item.str.trim() === '') continue;
    const y = Math.round(item.transform[5]);
    let foundY: number | null = null;
    for (const k of linesMap.keys()) {
      if (Math.abs(k - y) <= 4) {
        foundY = k;
        break;
      }
    }
    const tY = foundY !== null ? foundY : y;
    if (!linesMap.has(tY)) linesMap.set(tY, []);
    linesMap.get(tY)!.push(item);
  }

  const sortedY = Array.from(linesMap.keys()).sort((a, b) => b - a);

  // Extract Tax numbers (9 digits) and positions
  const taxNumbers: Array<{ tax: string; y: number; x: number }> = [];
  let uuid = '';
  let internalId = '';
  let issueDate = '';

  for (const item of items) {
    const s = item.str.trim();
    if (/^\d{9}$/.test(s)) {
      taxNumbers.push({
        tax: s,
        y: Math.round(item.transform[5]),
        x: Math.round(item.transform[4]),
      });
    }
    if (/^[A-Z0-9]{20,35}$/.test(s)) {
      uuid = s;
    }
    if (
      (s.includes('٢٠٢') || s.includes('202')) &&
      (s.includes('/') || s.includes('-')) &&
      !issueDate
    ) {
      issueDate = parseArabicDate(s);
    }
  }

  // Sort tax numbers by Y descending (top is seller, bottom is buyer)
  taxNumbers.sort((a, b) => b.y - a.y);
  const sellerTax = taxNumbers[0]?.tax || '';
  const sellerTaxY = taxNumbers[0]?.y || 702;

  const buyerTax = taxNumbers[1]?.tax || '';
  const buyerTaxY = taxNumbers[1]?.y || 558;

  // Find seller name line (items near sellerTaxY + 11)
  const sellerNameItems = items.filter(
    (i) => Math.abs(Math.round(i.transform[5]) - (sellerTaxY + 11)) <= 5
  );
  let sellerName = cleanArabicName(reconstructWordsInLine(sellerNameItems));

  // Find buyer name line (items near buyerTaxY + 11)
  const buyerNameItems = items.filter(
    (i) => Math.abs(Math.round(i.transform[5]) - (buyerTaxY + 11)) <= 5
  );
  let buyerName = cleanArabicName(reconstructWordsInLine(buyerNameItems));

  // Extract financial row amounts and internal ID
  let amountBeforeTax = 0;
  let taxAmount = 0;
  let totalAmount = 0;

  for (const y of sortedY) {
    const lineItems = linesMap.get(y)!;
    const lineText = lineItems.map((i) => i.str).join(' ').normalize('NFKD');
    const lineRaw = lineItems.map((i) => i.str).join('').normalize('NFKD');

    const nums = lineItems
      .map((i) => ({ str: i.str.trim(), num: toWesternNumber(i.str) }))
      .filter((i) => i.num > 0 || i.str === '٠,٠٠' || i.str === '0.00');

    if (
      lineRaw.includes('المبيعات') ||
      lineRaw.includes('تاعيبمل') ||
      lineText.includes('المبيعات')
    ) {
      if (nums.length > 0 && amountBeforeTax === 0) amountBeforeTax = nums[0].num;
    } else if (
      lineRaw.includes('المضاف') ||
      lineRaw.includes('هفاضمل') ||
      lineText.includes('المضافة') ||
      lineText.includes('المضافه')
    ) {
      if (nums.length > 0 && taxAmount === 0) taxAmount = nums[0].num;
    } else if (
      lineRaw.includes('المبلغ') ||
      lineRaw.includes('غلبمل') ||
      lineText.includes('المبلغ')
    ) {
      if (nums.length > 0 && totalAmount === 0) totalAmount = nums[0].num;
    } else if (
      lineRaw.includes('الداخلي') ||
      lineRaw.includes('يلخادل') ||
      lineText.includes('الداخلي')
    ) {
      const m = lineText.match(/(\d+)/);
      if (m && !internalId) internalId = m[1];
    }
  }

  // Fallback checks
  if (!internalId && uuid) {
    internalId = uuid.slice(0, 8);
  }

  const taxRate = 14;
  if (taxAmount === 0 && amountBeforeTax > 0) {
    taxAmount = Math.round(amountBeforeTax * 0.14 * 100) / 100;
  }
  if (totalAmount === 0 && amountBeforeTax > 0) {
    totalAmount = Math.round((amountBeforeTax + taxAmount) * 100) / 100;
  }

  // Calculate commission on amount before tax
  const commissionRate = defaultCommissionRate;
  const commissionAmount = Math.round(amountBeforeTax * (commissionRate / 100) * 100) / 100;

  // Extract product item names using word clustering
  const itemNames: string[] = [];
  for (const y of sortedY) {
    if (y >= 350 && y <= 470) {
      const rowItems = linesMap.get(y)!;
      const descItems = rowItems.filter((i) => i.transform[4] >= 220 && i.transform[4] <= 370);
      if (descItems.length > 0) {
        const desc = cleanArabicName(reconstructWordsInLine(descItems));
        if (desc && !desc.includes('EG-') && !desc.includes('EA')) {
          itemNames.push(desc);
        }
      }
    }
  }

  const description =
    itemNames.length > 0
      ? itemNames.slice(0, 3).join(' + ') +
        (itemNames.length > 3 ? ` (وغيرها ${itemNames.length - 3} أصناف)` : '')
      : `فاتورة ضريبية إلكترونية رقم ${internalId || (uuid ? uuid.slice(0, 8) : '505')}`;

  if (!sellerName) sellerName = 'شركة غير محددة (مستوردة من PDF)';
  if (!buyerName) buyerName = 'عميل غير محدد (مستورد من PDF)';

  return {
    fileName: file.name,
    sellerName,
    sellerTaxNumber: sellerTax || '',
    buyerName,
    buyerTaxNumber: buyerTax || '',
    invoiceNumber: internalId || (uuid ? uuid.slice(0, 8) : `INV-${file.name.replace(/\.[^/.]+$/, '').slice(0, 15)}`),
    uuid,
    date: issueDate || new Date().toISOString().split('T')[0],
    amountBeforeTax,
    taxAmount,
    taxRate,
    totalAmount,
    description,
    commissionRate,
    commissionAmount,
  };
}
