import React, { useState } from 'react';
import {
  FileCode,
  Download,
  Copy,
  Check,
  Terminal,
  Database,
  CheckCircle2,
  PlayCircle,
  ExternalLink,
} from 'lucide-react';
import { PYTHON_SCRIPT_CONTENT } from '../data/pythonCode';
import { downloadPythonScriptFile } from '../utils/formatters';

export const PythonCodeView: React.FC = () => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(PYTHON_SCRIPT_CONTENT);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-slate-900 text-white p-6 rounded-2xl border border-slate-800 shadow-md">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="bg-emerald-700 text-emerald-100 text-xs px-2.5 py-0.5 rounded-full font-mono font-semibold">
                Python 3.8+ Script
              </span>
              <span className="text-xs text-slate-400">
                برنامج محاسبة بايثون كامل ومستقل
              </span>
            </div>
            <h2 className="text-xl font-black text-white">
              برنامج حسابات الفواتير والعمولات بلغة البايثون (accounting_system.py)
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              كود بايثون متكامل وجاهز للتشغيل فوراً على جهازك. يحتوي على قاعدة بيانات SQLite3 مدمجة، وحساب تلقائي للنسبة قبل الضريبة مع إضافة ضريبة 14%، وتجميع فواتير العميل شهرياً بسيريال فريد وباسم الشركة المصدرة، مع إمكانية التصدير لملفات إكسل CSV.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={handleCopy}
              className="py-2.5 px-4 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition-colors flex items-center gap-1.5"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>تم نسخ الكود</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>نسخ الكود بالكامل</span>
                </>
              )}
            </button>
            <button
              onClick={downloadPythonScriptFile}
              className="py-2.5 px-5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors flex items-center gap-2 shadow-sm"
            >
              <Download className="w-4 h-4" />
              <span>تحميل ملف accounting_system.py</span>
            </button>
          </div>
        </div>
      </div>

      {/* Instructions & Features Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            <Terminal className="w-4 h-4 text-emerald-700" />
            <span>طريقة التشغيل على جهازك</span>
          </div>
          <div className="bg-slate-950 text-slate-200 p-3 rounded-lg font-mono text-[11px] space-y-1.5 ltr" dir="ltr">
            <p className="text-emerald-400"># 1. حمل الملف accounting_system.py</p>
            <p className="text-slate-400"># 2. افتح موجه الأوامر (CMD أو Terminal)</p>
            <p className="text-amber-300 font-bold">python accounting_system.py</p>
          </div>
          <p className="text-[11px] text-slate-500">
            يعمل مباشرة دون الحاجة لأي مكتبات خارجية لأن SQLite3 و datetime و csv مدمجة مع بايثون تلقائياً.
          </p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            <Database className="w-4 h-4 text-emerald-700" />
            <span>حفظ البيانات المحلي (SQLite)</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            البرنامج ينشئ ملف قاعدة بيانات <strong>accounting_pre_tax.db</strong> على جهازك لحفظ:
          </p>
          <ul className="text-xs text-slate-600 space-y-1 pr-4 list-disc">
            <li>الشركات المصدرة للفواتير (السجل والبطاقة)</li>
            <li>العملاء ونسب المحاسبة المخصصة</li>
            <li>الفواتير ومبالغها قبل الضريبة وضريبة 14%</li>
            <li>السدادات والدفعات النقدية والبنكية</li>
          </ul>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            <span>المطالبة الشهرية المجمعة</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            الخيار رقم (2) في قائمة البايثون يُولد تقرير كشف الحساب الشهري بالسيريال <strong>CLM-202611-C01-003</strong>:
          </p>
          <ul className="text-xs text-slate-600 space-y-1 pr-4 list-disc">
            <li>إجمالي كل شركة مصدرة على حدة</li>
            <li>تفصيل كل فاتورة بسيريالها الخاص</li>
            <li>تصدير فوري لكشف حساب Excel CSV</li>
          </ul>
        </div>
      </div>

      {/* Code Viewer Container */}
      <div className="bg-slate-950 rounded-xl border border-slate-800 shadow-md overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-slate-800 text-xs text-slate-300">
          <div className="flex items-center gap-2 font-mono">
            <FileCode className="w-4 h-4 text-emerald-400" />
            <span>accounting_system.py</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs transition-colors flex items-center gap-1"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
            </button>
            <button
              onClick={downloadPythonScriptFile}
              className="px-3 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-medium transition-colors flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تحميل</span>
            </button>
          </div>
        </div>

        <div className="p-4 max-h-[550px] overflow-y-auto ltr text-left" dir="ltr">
          <pre className="font-mono text-xs text-slate-200 leading-relaxed">
            <code>{PYTHON_SCRIPT_CONTENT}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
