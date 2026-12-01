import React from 'react';
import { AlertTriangle, X } from 'lucide-react';

export type ConfirmModalTone = 'danger' | 'warning' | 'primary';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  details?: React.ReactNode;
  confirmLabel: string;
  busyLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmModalTone;
  icon?: React.ReactNode;
  busy?: boolean;
  zIndexClass?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

const TONE_STYLES: Record<
  ConfirmModalTone,
  {
    iconBox: string;
    iconText: string;
    confirmBtn: string;
  }
> = {
  danger: {
    iconBox: 'bg-red-50 border-red-200',
    iconText: 'text-red-600',
    confirmBtn: 'bg-red-600 hover:bg-red-700',
  },
  warning: {
    iconBox: 'bg-amber-50 border-amber-200',
    iconText: 'text-amber-700',
    confirmBtn: 'bg-amber-600 hover:bg-amber-700',
  },
  primary: {
    iconBox: 'bg-blue-50 border-blue-200',
    iconText: 'text-blue-700',
    confirmBtn: 'bg-blue-700 hover:bg-blue-800',
  },
};

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  details,
  confirmLabel,
  busyLabel,
  cancelLabel = 'Batal',
  tone = 'warning',
  icon,
  busy = false,
  zIndexClass = 'z-50',
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  const styles = TONE_STYLES[tone];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className={`fixed inset-0 ${zIndexClass} bg-slate-900/55 flex items-center justify-center p-4`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) {
          onCancel();
        }
      }}
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-4 sm:p-6 max-h-[90vh] overflow-y-auto shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${styles.iconBox}`}
            >
              {icon ?? <AlertTriangle className={`w-4 h-4 ${styles.iconText}`} aria-hidden="true" />}
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">{title}</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">{description}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="text-slate-400 hover:text-slate-700 disabled:opacity-50 cursor-pointer shrink-0"
            aria-label={`Tutup ${title}`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {details && (
          <div className="mt-4 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
            {details}
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 rounded-lg cursor-pointer ${styles.confirmBtn}`}
          >
            {busy ? busyLabel || 'Memproses...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
