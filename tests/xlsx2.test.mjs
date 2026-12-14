import { buildXlsxBlob } from '../src/utils/exporter.ts';
import fs from 'node:fs';

const sheets = [
  {
    name: 'الفواتير',
    columns: ['رقم الفاتورة', 'العميل', 'المبلغ قبل الضريبة', 'الضريبة', 'الإجمالي', 'الحالة'],
    rows: [
      ['INV-2026-0001', 'مؤسسة النصر <للمقاولات> & شركاه', 100000, 14000, 114000, 'مسددة'],
      ['INV-2026-0002', 'شركة الصفا', 250000.5, 35000.07, 285000.57, 'غير مسددة'],
      ['INV-2026-0003', 'عميل "بعلامات" اقتباس', 0, 0, 0, 'مسددة'],
    ],
  },
  { name: 'الإجماليات', columns: ['البند', 'القيمة'], rows: [['إجمالي المبيعات', 350000.5], ['إجمالي الضريبة', 49000.07]] },
];

const blob = buildXlsxBlob(sheets);
const buf = Buffer.from(await blob.arrayBuffer());
fs.writeFileSync('/tmp/test_out.xlsx', buf);
console.log('size =', buf.length, 'type =', blob.type);
console.log('zip magic =', buf.subarray(0,2).toString('hex'), '(504b = PK, valid ZIP)');
