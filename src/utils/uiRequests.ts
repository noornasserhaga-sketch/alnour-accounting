/**
 * طلب تأكيد متزامن (Promise<bool>) عبر نافذة التأكيد الموحّدة.
 * يُستخدم داخلياً بدلاً من window.confirm.
 */
let handler: ((opts: UIRequestOptions) => Promise<boolean>) | null = null;

export interface UIRequestOptions {
  title: string;
  message: string;
  detail?: string;
  confirmLabel?: string;
  danger?: boolean;
  requireText?: string;
}

export function registerUIRequestHandler(fn: (opts: UIRequestOptions) => Promise<boolean>): void {
  handler = fn;
}

export async function requestConfirm(opts: UIRequestOptions): Promise<boolean> {
  if (handler) return handler(opts);
  // احتياطي في حال عدم تركيب المزوّد
  return window.confirm(`${opts.title}\n\n${opts.message}`);
}

/** تأكيد سريع لعمليات الحذف */
export function requestDelete(what: string, detail?: string): Promise<boolean> {
  return requestConfirm({
    title: 'تأكيد الحذف',
    message: `هل أنت متأكد من حذف ${what}؟`,
    detail,
    confirmLabel: 'حذف',
    danger: true,
  });
}
