import * as pdfjsLib from './node_modules/pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'fs';

const data = new Uint8Array(fs.readFileSync('c:/Users/User/Downloads/كيموفورا 505.pdf'));
const doc = await pdfjsLib.getDocument({ data, useSystemFonts: true }).promise;
const page = await doc.getPage(1);
const textContent = await page.getTextContent();

const buyerItems = textContent.items.filter(i => Math.abs(Math.round(i.transform[5]) - 569) <= 6);
console.log('--- Original Order in PDF ---');
for (const it of buyerItems) {
  console.log(`str: "${it.str}" | x: ${it.transform[4]}`);
}

const sellerItems = textContent.items.filter(i => Math.abs(Math.round(i.transform[5]) - 713) <= 6);
console.log('--- Original Seller Order in PDF ---');
for (const it of sellerItems) {
  console.log(`str: "${it.str}" | x: ${it.transform[4]}`);
}

