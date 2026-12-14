import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog';
import { registerUIRequestHandler, UIRequestOptions } from '../../utils/uiRequests';

/**
 * مزوّد نافذة التأكيد الموحّدة على مستوى التطبيق.
 * يجعل requestConfirm() متاحة من أي مكان (بما فيها App.tsx).
 */
export const ConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [opts, setOpts] = useState<UIRequestOptions | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);

  useEffect(() => {
    registerUIRequestHandler(
      (o) =>
        new Promise<boolean>((resolve) => {
          resolver.current = resolve;
          setOpts(o);
        })
    );
  }, []);

  const settle = useCallback((v: boolean) => {
    resolver.current?.(v);
    resolver.current = null;
    setOpts(null);
  }, []);

  return (
    <>
      {children}
      <ConfirmDialog
        isOpen={!!opts}
        title={opts?.title || ''}
        message={opts?.message || ''}
        detail={opts?.detail}
        confirmLabel={opts?.confirmLabel}
        danger={opts?.danger}
        requireText={opts?.requireText}
        onConfirm={() => settle(true)}
        onClose={() => settle(false)}
      />
    </>
  );
};
