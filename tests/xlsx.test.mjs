import { buildXlsxBlob } from '../src/utils/exporter.ts';
import fs from 'node:fs';

const blob = buildXlsxBlob([
  { name: 'الفواتير', rows: [['السيريال','المبلغ','العميل'],['INV-2026-0001', 1000000, 'شركة الأمل'],['INV-2026-0002', 2500.5, 'شركة <النور> & شركاه']] },
  { name: 'ملخص', rows: [['الإجمالي', 1002500.5]] },
]);
const buf = Buffer.from(await blob.arrayBuffer());
fs.writeFileSync('tests/out.xlsx', buf);
console.log('bytes', buf.length, 'magic', buf.slice(0,2).toString('hex'));
