import React from 'react';
import { MonthlyClaimData } from '../types';
import { formatCurrency, formatNumber } from '../utils/formatters';

interface PrintableClaimProps {
  claim: MonthlyClaimData;
}

export const PrintableClaim: React.FC<PrintableClaimProps> = ({ claim }) => {
  return (
    <div className="bg-white p-8 max-w-4xl mx-auto border border-slate-200 shadow-sm print:border-none print:shadow-none print:p-0 text-slate-900 text-sm">
      {/* Official Header */}
      <div className="flex items-start justify-between border-b-2 border-slate-900 pb-5 mb-6">
        <div className="flex items-center gap-3.5">
          <img
            src="/assets/aistudio/1793569829419_8167d103.jpg"
            alt="النور للحسابات"
            className="w-14 h-14 rounded-xl object-cover border border-slate-300 shadow-xs"
          />
          <div>
            <div className="text-xl font-black text-slate-900 mb-0.5">
              النور للحسابات
            </div>
            <div className="text-xs text-emerald-800 font-bold">
              كشف حساب ومطالبة أتعاب شهرية مجمعة
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              تاريخ استخراج الكشف: {new Date().toLocaleDateString('ar-EG')}
            </div>
          </div>
        </div>

        <div className="text-left font-mono">
          <div className="text-xs text-slate-500 font-sans">سيريال المطالبة</div>
          <div className="text-base font-bold text-emerald-800 bg-slate-100 px-3 py-1 rounded border border-slate-300">
            {claim.claimSerial}
          </div>
          <div className="text-xs text-slate-500 mt-1 font-sans">
            شهر: {claim.monthNameAr}
          </div>
        </div>
      </div>

      {/* Client Information Strip */}
      <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 mb-6 grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
        <div>
          <span className="text-slate-500 block mb-0.5">العميل المستلم:</span>
          <span className="font-bold text-slate-900 text-sm">{claim.client.name}</span>
        </div>
        <div>
          <span className="text-slate-500 block mb-0.5">رقم الهاتف / الواتساب:</span>
          <span className="font-bold text-slate-800 font-mono text-sm">{claim.client.phone}</span>
        </div>
        <div>
          <span className="text-slate-500 block mb-0.5">نسبة المحاسبة المتفق عليها:</span>
          <span className="font-bold text-emerald-800 font-mono text-sm">{claim.client.defaultCommissionRate}% قبل الضريبة</span>
        </div>
      </div>

      {/* Section 1: Summary By Issuing Company */}
      <div className="mb-6">
        <div className="text-xs font-bold text-slate-800 mb-2 flex items-center justify-between">
          <span>أولاً: إجمالي الفواتير مجمعة باسم الشركة المخرجة للفاتورة</span>
          <span className="text-[11px] text-slate-500 font-normal">
            (المحاسبة والنسبة تطبق على المبالغ قبل الضريبة)
          </span>
        </div>
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                <th className="py-2.5 px-3">الشركة المخرجة للفاتورة</th>
                <th className="py-2.5 px-3">البطاقة الضريبية</th>
                <th className="py-2.5 px-3 text-center">عدد الفواتير</th>
                <th className="py-2.5 px-3 text-left">الإجمالي قبل الضريبة</th>
                <th className="py-2.5 px-3 text-left">قيمة الضريبة 14%</th>
                <th className="py-2.5 px-3 text-left">الإجمالي شامل الضريبة</th>
                <th className="py-2.5 px-3 text-left bg-emerald-50 text-emerald-900">العمولة المستحقة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {claim.companySummaries.map((comp) => (
                <tr key={comp.companyId} className="hover:bg-slate-50/50">
                  <td className="py-2.5 px-3 font-medium text-slate-900">{comp.companyName}</td>
                  <td className="py-2.5 px-3 text-slate-500 font-mono">{comp.taxNumber || '-'}</td>
                  <td className="py-2.5 px-3 text-center font-mono font-semibold">{comp.invoiceCount}</td>
                  <td className="py-2.5 px-3 text-left font-mono font-semibold text-slate-800 tabular-nums">
                    {formatNumber(comp.totalBeforeTax)}
                  </td>
                  <td className="py-2.5 px-3 text-left font-mono text-slate-600 tabular-nums">
                    {formatNumber(comp.totalTax)}
                  </td>
                  <td className="py-2.5 px-3 text-left font-mono text-slate-800 tabular-nums">
                    {formatNumber(comp.totalWithTax)}
                  </td>
                  <td className="py-2.5 px-3 text-left font-mono font-bold text-emerald-900 bg-emerald-50/40 tabular-nums">
                    {formatNumber(comp.totalCommission)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 2: Detailed Invoices Table with Serials */}
      <div className="mb-6">
        <div className="text-xs font-bold text-slate-800 mb-2">
          ثانياً: تفصيل فواتير الشهر بسيريال كل فاتورة
        </div>
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                <th className="py-2 px-3">سيريال الفاتورة</th>
                <th className="py-2 px-3">التاريخ</th>
                <th className="py-2 px-3">الشركة المصدرة</th>
                <th className="py-2 px-3">بيان البضاعة/التوريد</th>
                <th className="py-2 px-3 text-left">قبل الضريبة</th>
                <th className="py-2 px-3 text-left">الضريبة 14%</th>
                <th className="py-2 px-3 text-center">النسبة</th>
                <th className="py-2 px-3 text-left bg-emerald-50 text-emerald-900">العمولة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {claim.invoices.map((inv) => {
                const comp = claim.companySummaries.find((c) => c.companyId === inv.companyId);
                return (
                  <tr key={inv.id}>
                    <td className="py-2 px-3 font-mono font-bold text-slate-900">{inv.invoiceNumber}</td>
                    <td className="py-2 px-3 font-mono text-slate-600">{inv.date}</td>
                    <td className="py-2 px-3 text-slate-700">{comp?.companyName || '-'}</td>
                    <td className="py-2 px-3 text-slate-600 truncate max-w-[160px]">{inv.description}</td>
                    <td className="py-2 px-3 text-left font-mono font-semibold text-slate-800 tabular-nums">
                      {formatNumber(inv.amountBeforeTax)}
                    </td>
                    <td className="py-2 px-3 text-left font-mono text-slate-500 tabular-nums">
                      {formatNumber(inv.taxAmount)}
                    </td>
                    <td className="py-2 px-3 text-center font-mono text-slate-600 tabular-nums">
                      {inv.commissionRate}%
                    </td>
                    <td className="py-2 px-3 text-left font-mono font-bold text-emerald-900 bg-emerald-50/40 tabular-nums">
                      {formatNumber(inv.commissionAmount)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Financial Settlement Matrix */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t-2 border-slate-300 mb-8">
        {/* Left Side (Notes & Terms) */}
        <div className="text-xs text-slate-600 space-y-2">
          <div className="font-bold text-slate-800">ملاحظات وشروط السداد:</div>
          <p>
            • احتساب نسبة الأتعاب والعمولة يتم حصرياً على إجمالي المبالغ قبل الضريبة (القيمة الأساسية للفواتير).
          </p>
          <p>
            • يرجى سداد صافي المستحق بموجب سيريال هذه المطالبة خلال 7 أيام من تاريخ استلامها عبر التحويل البنكي أو إنستاباي.
          </p>
        </div>

        {/* Right Side (Totals Breakdown) */}
        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs space-y-2">
          <div className="flex justify-between py-1 border-b border-slate-200">
            <span className="text-slate-600">إجمالي فواتير الشهر قبل الضريبة:</span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">
              {formatCurrency(claim.totalBeforeTax)}
            </span>
          </div>
          <div className="flex justify-between py-1 border-b border-slate-200">
            <span className="text-slate-600">إجمالي ضريبة القيمة المضافة 14%:</span>
            <span className="font-mono font-bold text-amber-800 tabular-nums">
              {formatCurrency(claim.totalTax)}
            </span>
          </div>
          <div className="flex justify-between py-1 border-b border-slate-200">
            <span className="text-slate-600">إجمالي الفواتير شامل الضريبة:</span>
            <span className="font-mono font-bold text-slate-900 tabular-nums">
              {formatCurrency(claim.totalWithTax)}
            </span>
          </div>
          <div className="flex justify-between py-1.5 border-b border-slate-200 text-emerald-900 font-bold">
            <span>إجمالي العمولة المستحقة قبل الضريبة:</span>
            <span className="font-mono text-sm tabular-nums">
              {formatCurrency(claim.totalCommission)}
            </span>
          </div>
          {claim.previousBalance > 0 && (
            <div className="flex justify-between py-1 text-slate-600 border-b border-slate-200">
              <span>رصيد سابق مرحل:</span>
              <span className="font-mono font-semibold tabular-nums">
                {formatCurrency(claim.previousBalance)}
              </span>
            </div>
          )}
          {claim.paymentsInMonth > 0 && (
            <div className="flex justify-between py-1 text-emerald-700 border-b border-slate-200">
              <span>المسدد خلال الشهر:</span>
              <span className="font-mono font-semibold tabular-nums">
                - {formatCurrency(claim.paymentsInMonth)}
              </span>
            </div>
          )}
          <div className="flex justify-between items-center pt-2 text-slate-900 font-extrabold text-base bg-emerald-100/70 p-2.5 rounded-lg border border-emerald-300">
            <span>صافي المبلغ المطلوب سداده:</span>
            <span className="font-mono text-emerald-900 text-lg tabular-nums">
              {formatCurrency(claim.netDue)}
            </span>
          </div>
        </div>
      </div>

      {/* Signature & Stamp Area */}
      <div className="grid grid-cols-2 gap-8 pt-8 border-t border-slate-200 text-center text-xs text-slate-600">
        <div>
          <div className="mb-12 font-semibold">توقيع المسؤول / الحسابات</div>
          <div className="border-b border-slate-400 w-44 mx-auto"></div>
        </div>
        <div>
          <div className="mb-12 font-semibold">خاتم الاعتماد</div>
          <div className="w-20 h-20 border-2 border-dashed border-slate-300 rounded-full mx-auto flex items-center justify-center text-[10px] text-slate-400">
            موضع الختم
          </div>
        </div>
      </div>
    </div>
  );
};
