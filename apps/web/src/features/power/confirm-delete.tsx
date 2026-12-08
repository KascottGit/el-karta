import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/button';

/** Asks before something that takes other things with it is deleted; one tap each way. */
export function ConfirmDelete({
  text,
  onConfirm,
  onCancel,
}: {
  text: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div role="alertdialog" aria-label={text} className="flex flex-col gap-2 rounded-md border p-3">
      <p className="text-sm">{text}</p>
      <div className="flex gap-2">
        <Button type="button" variant="destructive" className="min-h-11 flex-1" onClick={onConfirm}>
          {t('power.confirmDelete')}
        </Button>
        <Button type="button" variant="outline" className="min-h-11 flex-1" onClick={onCancel}>
          {t('power.cancel')}
        </Button>
      </div>
    </div>
  );
}
