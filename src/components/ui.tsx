import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { CheckCircle2, ChevronLeft, ChevronRight, Loader2, Plus, RefreshCw, TrendingUp, UserRound, X } from 'lucide-react';
import { ToastContext, useSubmit } from '@/lib/hooks';

export const cardClass = 'rounded-2xl border border-[#eee5dc] bg-white shadow-[0_8px_22px_rgba(64,41,21,0.035)]';
export const inputClass = 'w-full rounded-xl border border-[#e7ded6] bg-[#fdfbf9] px-3.5 py-2.5 text-sm text-[#221d19] outline-none transition placeholder:text-[#b4aaa1] focus:border-[#f28a32] focus:ring-4 focus:ring-[#f28a32]/10 disabled:opacity-60';
const primaryClass = 'flex w-fit items-center justify-center gap-2 rounded-xl bg-[#f47712] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#db650b] disabled:cursor-not-allowed disabled:opacity-60';
const secondaryClass = 'flex w-fit items-center justify-center gap-2 rounded-xl border border-[#edd8c4] bg-white px-4 py-3 text-sm font-semibold text-[#3e342b] shadow-sm transition hover:border-[#f39a4c] disabled:opacity-60';

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const show = useCallback((message: string) => setToast({ id: Date.now(), message }), []);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div role="status" aria-live="polite" className="fixed bottom-6 left-1/2 z-[70] -translate-x-1/2 px-4">
        {toast && <p className="flex items-center gap-2 rounded-xl bg-[#2a211c] px-4 py-3 text-sm font-semibold text-white shadow-lg"><CheckCircle2 className="h-4 w-4 text-[#7ed08b]" /> {toast.message}</p>}
      </div>
    </ToastContext.Provider>
  );
}

