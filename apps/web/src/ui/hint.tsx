import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { createStore, useStore } from 'zustand';
import { persist } from 'zustand/middleware';
import { cn } from './utils';

interface HintState {
  dismissed: Record<string, true>;
  dismiss(id: string): void;
}

/** Dismissed hints, remembered on this device. */
export const hintStore = createStore<HintState>()(
  persist(
    (set) => ({
      dismissed: {},
      dismiss: (id) => {
        set((s) => ({ dismissed: { ...s.dismissed, [id]: true } }));
      },
    }),
    { name: 'el-karta-hints', partialize: (s) => ({ dismissed: s.dismissed }) },
  ),
);

/**
 * The one way to show a hint: a short line that can be dismissed for good. Keep the text to one
 * sentence; longer help does not belong in the editor.
 */
export function Hint({
  id,
  inline = false,
  children,
  className,
}: {
  id: string;
  /** In a panel rather than floating over the canvas: no shadow, on the muted background. */
  inline?: boolean;
  children: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const dismissed = useStore(hintStore, (s) => s.dismissed[id] === true);
  if (dismissed) return null;
  return (
    <div
      role="note"
      className={cn(
        'flex min-h-11 items-center gap-1 rounded-xl pl-3 text-[13px]',
        inline ? 'bg-muted/60' : 'border bg-background shadow-[0_2px_8px_rgb(0_0_0/0.12)]',
        className,
      )}
    >
      <span className="flex-1 py-2">{children}</span>
      <button
        type="button"
        aria-label={t('hint.dismiss')}
        className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted"
        onClick={() => {
          hintStore.getState().dismiss(id);
        }}
      >
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
