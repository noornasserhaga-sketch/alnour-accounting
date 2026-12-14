import React, { useState, useRef } from 'react';
import {
  UploadCloud,
  FileText,
  CheckCircle2,
  AlertCircle,
  X,
  Building2,
  User,
  Hash,
  Calendar,
  Percent,
  Check,
  RotateCcw,
  Sparkles,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import { Client, IssuingCompany, Invoice, AppSettings } from '../types';
import { parseEtaPdf, ParsedEtaInvoice } from '../utils/etaPdfParser';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { useToast } from './ui/Toast';

interface PdfImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  clients: Client[];
  companies: IssuingCompany[];
  existingInvoices: Invoice[];
  settings: AppSettings;
  onConfirmImport: (data: {
    newClients: Client[];
    newCompanies: IssuingCompany[];
    newInvoices: Invoice[];
  }) => void;
  onGoToInvoices?: () => void;
}

export const PdfImportModal: React.FC<PdfImportModalProps> = ({
  isOpen,
  onClose,
  clients,
  companies,
  existingInvoices,
  settings,
  onConfirmImport,
  onGoToInvoices,
}) => {
  const toast = useToast();
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processedCount, setProcessedCount] = useState(0);
  const [totalFiles, setTotalFiles] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [parsedInvoices, setParsedInvoices] = useState<
    Array<ParsedEtaInvoice & { selected: boolean }>
  >([]);
  const [importCompleted, setImportCompleted] = useState(false);
  const [importStats, setImportStats] = useState<{
    invoicesCount: number;
    clientsCount: number;
    companiesCount: number;
    totalVolume: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFiles = async (files: FileList | File[]) => {
    const pdfFiles = Array.from(files).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );

    if (pdfFiles.length === 0) {
      toast.warning('يرجى اختيار ملفات بصيغة PDF فقط.');
      return;
    }

    setIsProcessing(true);
    setTotalFiles(pdfFiles.length);
    setProcessedCount(0);
    setErrorMessage(null);

    const results: Array<ParsedEtaInvoice & { selected: boolean }> = [];
    const errorMessages: string[] = [];

    for (let i = 0; i < pdfFiles.length; i++) {
      const file = pdfFiles[i];
      try {
        const parsed = await parseEtaPdf(file, settings.defaultCommissionRate || 2.5);

        // Check if invoice already exists
        const alreadyExists = existingInvoices.some(
          (inv) =>
            inv.invoiceNumber === parsed.invoiceNumber ||
            (parsed.uuid && inv.invoiceNumber.includes(parsed.uuid.slice(0, 8)))
        );

        // Check if client exists
        const existingClient = clients.find(
          (c) =>
            (parsed.buyerTaxNumber && c.taxNumber === parsed.buyerTaxNumber) ||
            c.name.trim() === parsed.buyerName.trim()
        );

        // Check if company exists
        const existingCompany = companies.find(
          (comp) =>
            (parsed.sellerTaxNumber && comp.taxNumber === parsed.sellerTaxNumber) ||
            comp.name.trim() === parsed.sellerName.trim()
        );

        // If client already exists, use their custom commission rate
        let commRate = parsed.commissionRate;
        if (existingClient) {
          commRate = existingClient.defaultCommissionRate;
        }

        const commAmount =
          Math.round(parsed.amountBeforeTax * (commRate / 100) * 100) / 100;

        results.push({
          ...parsed,
          commissionRate: commRate,
          commissionAmount: commAmount,
          alreadyExists,
          isExistingClient: !!existingClient,
          isExistingCompany: !!existingCompany,
          selected: !alreadyExists, // pre-select if not duplicate
        });
      } catch (err: any) {
        console.error('Error parsing PDF:', file.name, err);
        errorMessages.push(`تعذر قراءة "${file.name}": ${err?.message || 'تنسيق غير مدعوم'}`);
      }
      setProcessedCount(i + 1);
    }

    if (errorMessages.length > 0) {
      setErrorMessage(errorMessages.join(' | '));
    }

    setParsedInvoices((prev) => [...prev, ...results]);
    setIsProcessing(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleToggleSelectAll = (select: boolean) => {
    setParsedInvoices((prev) =>
      prev.map((item) => (item.alreadyExists ? item : { ...item, selected: select }))
    );
  };

  const handleToggleItem = (index: number) => {
    setParsedInvoices((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, selected: !item.selected } : item
      )
    );
  };

  const handleUpdateCommissionRate = (index: number, newRate: number) => {
    setParsedInvoices((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const rate = Math.max(0, isNaN(newRate) ? 0 : newRate);
        const commAmount =
          Math.round(item.amountBeforeTax * (rate / 100) * 100) / 100;
        return {
          ...item,
          commissionRate: rate,
          commissionAmount: commAmount,
        };
      })
    );
  };

  const handleExecuteImport = () => {
    const selectedItems = parsedInvoices.filter((p) => p.selected);
    if (selectedItems.length === 0) {
      toast.warning('يرجى تحديد فاتورة واحدة على الأقل للاستيراد.');
      return;
    }

    const createdClientsMap = new Map<string, Client>();
    const createdCompaniesMap = new Map<string, IssuingCompany>();
    const newInvoicesList: Invoice[] = [];

    for (const item of selectedItems) {
      // 1. Resolve or create Client
      let clientId = '';
      const existingClient = clients.find(
        (c) =>
          (item.buyerTaxNumber && c.taxNumber === item.buyerTaxNumber) ||
          c.name.trim() === item.buyerName.trim()
      );

      if (existingClient) {
        clientId = existingClient.id;
      } else if (createdClientsMap.has(item.buyerTaxNumber || item.buyerName)) {
        clientId = createdClientsMap.get(item.buyerTaxNumber || item.buyerName)!.id;
      } else {
        const newClient: Client = {
          id: `client-import-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          name: item.buyerName,
          phone: '01000000000',
          taxNumber: item.buyerTaxNumber,
          defaultCommissionRate: item.commissionRate,
          notes: item.buyerAddress || 'مستورد تلقائياً من منظومة الفواتير الإلكترونية',
          createdAt: new Date().toISOString().split('T')[0],
        };
        createdClientsMap.set(item.buyerTaxNumber || item.buyerName, newClient);
        clientId = newClient.id;
      }

      // 2. Resolve or create Issuing Company
      let companyId = '';
      const existingComp = companies.find(
        (comp) =>
          (item.sellerTaxNumber && comp.taxNumber === item.sellerTaxNumber) ||
          comp.name.trim() === item.sellerName.trim()
      );

      if (existingComp) {
        companyId = existingComp.id;
      } else if (createdCompaniesMap.has(item.sellerTaxNumber || item.sellerName)) {
        companyId = createdCompaniesMap.get(item.sellerTaxNumber || item.sellerName)!.id;
      } else {
        const newComp: IssuingCompany = {
          id: `comp-import-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          name: item.sellerName,
          taxNumber: item.sellerTaxNumber,
          commercialRegister: 'سجل تجاري مصري',
          phone: '-',
          address: item.sellerAddress || 'جمهورية مصر العربية',
        };
        createdCompaniesMap.set(item.sellerTaxNumber || item.sellerName, newComp);
        companyId = newComp.id;
      }

      // 3. Create Invoice Record
      const newInvoice: Invoice = {
        id: `inv-import-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        invoiceNumber: item.invoiceNumber,
        date: item.date,
        clientId,
        companyId,
        description: item.description,
        amountBeforeTax: item.amountBeforeTax,
        taxRate: item.taxRate,
        taxAmount: item.taxAmount,
        totalAmount: item.totalAmount,
        commissionRate: item.commissionRate,
        commissionAmount: item.commissionAmount,
        paidCommissionAmount: 0,
        status: 'unpaid',
        notes: item.uuid ? `الرقم الإلكتروني الموحد: ${item.uuid}` : undefined,
        createdAt: new Date().toISOString(),
      };

      newInvoicesList.push(newInvoice);
    }

    const newClientsArray = Array.from(createdClientsMap.values());
    const newCompaniesArray = Array.from(createdCompaniesMap.values());

    onConfirmImport({
      newClients: newClientsArray,
      newCompanies: newCompaniesArray,
      newInvoices: newInvoicesList,
    });

    setImportStats({
      invoicesCount: newInvoicesList.length,
      clientsCount: newClientsArray.length,
      companiesCount: newCompaniesArray.length,
      totalVolume: newInvoicesList.reduce((acc, i) => acc + i.amountBeforeTax, 0),
    });
    setImportCompleted(true);
  };

  const selectedCount = parsedInvoices.filter((p) => p.selected).length;
  const totalAmountBeforeTaxSelected = parsedInvoices
    .filter((p) => p.selected)
    .reduce((sum, p) => sum + p.amountBeforeTax, 0);
  const totalCommissionSelected = parsedInvoices
    .filter((p) => p.selected)
    .reduce((sum, p) => sum + p.commissionAmount, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto no-print">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400">
              <UploadCloud className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold">
                استيراد الفواتير من ملفات PDF (منظومة الضرائب المصرية ETA)
              </h2>
              <p className="text-xs text-slate-400">
                قراءة واستخراج بيانات العملاء والشركات والمبالغ والعمولات قبل الضريبة تلقائياً
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {importCompleted && importStats ? (
            /* Success View */
            <div className="text-center py-10 space-y-4">
              <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <h3 className="text-2xl font-black text-slate-900">
                تم استيراد الفواتير وتحديث النظام بنجاح!
              </h3>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                تمت إضافة جميع الفواتير المستخرجة إلى سجل الفواتير والمطالبات الشهرية، وتحديث بيانات العملاء والشركات فوراً.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-2xl mx-auto pt-4 text-right">
                <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl">
                  <div className="text-xs text-slate-500 mb-1">الفواتير المستوردة</div>
                  <div className="text-xl font-black text-slate-900 font-mono">
                    {importStats.invoicesCount} فاتورة
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl">
                  <div className="text-xs text-slate-500 mb-1">العملاء الجدد</div>
                  <div className="text-xl font-black text-emerald-700 font-mono">
                    {importStats.clientsCount} عميل
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl">
                  <div className="text-xs text-slate-500 mb-1">الشركات الجديدة</div>
                  <div className="text-xl font-black text-blue-700 font-mono">
                    {importStats.companiesCount} شركة
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl">
                  <div className="text-xs text-slate-500 mb-1">إجمالي الأعمال قبل الضريبة</div>
                  <div className="text-lg font-bold text-slate-900 font-mono">
                    {formatCurrency(importStats.totalVolume)}
                  </div>
                </div>
              </div>

              <div className="pt-6 flex justify-center gap-3">
                <button
                  onClick={() => {
                    setImportCompleted(false);
                    setParsedInvoices([]);
                  }}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition-colors"
                >
                  استيراد ملفات أخرى
                </button>
                <button
                  onClick={() => {
                    onClose();
                    if (onGoToInvoices) onGoToInvoices();
                  }}
                  className="px-6 py-2.5 rounded-xl bg-emerald-700 text-white font-bold hover:bg-emerald-800 transition-colors shadow-sm"
                >
                  إغلاق وعرض الفواتير
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Error Alert */}
              {errorMessage && (
                <div className="bg-rose-50 border border-rose-200 text-rose-900 p-4 rounded-xl text-xs flex items-center justify-between gap-3 animate-fade-in">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                    <span className="font-semibold">{errorMessage}</span>
                  </div>
                  <button
                    onClick={() => setErrorMessage(null)}
                    className="text-rose-600 hover:text-rose-800 font-bold"
                  >
                    تجاهل
                  </button>
                </div>
              )}

              {/* Drag and Drop Zone */}
              <div
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all ${
                  isDragging
                    ? 'border-emerald-600 bg-emerald-50/70 scale-[0.99]'
                    : 'border-slate-300 bg-slate-50 hover:bg-slate-100/70 hover:border-slate-400'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) handleFiles(e.target.files);
                  }}
                />
                <div className="w-14 h-14 bg-white shadow-xs border border-slate-200 rounded-2xl flex items-center justify-center mx-auto text-emerald-700 mb-3">
                  <FileText className="w-7 h-7" />
                </div>
                <div className="text-base font-bold text-slate-800 mb-1">
                  اسحب وأفلت ملفات الـ PDF السابقة هنا، أو انقر للاختيار من جهازك
                </div>
                <div className="text-xs text-slate-500 max-w-md mx-auto">
                  يدعم اختيار ملف أو عدة ملفات PDF معاً من منظومة الفاتورة الإلكترونية لمصلحة الضرائب المصرية (ETA).
                </div>
              </div>

              {/* Processing Progress */}
              {isProcessing && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center gap-3">
                  <div className="w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin shrink-0"></div>
                  <div className="flex-1">
                    <div className="text-xs font-bold text-emerald-950 mb-1">
                      جاري فك وتحليل ملفات الـ PDF واستخراج الحسابات...
                    </div>
                    <div className="w-full bg-emerald-200 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-emerald-600 h-full transition-all duration-300"
                        style={{
                          width: `${(processedCount / (totalFiles || 1)) * 100}%`,
                        }}
                      ></div>
                    </div>
                  </div>
                  <div className="text-xs font-bold text-emerald-800 font-mono">
                    {processedCount} / {totalFiles}
                  </div>
                </div>
              )}

              {/* Extracted Invoices Table */}
              {parsedInvoices.length > 0 && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm">
                        الفواتير المكتشفة ({parsedInvoices.length})
                      </h3>
                      <p className="text-xs text-slate-500">
                        راجع تفاصيل الفواتير والعملاء والنسب قبل الاعتماد النهائي
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleToggleSelectAll(true)}
                        className="text-xs px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                      >
                        تحديد الكل
                      </button>
                      <button
                        onClick={() => handleToggleSelectAll(false)}
                        className="text-xs px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                      >
                        إلغاء التحديد
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-80 overflow-y-auto">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-slate-100 text-slate-700 font-semibold sticky top-0 z-10 border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3 text-center">اختيار</th>
                          <th className="py-2.5 px-3">رقم الفاتورة</th>
                          <th className="py-2.5 px-3">التاريخ</th>
                          <th className="py-2.5 px-3">العميل (المشتري)</th>
                          <th className="py-2.5 px-3">الشركة (البائع)</th>
                          <th className="py-2.5 px-3 text-left">المبلغ قبل الضريبة</th>
                          <th className="py-2.5 px-3 text-left">الضريبة 14%</th>
                          <th className="py-2.5 px-3 text-left">الإجمالي</th>
                          <th className="py-2.5 px-3 text-center">نسبة العمولة %</th>
                          <th className="py-2.5 px-3 text-left text-emerald-800 bg-emerald-50/70">
                            العمولة المستحقة
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parsedInvoices.map((inv, index) => (
                          <tr
                            key={index}
                            className={`hover:bg-slate-50/70 transition-colors ${
                              inv.alreadyExists ? 'bg-amber-50/40 text-slate-400' : ''
                            }`}
                          >
                            <td className="py-2.5 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={inv.selected}
                                disabled={inv.alreadyExists}
                                onChange={() => handleToggleItem(index)}
                                className="w-4 h-4 rounded text-emerald-700 border-slate-300 focus:ring-emerald-500 cursor-pointer"
                              />
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                              {inv.invoiceNumber}
                              {inv.alreadyExists && (
                                <span className="mr-1.5 text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-sans">
                                  مسجلة مسبقاً
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-600">
                              {inv.date}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-slate-900">
                                {inv.buyerName}
                              </div>
                              <div className="text-[10px] text-slate-500 font-mono flex items-center gap-1">
                                <span>ضريبي: {inv.buyerTaxNumber}</span>
                                {!inv.isExistingClient && (
                                  <span className="bg-emerald-100 text-emerald-800 px-1 rounded text-[9px] font-sans font-bold">
                                    عميل جديد
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-medium text-slate-800">
                                {inv.sellerName}
                              </div>
                              <div className="text-[10px] text-slate-500 font-mono flex items-center gap-1">
                                <span>ضريبي: {inv.sellerTaxNumber}</span>
                                {!inv.isExistingCompany && (
                                  <span className="bg-blue-100 text-blue-800 px-1 rounded text-[9px] font-sans font-bold">
                                    شركة جديدة
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-left font-mono font-bold text-slate-800">
                              {formatNumber(inv.amountBeforeTax)}
                            </td>
                            <td className="py-2.5 px-3 text-left font-mono text-slate-600">
                              {formatNumber(inv.taxAmount)}
                            </td>
                            <td className="py-2.5 px-3 text-left font-mono font-bold text-slate-900">
                              {formatNumber(inv.totalAmount)}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <div className="inline-flex items-center gap-1">
                                <input
                                  type="number"
                                  step="0.1"
                                  min="0"
                                  value={inv.commissionRate}
                                  onChange={(e) =>
                                    handleUpdateCommissionRate(
                                      index,
                                      parseFloat(e.target.value)
                                    )
                                  }
                                  className="w-14 text-center font-mono py-1 px-1.5 border border-slate-200 rounded-md focus:border-emerald-600 focus:outline-hidden"
                                />
                                <span className="text-slate-500 font-bold">%</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-left font-mono font-bold text-emerald-800 bg-emerald-50/40">
                              {formatCurrency(inv.commissionAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Summary Footer Bar */}
                  <div className="bg-slate-900 text-white p-4 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-6 text-xs">
                      <div>
                        <span className="text-slate-400 block">المحدد للاستيراد:</span>
                        <span className="text-base font-bold text-emerald-400 font-mono">
                          {selectedCount} فاتورة
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">إجمالي المبالغ قبل الضريبة:</span>
                        <span className="text-base font-bold font-mono">
                          {formatCurrency(totalAmountBeforeTaxSelected)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">إجمالي العمولات المستحقة:</span>
                        <span className="text-base font-bold text-emerald-400 font-mono">
                          {formatCurrency(totalCommissionSelected)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 w-full sm:w-auto">
                      <button
                        onClick={onClose}
                        className="px-4 py-2 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 font-medium text-xs transition-colors"
                      >
                        إلغاء
                      </button>
                      <button
                        onClick={handleExecuteImport}
                        disabled={selectedCount === 0}
                        className="flex-1 sm:flex-none px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:pointer-events-none text-white font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2"
                      >
                        <Check className="w-4 h-4" />
                        <span>اعتماد استيراد {selectedCount} فاتورة</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

