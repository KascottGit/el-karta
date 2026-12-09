import { zodResolver } from '@hookform/resolvers/zod';
import { ProjectKind } from '@el-karta/core';
import { FolderPlus, Plus } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { z } from 'zod';
import { Field, inputClass } from '@/features/floorplan/fields/field';
import { SelectField } from '@/features/floorplan/fields/select-field';
import { Button } from '@/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/ui/card';
import { Input } from '@/ui/input';
import { PageHeader } from './page-header';
import { useReturnFocus } from './use-return-focus';
import { ProjectKindIcon } from './project-kind';
import { ProjectMenu } from './project-menu';
import { useCreateProject, useProjects } from './queries';

const NewProjectForm = z.object({ name: z.string().trim().min(1), kind: ProjectKind });
type NewProjectForm = z.infer<typeof NewProjectForm>;

export function ProjectListPage() {
  const { t } = useTranslation();
  const projects = useProjects();
  const [creating, setCreating] = useState(false);
  const { ref: newButtonRef, returnFocus } = useReturnFocus<HTMLButtonElement>();
  const empty = projects.data?.length === 0;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <PageHeader
        title={t('projects.title')}
        actions={
          !creating && (
            <Button
              ref={newButtonRef}
              className="h-11 px-4"
              onClick={() => {
                setCreating(true);
              }}
            >
              <Plus aria-hidden />
              {t('projects.new')}
            </Button>
          )
        }
      />
      {creating && (
        <NewProject
          onCancel={() => {
            returnFocus();
            setCreating(false);
          }}
        />
      )}
      {projects.isPending && <p className="text-muted-foreground">{t('common.loading')}</p>}
      {projects.isError && <p className="text-destructive">{t('common.loadFailed')}</p>}
      {empty && !creating && (
        <Card className="items-center px-6 py-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-xl bg-muted">
            <FolderPlus aria-hidden className="size-6" />
          </span>
          <h2 className="text-base font-semibold">{t('projects.empty')}</h2>
          <p className="max-w-sm text-muted-foreground">{t('projects.emptyHint')}</p>
        </Card>
      )}
      {!empty && projects.data && (
        <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {projects.data.map((project) => (
            <li
              key={project.id}
              className="flex items-center gap-1 rounded-xl bg-card pr-1 ring-1 ring-foreground/10"
            >
              <Link
                to={`/projects/${project.id}`}
                className="flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-xl p-3 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <ProjectKindIcon kind={project.kind} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{project.name}</span>
                  <span className="block truncate text-[13px] text-muted-foreground">
                    {t(`projectKind.${project.kind}`)}
                  </span>
                </span>
              </Link>
              <ProjectMenu project={project} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function NewProject({ onCancel }: { onCancel: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const create = useCreateProject();
  const form = useForm<NewProjectForm>({
    resolver: zodResolver(NewProjectForm),
    defaultValues: { name: '', kind: 'home' },
  });

  const onSubmit = async ({ name, kind }: NewProjectForm) => {
    const model = await create.mutateAsync({
      name,
      kind,
      buildingName: t('projects.defaultBuilding'),
      floorName: t('projects.defaultFloor'),
    });
    await navigate(`/projects/${model.project.id}`);
  };

  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>{t('projects.new')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          aria-label={t('projects.new')}
          onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
          noValidate
        >
          <Field label={t('projects.name')}>
            {(id) => (
              <>
                <Input
                  id={id}
                  className={inputClass}
                  autoComplete="off"
                  autoFocus
                  aria-invalid={form.formState.errors.name ? true : undefined}
                  {...form.register('name')}
                />
                {form.formState.errors.name && (
                  <p className="text-sm text-destructive">{t('projects.nameRequired')}</p>
                )}
              </>
            )}
          </Field>
          <Controller
            control={form.control}
            name="kind"
            render={({ field }) => (
              <SelectField
                label={t('projects.kind')}
                value={field.value}
                options={ProjectKind.options.map((kind) => ({
                  value: kind,
                  label: t(`projectKind.${kind}`),
                }))}
                onChange={field.onChange}
              />
            )}
          />
          {create.isError && (
            <p className="text-sm text-destructive">{t('projects.createFailed')}</p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" className="h-11 px-4" onClick={onCancel}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" className="h-11 px-4" disabled={form.formState.isSubmitting}>
              {t('projects.create')}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
