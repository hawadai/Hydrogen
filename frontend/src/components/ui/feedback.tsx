import { AnimatePresence, motion } from 'framer-motion';
import { CircleAlert, X, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { EASE_OUT } from '../../animations';
import { Button, ButtonLink, cx } from './primitives';

/** Built on <dialog> for native focus trapping and Escape handling. */
export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useTranslation();
  useEffect(() => {
    const dialog = ref.current;
    if (open && dialog && !dialog.open) {
      dialog.showModal();
      // a field marked for it gets the cursor, instead of the close button
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }
  }, [open]);
  if (!open) return null;
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={title}
      className="dialog m-auto max-h-[90dvh] w-[min(34rem,calc(100vw-2rem))] overscroll-contain rounded-3xl border border-line bg-card p-0 text-fg shadow-2xl backdrop:bg-[#04141a]/60 backdrop:backdrop-blur-sm"
    >
      <div className="p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <Button variant="ghost" onClick={onClose} aria-label={t('nav.close')} className="size-11 p-0!">
            <X className="size-5" />
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function ConfirmationDialog({ open, title, message, onConfirm, onCancel }: { open: boolean; title: string; message: string; onConfirm: () => void; onCancel: () => void }) {
  const { t } = useTranslation();
  return (
    <Modal open={open} title={title} onClose={onCancel}>
      <p className="text-muted">{message}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          {t('common.confirm')}
        </Button>
      </div>
    </Modal>
  );
}

export function EmptyState({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      <Icon className="mb-3 size-9 text-muted" aria-hidden />
      <p className="font-semibold">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useTranslation();
  const planNeeded = [t('plans.limitReached'), t('plans.needed')].includes(message); // trying again would not help
  return (
    <div role="alert" className="flex flex-col items-center px-4 py-8 text-center">
      <CircleAlert className="mb-3 size-9 text-high" aria-hidden />
      <p className="max-w-sm">{message}</p>
      {planNeeded && <ButtonLink to="/plans" className="mt-4">{t('plans.see')}</ButtonLink>}
      {onRetry && !planNeeded && (
        <Button variant="secondary" className="mt-4" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      )}
    </div>
  );
}

export function SkeletonLoader({ lines = 3, className }: { lines?: number; className?: string }) {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t('common.loading')} className={cx('space-y-3', className)}>
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="h-4 animate-pulse rounded bg-raised" style={{ width: `${95 - ((i * 17) % 40)}%` }} />
      ))}
    </div>
  );
}

export function Toast({ message }: { message: string | null }) {
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] z-50 lg:bottom-4 flex justify-center px-4">
      <AnimatePresence>
        {message && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16, transition: { duration: 0.15 } }} transition={{ duration: 0.3, ease: EASE_OUT }} className="rounded-xl border border-line bg-card px-4 py-3 text-sm shadow-lg">
            {message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