export function SectionHeader({ title, eyebrow, description, loading, onRefresh, onAdd, addLabel }: { title: string; eyebrow: string; description: string; loading?: boolean; onRefresh?: () => void; onAdd?: () => void; addLabel?: string }) {
  return (
    <div className="relative mb-6 overflow-hidden rounded-[26px] border border-[#f0e2d5] bg-[#fff3e4] px-5 py-7 sm:px-8 lg:px-10">
      <div className="absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[#f8b25b]/25 blur-3xl" />
      <div className="relative">
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[#df6c0c]">{eyebrow}</p>
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <h1 className="font-display text-[32px] font-bold leading-none tracking-[-0.045em] text-[#211a15] sm:text-[40px]">{title}</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#73675d]">{description}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {onRefresh && <button type="button" disabled={loading} onClick={onRefresh} className={secondaryClass}><RefreshCw className={`h-4 w-4 text-[#e9700d] ${loading ? 'animate-spin' : ''}`} /> Refresh</button>}
            {onAdd && <button type="button" onClick={onAdd} className={primaryClass}><Plus className="h-4 w-4" /> {addLabel ?? 'Add new'}</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SectionStat({ value, label, note }: { value: number | undefined; label: string; note: string }) {
  return <div className={`${cardClass} p-5`}><div className="flex items-start justify-between"><span className="font-display text-3xl font-bold tracking-[-0.04em] text-[#211c18]">{value === undefined ? '—' : value.toLocaleString('en-IN')}</span><div className="rounded-xl bg-[#fff0dd] p-2 text-[#ed720c]"><TrendingUp className="h-4 w-4" /></div></div><p className="mt-3 text-xs font-semibold text-[#625950]">{label}</p><p className="mt-1 text-[11px] font-medium text-[#8b7f76]">{note}</p></div>;
}

const BADGE_TONES: Record<string, string> = {
  active: 'bg-[#edf9ed] text-[#318a3d]',
  verified: 'bg-[#edf9ed] text-[#318a3d]',
  accepted: 'bg-[#edf9ed] text-[#318a3d]',
  completed: 'bg-[#eaf3fd] text-[#2c6aa8]',
  pending: 'bg-[#fff4dd] text-[#b06c0b]',
  suspended: 'bg-[#fff0ee] text-[#b43e32]',
  rejected: 'bg-[#fff0ee] text-[#b43e32]',
};

export function Badge({ value, tone }: { value: string; tone?: string }) {
  const color = BADGE_TONES[tone ?? value.toLowerCase()] ?? 'bg-[#f3eee9] text-[#6f645b]';
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold capitalize ${color}`}>{value}</span>;
}

export function Avatar({ url, icon: Icon = UserRound }: { url: string | null; icon?: LucideIcon }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return url && url !== failedUrl
    ? <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setFailedUrl(url)} className="h-10 w-10 shrink-0 rounded-xl object-cover" />
    : <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fff0dd] text-[#ef770e]"><Icon className="h-4 w-4" /></div>;
}

export function IconButton({ label, icon: Icon, onClick, danger }: { label: string; icon: LucideIcon; onClick: () => void; danger?: boolean }) {
  return <button type="button" title={label} aria-label={label} onClick={onClick} className={`rounded-lg p-2 transition ${danger ? 'text-[#b7776f] hover:bg-[#fff0ee] hover:text-[#b43e32]' : 'text-[#81756c] hover:bg-[#fff4ea] hover:text-[#dc6509]'}`}><Icon className="h-4 w-4" /></button>;
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f5c8c2] bg-[#fff0ee] px-4 py-3 text-sm font-medium text-[#b43e32]"><span className="min-w-0 flex-1">{message}</span>{onRetry && <button type="button" onClick={onRetry} className="font-bold underline underline-offset-2">Try again</button>}</div>;
}

export function Loading({ label = 'Loading...' }: { label?: string }) {
  return <p className="flex items-center justify-center gap-2 py-10 text-sm text-[#8b7f76]"><Loader2 className="h-4 w-4 animate-spin text-[#ef780d]" /> {label}</p>;
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const button = 'rounded-lg border border-[#eadfd5] p-2 text-[#5e554e] transition hover:border-[#f39a4c] disabled:cursor-not-allowed disabled:opacity-40';
  return (
    <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#f3ece6] pt-4 text-xs text-[#81756c]">
      <span>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total.toLocaleString('en-IN')}</span>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Previous page" className={button} disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft className="h-4 w-4" /></button>
        <span className="font-semibold">Page {page} of {pages}</span>
        <button type="button" aria-label="Next page" className={button} disabled={page >= pages} onClick={() => onPage(page + 1)}><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

function useEscape(onClose: () => void) {
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.key === 'Escape') latest.current();
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, []);
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return <button type="button" onClick={onClose} aria-label="Close" className="rounded-xl p-2 text-[#7e7269] transition hover:bg-[#fff3e5] hover:text-[#dc6509]"><X className="h-5 w-5" /></button>;
}

export function Drawer({ eyebrow, title, subtitle, onClose, children }: { eyebrow: string; title: string; subtitle?: string; onClose: () => void; children: ReactNode }) {
  useEscape(onClose);
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" onClick={onClose} className="fixed inset-0 bg-[#1d1712]/35 backdrop-blur-sm" />
      <aside className="relative z-10 flex h-full w-full max-w-[500px] flex-col bg-[#fbf8f4] shadow-[-20px_0_60px_rgba(40,24,10,0.18)]">
        <div className="flex items-start justify-between gap-4 border-b border-[#eee4db] bg-white px-6 py-5">
          <div className="min-w-0"><p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#df6c0c]">{eyebrow}</p><h2 className="truncate font-display text-xl font-bold text-[#211a15]">{title}</h2>{subtitle && <p className="truncate text-xs text-[#7d7066]">{subtitle}</p>}</div>
          <CloseButton onClose={onClose} />
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">{children}</div>
      </aside>
    </div>
  );
}

export function DetailCard({ title, children }: { title: string; children: ReactNode }) {
  return <section className={`${cardClass} p-5`}><h3 className="mb-2 font-display text-base font-bold text-[#2a221b]">{title}</h3>{children}</section>;
}

export function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return <div className="flex flex-col gap-0.5 border-t border-[#f3ece6] py-3 first:border-t-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"><span className="shrink-0 text-xs font-medium text-[#8a7d72]">{label}</span><span className="break-words text-sm font-semibold text-[#2a221b] sm:text-right">{value || 'Not provided'}</span></div>;
}

/** A form in a dialog. It stays open with its values if saving fails. */
export function FormModal({ title, submitLabel, danger, saving, error, onSubmit, onClose, children, disabled }: { title: string; submitLabel: string; danger?: boolean; saving: boolean; error: string; onSubmit: () => void; onClose: () => void; children: ReactNode; disabled?: boolean }) {
  const close = () => {
    if (!saving) onClose();
  };
  useEscape(close);
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="fixed inset-0 bg-[#1d1712]/35 backdrop-blur-sm" />
      <form onSubmit={handleSubmit} noValidate className="relative z-10 flex max-h-[90vh] w-full max-w-[620px] flex-col overflow-hidden rounded-[22px] bg-white shadow-[0_30px_90px_rgba(40,24,10,0.25)]">
        <div className="flex items-center justify-between border-b border-[#eee4db] px-6 py-4"><h2 className="font-display text-lg font-bold text-[#211a15]">{title}</h2><CloseButton onClose={close} /></div>
        <div className="space-y-4 overflow-y-auto px-6 py-5">{children}</div>
        <div className="space-y-3 border-t border-[#eee4db] px-6 py-4">
          {error && <ErrorNote message={error} />}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={close} disabled={saving} className={secondaryClass}>Cancel</button>
            <button type="submit" disabled={saving || disabled} className={`${primaryClass} ${danger ? '!bg-[#c4473a] hover:!bg-[#a8392d]' : ''}`}>{saving && <Loader2 className="h-4 w-4 animate-spin" />} {saving ? 'Saving...' : submitLabel}</button>
          </div>
        </div>
      </form>
    </div>
  );
}

/** `group` is for controls made of several inputs or buttons, which a <label> would click by accident. */
export function FormField({ label, error, required, hint, wide, group, children }: { group?: boolean; label: string; error?: string; required?: boolean; hint?: string; wide?: boolean; children: ReactNode }) {
  const Wrapper = group ? 'div' : 'label';
  return <Wrapper className={`block ${wide ? 'sm:col-span-2' : ''}`}><span className="mb-1.5 block text-xs font-bold text-[#665c54]">{label}{required && <span className="text-[#c4473a]"> *</span>}</span>{children}{error ? <span className="mt-1 block text-xs font-medium text-[#b43e32]">{error}</span> : hint && <span className="mt-1 block text-xs text-[#94887e]">{hint}</span>}</Wrapper>;
}

export interface ActionRequest {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  /** Shows a reason box; `required` blocks submitting without one. */
  reason?: 'optional' | 'required';
  /** The admin must type this exactly before confirming. */
  typeToConfirm?: string;
  run: (reason: string) => Promise<void>;
}

/** Confirms an action. Unmount it (onClose) once it succeeds. */
export function ActionModal({ action, onClose }: { action: ActionRequest; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const [typed, setTyped] = useState('');
  const { saving, error, submit } = useSubmit();
  const blocked = (action.reason === 'required' && !reason.trim())
    || (action.typeToConfirm !== undefined && typed.trim() !== action.typeToConfirm.trim());
  const run = () => void submit(async () => {
    await action.run(reason.trim());
    onClose();
  });
  return (
    <FormModal title={action.title} submitLabel={action.confirmLabel} danger={action.danger} saving={saving} error={error} disabled={blocked} onSubmit={run} onClose={onClose}>
      <p className="text-sm leading-6 text-[#5e554e]">{action.message}</p>
      {action.reason && <FormField label="Reason" required={action.reason === 'required'}><textarea className={inputClass} rows={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></FormField>}
      {action.typeToConfirm !== undefined && <FormField label={`Type "${action.typeToConfirm}" to confirm`}><input className={inputClass} value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" /></FormField>}
    </FormModal>
  );
}
