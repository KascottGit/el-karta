import { CloudAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PageNotice } from './page-notice';
import type { LoadedProject } from './use-loaded-project';

/** Shown instead of a project while another open project still has changes that could not be saved. */
export function UnsavedProjectNotice({ project }: { project: LoadedProject }) {
  const { t } = useTranslation();
  if (!project.blockedBy) return null;
  return (
    <PageNotice
      alert
      icon={CloudAlert}
      title={t('unsavedProject.title')}
      message={t('unsavedProject.message', { name: project.blockedBy })}
      primary={{ label: t('unsavedProject.retry'), onClick: project.retry }}
      secondary={{ label: t('unsavedProject.discard'), onClick: project.discardOther }}
    />
  );
}
