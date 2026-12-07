import type { Id } from '@el-karta/core';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useLoadedProject } from '@/features/projects/use-loaded-project';
import { UnsavedProjectNotice } from '@/features/projects/unsaved-project-notice';
import { EditorMessage } from './editor-top-bar';
import { FloorEditor } from './floor-editor';
import { useFlushOn } from './save/autosave-context';

export function EditorPage() {
  const { t } = useTranslation();
  const { projectId = '', floorId = '' } = useParams();
  const project = useLoadedProject(projectId);
  const { model, failed } = project;
  const navigate = useNavigate();
  const { search } = useLocation();
  const openFloor = useCallback(
    (id: Id) => void navigate({ pathname: `/projects/${projectId}/floors/${id}`, search }),
    [navigate, projectId, search],
  );
  useFlushOn(floorId);

  const backTo = `/projects/${projectId}`;
  if (failed) {
    return (
      <EditorMessage backTo="/">
        <p className="text-destructive">{t('project.notFound')}</p>
      </EditorMessage>
    );
  }
  if (project.blockedBy) {
    return (
      <EditorMessage backTo={backTo}>
        <UnsavedProjectNotice project={project} />
      </EditorMessage>
    );
  }
  if (!model) {
    return (
      <EditorMessage backTo={backTo}>
        <p className="text-muted-foreground">{t('common.loading')}</p>
      </EditorMessage>
    );
  }
  return <FloorEditor floorId={floorId} backTo={backTo} onOpenFloor={openFloor} />;
}
