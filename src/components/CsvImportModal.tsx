import React, { useState, useRef } from 'react';
import { UploadCloud, FileSpreadsheet, X, Check, AlertCircle, Download, FileText, CheckCircle2 } from 'lucide-react';
import { Client, IssuingCompany, Invoice } from '../types';
import { toWesternNumber } from '../utils/etaPdfParser';
import { downloadCsv } from '../utils/exporter';
import { useToast } from './ui/Toast';

interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  clients: Client[];
  companies: IssuingCompany[];
  existingInvoices: Invoice[];
  onImportClients: (newClients: Omit<Client, 'id' | 'createdAt'>[]) => void;
  onImportInvoices: (newInvoices: Omit<Invoice, 'id' | 'createdAt'>[]) => void;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  onClose,
  clients,
  companies,
  existingInvoices,
  onImportClients,
  onImportInvoices,
}) => {
  const toast = useToast();
  const [importType, setImportType] = useState<'clients' | 'invoices'>('clients');
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleDownloadTemplate = () => {
    if (importType === 'clients') {
      const template = [
        ['اسم العميل', 'رقم الهاتف', 'الرقم الضريبي', 'نسبة العمولة %', 'ملاحظات'],
        ['مؤسسة الأهرام للتجارة', '01012345678', '123456789', '2.5', 'حساب شهري توريدات'],
        ['شركة السلام للمقاولات', '01122334455', '987654321', '3.0', 'عمولة 3%'],
      ];
      downloadCsv(template, 'نموذج_استيراد_العملاء.csv');
    } else {
      const template = [
        ['سيريال الفاتورة', 'تاريخ الفاتورة (YYYY-MM-DD)', 'اسم العميل', 'اسم الشركة المصدرة', 'بيان الفاتورة', 'المبلغ قبل الضريبة', 'نسبة الضريبة %', 'نسبة العمولة %', 'ملاحظات'],
        ['INV-2026-9101', '2026-11-01', clients[0]?.name || 'اسم العميل', companies[0]?.name || 'اسم الشركة', 'توريد مستلزمات وبضائع', '1000000', '14', '2.5', 'فاتورة تجارية'],
      ];
      downloadCsv(template, 'نموذج_استيراد_الفواتير.csv');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (!content) return;

      const lines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length <= 1) {
        toast.warning('الملف لا يحتوي على صفوف بيانات.');
        return;
      }

      // Parse CSV rows
      const rows: string[][] = lines.map((line) => {
        const matches = line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g) || line.split(',');
        return matches.map((m) => m.replace(/^"|"$/g, '').trim());
      });

      const dataRows = rows.slice(1);

      if (importType === 'clients') {
        const clientItems = dataRows.map((r) => ({
          name: r[0] || 'عميل غير مسمى',
          phone: r[1] || '01000000000',
          taxNumber: r[2] || '',
          defaultCommissionRate: toWesternNumber(r[3]) || 2.5,
          notes: r[4] || 'مستورد من Excel/CSV',
        })).filter((c) => c.name && c.name !== 'اسم العميل');

        setParsedRows(clientItems);
        toast.success(`تمت قراءة ${clientItems.length} عميل من الملف بنجاح!`);
      } else {
        const invoiceItems = dataRows.map((r) => {
          const invNum = r[0] || `INV-IMP-${Math.floor(Math.random() * 9000)}`;
          const date = r[1] || new Date().toISOString().slice(0, 10);
          const clientName = r[2] || '';
          const compName = r[3] || '';
          const desc = r[4] || 'توريدات عامة';
          const base = toWesternNumber(r[5]) || 0;
          const taxRate = toWesternNumber(r[6]) || 14;
          const commRate = toWesternNumber(r[7]) || 2.5;

          const taxAmount = Math.round(base * (taxRate / 100) * 100) / 100;
          const totalAmount = base + taxAmount;
          const commAmount = Math.round(base * (commRate / 100) * 100) / 100;

          // Match client and company
          const matchedClient = clients.find((c) => c.name.trim() === clientName.trim()) || clients[0];
          const matchedComp = companies.find((comp) => comp.name.trim() === compName.trim()) || companies[0];

          return {
            invoiceNumber: invNum,
            date,
            clientId: matchedClient?.id || '',
            clientName: matchedClient?.name || clientName || 'غير محدد',
            companyId: matchedComp?.id || '',
            companyName: matchedComp?.name || compName || 'غير محدد',
            description: desc,
            amountBeforeTax: base,
            taxRate,
            taxAmount,
            totalAmount,
            commissionRate: commRate,
            commissionAmount: commAmount,
            paidCommissionAmount: 0,
            status: 'unpaid' as const,
            notes: r[8] || 'مستورد من ملف CSV/Excel',
          };
        }).filter((i) => i.amountBeforeTax > 0);

        setParsedRows(invoiceItems);
        toast.success(`تمت قراءة ${invoiceItems.length} فاتورة من الملف بنجاح!`);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleExecuteImport = () => {
    if (parsedRows.length === 0) {
      toast.warning('لا توجد بيانات جاهزة للاستيراد.');
      return;
    }

    if (importType === 'clients') {
      onImportClients(parsedRows);
      toast.success(`تم استيراد ${parsedRows.length} عميل إلى قاعدة البيانات بنجاح!`);
    } else {
      onImportInvoices(parsedRows);
      toast.success(`تم استيراد ${parsedRows.length} فاتورة وحساب عمولاتها بنجاح!`);
    }

    setParsedRows([]);
    setFileName('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full border border-slate-200 p-6 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-100">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">استيراد البيانات من ملفات Excel و CSV</h3>
              <p className="text-xs text-slate-500">إدخال جماعي للعملاء أو الفواتير دفعة واحدة بكل سهولة</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Type Selector */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              setImportType('clients');
              setParsedRows([]);
              setFileName('');
            }}
            className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
              importType === 'clients'
                ? 'bg-emerald-50 border-emerald-500 text-emerald-900 shadow-xs'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <CheckCircle2 className={`w-4 h-4 ${importType === 'clients' ? 'text-emerald-600' : 'text-slate-400'}`} />
            <span>استيراد سجل عملاء</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setImportType('invoices');
              setParsedRows([]);
              setFileName('');
            }}
            className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
              importType === 'invoices'
                ? 'bg-emerald-50 border-emerald-500 text-emerald-900 shadow-xs'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <CheckCircle2 className={`w-4 h-4 ${importType === 'invoices' ? 'text-emerald-600' : 'text-slate-400'}`} />
            <span>استيراد فواتير وعمولات</span>
          </button>
        </div>

        {/* Template Helper */}
        <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3 text-xs">
          <div className="text-slate-600">
            <span>هل تحتاج نموذج جاهز لتعبئة البيانات؟</span>
          </div>
          <button
            onClick={handleDownloadTemplate}
            className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 font-semibold rounded-lg flex items-center gap-1.5 shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span>تحميل نموذج فارغ (CSV)</span>
          </button>
        </div>

        {/* Upload Dropzone */}
        <div
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/20 hover:bg-emerald-50/40 p-6 rounded-xl text-center cursor-pointer transition-colors"
        >
          <UploadCloud className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
          <div className="text-xs font-bold text-slate-800">
            {fileName ? `الملف المحدد: ${fileName}` : 'اضغط هنا لاختيار ملف Excel أو CSV من جهازك'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">يدعم ملفات CSV المحفوظة من Excel بترميز UTF-8</div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {/* Preview Table */}
        {parsedRows.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-800">
              <span>معاينة البيانات قبل الحفظ ({parsedRows.length} صف جاهز):</span>
            </div>
            <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold">
                  <tr>
                    {importType === 'clients' ? (
                      <>
                        <th className="p-2">الاسم</th>
                        <th className="p-2">الهاتف</th>
                        <th className="p-2">الرقم الضريبي</th>
                        <th className="p-2 text-center">نسبة العمولة</th>
                      </>
                    ) : (
                      <>
                        <th className="p-2">السيريال</th>
                        <th className="p-2">العميل</th>
                        <th className="p-2">قبل الضريبة</th>
                        <th className="p-2 text-center">العمولة</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parsedRows.slice(0, 10).map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      {importType === 'clients' ? (
                        <>
                          <td className="p-2 font-bold text-slate-800">{row.name}</td>
                          <td className="p-2 font-mono">{row.phone}</td>
                          <td className="p-2 font-mono">{row.taxNumber || '-'}</td>
                          <td className="p-2 text-center font-mono font-bold text-emerald-700">{row.defaultCommissionRate}%</td>
                        </>
                      ) : (
                        <>
                          <td className="p-2 font-mono font-bold text-slate-800">{row.invoiceNumber}</td>
                          <td className="p-2">{row.clientName}</td>
                          <td className="p-2 font-mono">{row.amountBeforeTax.toLocaleString('en-US')} ج.م</td>
                          <td className="p-2 text-center font-mono font-bold text-emerald-700">{row.commissionAmount.toLocaleString('en-US')} ج.م</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={parsedRows.length === 0}
            onClick={handleExecuteImport}
            className="px-5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            <span>تأكيد الاستيراد ({parsedRows.length})</span>
          </button>
        </div>
      </div>
    </div>
  );
};

