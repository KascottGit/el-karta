import { useTranslation } from 'react-i18next';
import { PageNotice } from '@/features/projects/page-notice';

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <PageNotice
      title={t('notFound.title')}
      message={t('notFound.message')}
      primary={{ label: t('notFound.back'), to: '/' }}
    />
  );
}
