import React from 'react';
import { Client, Invoice, IssuingCompany } from '../types';
import { numberToArabicWords, formatNumber } from '../utils/formatters';

/**
 * قالب طباعة الفاتورة على A4
 * يظهر فقط عند الطباعة (يُستخدم مع CSS الطباعة الموجود في index.css)
 */
interface PrintableInvoiceProps {
  invoice: Invoice;
  client?: Client;
  company?: IssuingCompany;
  businessName: string;
  businessPhone?: string;
  businessAddress?: string;
}

export const PrintableInvoice: React.FC<PrintableInvoiceProps> = ({
  invoice,
  client,
  company,
  businessName,
  businessPhone,
  businessAddress,
}) => {
  return (
    <div
      dir="rtl"
      className="print-only hidden bg-white text-black p-6 text-[12px] leading-relaxed"
      style={{ minHeight: '260mm' }}
    >
      {/* رأس الفاتورة */}
      <div className="flex items-start justify-between border-b-2 border-black pb-3 mb-4">
        <div>
          <h1 className="text-xl font-black">{businessName}</h1>
          {businessAddress && <p className="text-[11px] mt-0.5">{businessAddress}</p>}
          {businessPhone && <p className="text-[11px] font-mono">هاتف: {businessPhone}</p>}
        </div>
        <div className="text-left">
          <h2 className="text-lg font-black border-2 border-black px-3 py-1 inline-block">
            فاتورة عمولة / أتعاب
          </h2>
          <table className="mt-2 text-[11px] font-mono">
            <tbody>
              <tr>
                <td className="pl-2 font-bold">رقم الفاتورة:</td>
                <td>{invoice.invoiceNumber}</td>
              </tr>
              <tr>
                <td className="pl-2 font-bold">التاريخ:</td>
                <td>{invoice.date}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* طرفا المعاملة */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="border border-black p-2.5">
          <p className="font-black text-[11px] mb-1 bg-black text-white px-1.5 py-0.5 inline-block">
            العميل / المستلم
          </p>
          <p className="font-bold">{client?.name || '—'}</p>
          {client?.taxNumber && (
            <p className="text-[11px] font-mono">الرقم الضريبي: {client.taxNumber}</p>
          )}
          {client?.phone && <p className="text-[11px] font-mono">هاتف: {client.phone}</p>}
        </div>
        <div className="border border-black p-2.5">
          <p className="font-black text-[11px] mb-1 bg-black text-white px-1.5 py-0.5 inline-block">
            الشركة المصدرة للفاتورة
          </p>
          <p className="font-bold">{company?.name || '—'}</p>
          {company?.taxNumber && (
            <p className="text-[11px] font-mono">البطاقة الضريبية: {company.taxNumber}</p>
          )}
          {company?.commercialRegister && (
            <p className="text-[11px] font-mono">السجل التجاري: {company.commercialRegister}</p>
          )}
        </div>
      </div>

      {/* جدول البنود */}
      <table className="w-full border-collapse text-[11px] mb-3">
        <thead>
          <tr className="bg-black text-white">
            <th className="border border-black px-2 py-1.5 text-right">البيان</th>
            <th className="border border-black px-2 py-1.5 text-left w-32">المبلغ قبل الضريبة</th>
            <th className="border border-black px-2 py-1.5 text-left w-24">الضريبة</th>
            <th className="border border-black px-2 py-1.5 text-left w-32">الإجمالي</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border border-black px-2 py-2">{invoice.description}</td>
            <td className="border border-black px-2 py-2 text-left font-mono">
              {formatNumber(invoice.amountBeforeTax)}
            </td>
            <td className="border border-black px-2 py-2 text-left font-mono">
              {invoice.taxRate}% = {formatNumber(invoice.taxAmount)}
            </td>
            <td className="border border-black px-2 py-2 text-left font-mono font-bold">
              {formatNumber(invoice.totalAmount)}
            </td>
          </tr>
          <tr className="bg-gray-100">
            <td className="border border-black px-2 py-1.5 font-bold" colSpan={3}>
              الإجمالي شامل ضريبة القيمة المضافة
            </td>
            <td className="border border-black px-2 py-1.5 text-left font-mono font-black">
              {formatNumber(invoice.totalAmount)}
            </td>
          </tr>
          {invoice.withholdingTaxAmount ? (
            <>
              <tr>
                <td className="border border-black px-2 py-1.5 font-bold" colSpan={3}>
                  الخصم تحت حساب الضريبة (نموذج 41 - {invoice.withholdingTaxRate}%)
                </td>
                <td className="border border-black px-2 py-1.5 text-left font-mono font-bold">
                  - {formatNumber(invoice.withholdingTaxAmount)}
                </td>
              </tr>
              <tr className="bg-gray-100">
                <td className="border border-black px-2 py-1.5 font-bold" colSpan={3}>
                  صافي المستحق للفاتورة (بعد استقطاع نموذج 41)
                </td>
                <td className="border border-black px-2 py-1.5 text-left font-mono font-black">
                  {formatNumber(invoice.totalAmount - invoice.withholdingTaxAmount)}
                </td>
              </tr>
            </>
          ) : null}
          <tr>
            <td className="border border-black px-2 py-1.5 font-bold" colSpan={3}>
              العمولة / أتعاب الخدمة ({invoice.commissionRate}% على المبلغ قبل الضريبة)
            </td>
            <td className="border border-black px-2 py-1.5 text-left font-mono font-black">
              {formatNumber(invoice.commissionAmount)}
            </td>
          </tr>
        </tbody>
      </table>

      {/* المبلغ بالحروف */}
      <div className="border border-black p-2 mb-3 text-[11px]">
        <span className="font-bold">المبلغ بالحروف: </span>
        {numberToArabicWords(invoice.totalAmount)}
        {invoice.commissionAmount > 0 && (
          <>
            <br />
            <span className="font-bold">العمولة بالحروف: </span>
            {numberToArabicWords(invoice.commissionAmount)}
          </>
        )}
      </div>

      {invoice.notes && (
        <div className="border border-black p-2 mb-3 text-[11px]">
          <span className="font-bold">ملاحظات: </span>
          {invoice.notes}
        </div>
      )}

      {/* التوقيعات */}
      <div className="grid grid-cols-2 gap-8 mt-10 text-[11px]">
        <div className="text-center">
          <p className="font-bold mb-10">توقيع المستلم</p>
          <div className="border-t border-black pt-1">....................................................</div>
        </div>
        <div className="text-center">
          <p className="font-bold mb-10">ختم وتوقيع {businessName}</p>
          <div className="border-t border-black pt-1">....................................................</div>
        </div>
      </div>

      <p className="text-center text-[9px] mt-6 text-gray-600">
        هذه الفاتورة صادرة إلكترونياً — {businessName}
        {businessPhone ? ` — ${businessPhone}` : ''}
      </p>
    </div>
  );
};
