import React, { useState, useEffect, useRef } from 'react';
import { Lock, Shield, KeyRound, AlertCircle, Delete } from 'lucide-react';
import { AppUser } from '../types';
import { verifyPin, ROLE_LABELS } from '../utils/security';

/**
 * شاشة القفل / تسجيل الدخول
 * تُعرض عند بدء التشغيل (إن كان هناك مستخدم محفوظ) أو عند القفل اليدوي/التلقائي.
 */
interface LockScreenProps {
  users: AppUser[];
  businessName: string;
  /** المستخدم الذي كان نشطاً — يُبرز في القائمة */
  lastUser?: AppUser | null;
  /** هل هذه أول مرة (لا يوجد مستخدم سابق)؟ */
  firstRun?: boolean;
  onUnlock: (user: AppUser) => void;
}

export const LockScreen: React.FC<LockScreenProps> = ({ users, businessName, lastUser, onUnlock }) => {
  const active = users.filter((u) => u.isActive);
  const [selectedId, setSelectedId] = useState<string>(
    lastUser?.id || active[0]?.id || ''
  );
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = active.find((u) => u.id === selectedId);

  useEffect(() => {
    inputRef.current?.focus();
  }, [selectedId]);

  useEffect(() => {
    setPin('');
    setError('');
  }, [selectedId]);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selected || busy) return;
    if (!selected.pin) {
      onUnlock(selected);
      return;
    }
    if (!pin) {
      setError('يرجى إدخال رمز الدخول');
      return;
    }
    setBusy(true);
    try {
      const ok = await verifyPin(pin, selected);
      if (ok) {
        onUnlock(selected);
      } else {
        setAttempts((a) => a + 1);
        setError('رمز الدخول غير صحيح. حاول مرة أخرى.');
        setPin('');
      }
    } finally {
      setBusy(false);
    }
  };

  const press = (d: string) => {
    if (d === 'del') setPin((p) => p.slice(0, -1));
    else if (d === 'clear') setPin('');
    else if (pin.length < 8) setPin((p) => p + d);
    setError('');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-950 flex items-center justify-center p-4 font-sans">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 mb-3">
            <Lock className="w-7 h-7 text-emerald-400" />
          </div>
          <h1 className="text-2xl font-black text-white">{businessName}</h1>
          <p className="text-xs text-emerald-200/70 mt-1">قفل البرنامج — يرجى تسجيل الدخول للمتابعة</p>
        </div>

        <div className="bg-white rounded-2xl shadow-2xl p-6 space-y-4">
          {/* اختيار المستخدم */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1.5">المستخدم</label>
            <div className="grid grid-cols-1 gap-2 max-h-40 overflow-y-auto">
              {active.length === 0 && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2">
                  لا يوجد مستخدمون نشطون. يرجى استعادة نسخة احتياطية.
                </p>
              )}
              {active.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setSelectedId(u.id)}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-right transition-colors ${
                    selectedId === u.id
                      ? 'bg-emerald-50 border-emerald-400 ring-1 ring-emerald-300'
                      : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                        u.role === 'admin'
                          ? 'bg-emerald-800 text-emerald-200'
                          : u.role === 'cashier'
                          ? 'bg-blue-800 text-blue-200'
                          : 'bg-purple-800 text-purple-200'
                      }`}
                    >
                      <Shield className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{u.name}</div>
                      <div className="text-[10px] text-slate-500">{ROLE_LABELS[u.role]}</div>
                    </div>
                  </div>
                  {u.pin && <KeyRound className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                </button>
              ))}
            </div>
          </div>

          {selected?.pin ? (
            <form onSubmit={submit} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                  رمز الدخول (PIN)
                </label>
                <input
                  ref={inputRef}
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value.replace(/[^\d]/g, '').slice(0, 8));
                    setError('');
                  }}
                  className="w-full px-3 py-2.5 text-center text-lg tracking-[0.4em] font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
                  placeholder="••••"
                />
              </div>

              {/* لوحة أرقام */}
              <div className="grid grid-cols-3 gap-1.5">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => press(d)}
                    className="py-2.5 text-sm font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => press('clear')}
                  className="py-2.5 text-[11px] font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  مسح
                </button>
                <button
                  type="button"
                  onClick={() => press('0')}
                  className="py-2.5 text-sm font-bold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={() => press('del')}
                  className="py-2.5 flex items-center justify-center text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  <Delete className="w-4 h-4" />
                </button>
              </div>

              {error && (
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {error}
                  {attempts >= 3 && ' — تواصل مع المدير العام إذا نسيت الرمز.'}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-sm transition-colors disabled:opacity-50"
              >
                {busy ? 'جارٍ التحقق...' : 'دخول'}
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => selected && onUnlock(selected)}
              disabled={!selected}
              className="w-full py-2.5 text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-sm transition-colors disabled:opacity-50"
            >
              دخول بدون رمز
            </button>
          )}

          <p className="text-[10px] text-center text-slate-400 leading-relaxed">
            البيانات محفوظة محلياً على هذا الجهاز فقط.
            <br />
            يتم قفل البرنامج تلقائياً عند ترك الجهاز بدون استخدام.
          </p>
        </div>
      </div>
    </div>
  );
};
