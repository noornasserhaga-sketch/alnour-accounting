import React, { useState } from 'react';
import { Shield, User, UserCheck, KeyRound, X, Check, AlertCircle } from 'lucide-react';
import { AppUser } from '../types';
import { verifyPin } from '../utils/security';

interface UserSwitchModalProps {
  isOpen: boolean;
  onClose: () => void;
  users: AppUser[];
  currentUser: AppUser;
  onSelectUser: (user: AppUser) => void;
}

export const UserSwitchModal: React.FC<UserSwitchModalProps> = ({
  isOpen,
  onClose,
  users,
  currentUser,
  onSelectUser,
}) => {
  const [selectedTarget, setSelectedTarget] = useState<AppUser | null>(null);
  const [enteredPin, setEnteredPin] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const handleStartSwitch = (user: AppUser) => {
    if (user.id === currentUser.id) {
      onClose();
      return;
    }
    setSelectedTarget(user);
    setEnteredPin('');
    setErrorMsg('');
  };

  const [busy, setBusy] = useState(false);

  const handleConfirmPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTarget || busy) return;

    setBusy(true);
    try {
      const ok = await verifyPin(enteredPin, selectedTarget);
      if (!ok) {
        setErrorMsg('رمز PIN غير صحيح، يرجى المحاولة مرة أخرى');
        return;
      }
      onSelectUser(selectedTarget);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'admin':
        return {
          label: 'مدير عام (أدمن)',
          bg: 'bg-emerald-100 text-emerald-800 border-emerald-300',
          icon: Shield,
        };
      case 'cashier':
        return {
          label: 'كاشير الخزينة',
          bg: 'bg-blue-100 text-blue-800 border-blue-300',
          icon: UserCheck,
        };
      case 'accountant':
        return {
          label: 'محاسب',
          bg: 'bg-purple-100 text-purple-800 border-purple-300',
          icon: User,
        };
      default:
        return {
          label: role,
          bg: 'bg-slate-100 text-slate-800 border-slate-300',
          icon: User,
        };
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in no-print">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Modal Header */}
        <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-700/60 rounded-lg">
              <KeyRound className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">تبديل المستخدم الحالي</h3>
              <p className="text-xs text-slate-300">تسجيل الدخول بدور الأدمن أو الكاشير</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5">
          {!selectedTarget ? (
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700">
                اختر الحساب الذي تريد التبديل إليه:
              </label>

              <div className="space-y-2">
                {users.filter(u => u.isActive).map((u) => {
                  const roleInfo = getRoleBadge(u.role);
                  const Icon = roleInfo.icon;
                  const isCurrent = u.id === currentUser.id;

                  return (
                    <button
                      key={u.id}
                      onClick={() => handleStartSwitch(u)}
                      className={`w-full p-3.5 rounded-xl border text-right transition-all flex items-center justify-between ${
                        isCurrent
                          ? 'bg-emerald-50/60 border-emerald-300 ring-2 ring-emerald-500/20'
                          : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            u.role === 'admin'
                              ? 'bg-emerald-800 text-emerald-200'
                              : u.role === 'cashier'
                              ? 'bg-blue-800 text-blue-200'
                              : 'bg-purple-800 text-purple-200'
                          }`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="font-bold text-sm text-slate-900 flex items-center gap-2">
                            <span>{u.name}</span>
                            {isCurrent && (
                              <span className="text-[10px] bg-emerald-600 text-white px-2 py-0.5 rounded-full font-semibold">
                                الحالي
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5 font-mono">
                            <span>@{u.username}</span>
                            <span>•</span>
                            <span className="text-[11px]">{u.pin ? 'محمي بـ PIN' : 'بدون رمز'}</span>
                          </div>
                        </div>
                      </div>

                      <span
                        className={`text-xs font-semibold px-2.5 py-1 rounded-lg border ${roleInfo.bg}`}
                      >
                        {roleInfo.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs text-slate-600 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  <strong>رموز الدخول الافتراضية:</strong> للأدمن (<code>1234</code>) • وللكاشير (<code>1111</code>) • وللمحاسب (<code>2222</code>).
                </span>
              </div>
            </div>
          ) : (
            <form onSubmit={handleConfirmPin} className="space-y-4">
              <div className="text-center space-y-1">
                <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center">
                  <KeyRound className="w-6 h-6" />
                </div>
                <h4 className="font-bold text-slate-900 text-base">
                  تأكيد الدخول: {selectedTarget.name}
                </h4>
                <p className="text-xs text-slate-500">
                  يرجى إدخال رمز PIN المكون من 4 أرقام للمتابعة
                </p>
              </div>

              <div>
                <input
                  type="password"
                  maxLength={6}
                  autoFocus
                  required
                  value={enteredPin}
                  onChange={(e) => {
                    setEnteredPin(e.target.value);
                    setErrorMsg('');
                  }}
                  placeholder="• • • •"
                  className="w-full py-3 text-center text-2xl tracking-widest font-mono font-bold border-2 border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 tabular-nums"
                />
                {errorMsg && (
                  <p className="text-xs text-rose-600 font-semibold text-center mt-2 animate-fade-in">
                    {errorMsg}
                  </p>
                )}
              </div>

              <div className="text-center text-[11px] text-slate-400">
                الرمز محفوظ مشفراً ولا يمكن عرضه — اطلبه من المدير العام إذا نسيتَه.
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedTarget(null)}
                  className="flex-1 py-2.5 px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200"
                >
                  رجوع لقائمة الحسابات
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 px-4 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors shadow-sm flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>تأكيد التبديل</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
