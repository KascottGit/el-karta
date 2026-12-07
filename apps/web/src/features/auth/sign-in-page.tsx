import { zodResolver } from '@hookform/resolvers/zod';
import { MailCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router';
import { z } from 'zod';
import { authRedirectUrl, supabase } from '@/app/supabase';
import { Field, inputClass } from '@/features/floorplan/fields/field';
import { Button } from '@/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/ui/card';
import { Input } from '@/ui/input';
import { useSession } from './session-context';

const SignInForm = z.object({ email: z.email() });
type SignInForm = z.infer<typeof SignInForm>;

export function SignInPage() {
  const { t } = useTranslation();
  const { session } = useSession();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const form = useForm<SignInForm>({
    resolver: zodResolver(SignInForm),
    defaultValues: { email: '' },
  });

  if (session) return <Navigate to="/" replace />;

  const onSubmit = async ({ email }: SignInForm) => {
    setFailed(false);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: authRedirectUrl() },
    });
    if (error) setFailed(true);
    else setSentTo(email);
  };

  return (
    <div className="mx-auto my-auto w-full max-w-sm space-y-4">
      <Card className="gap-6 px-2 py-8">
        {sentTo ? (
          <CardContent className="space-y-4 text-center">
            <span className="mx-auto flex size-12 items-center justify-center rounded-xl bg-muted">
              <MailCheck aria-hidden className="size-6" />
            </span>
            <h1 className="text-lg font-semibold">{t('auth.sentTitle')}</h1>
            <p role="status" className="text-muted-foreground">
              {t('auth.sent', { email: sentTo })}
            </p>
            <Button
              variant="ghost"
              className="h-11 w-full"
              onClick={() => {
                setSentTo(null);
              }}
            >
              {t('auth.useOther')}
            </Button>
          </CardContent>
        ) : (
          <>
            <CardHeader className="text-center">
              <h1 className="text-lg font-semibold">{t('auth.title')}</h1>
              <CardDescription>{t('auth.description')}</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-4"
                onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
                noValidate
              >
                <Field label={t('auth.email')}>
                  {(id) => (
                    <>
                      <Input
                        id={id}
                        type="email"
                        autoComplete="email"
                        inputMode="email"
                        className={inputClass}
                        aria-invalid={form.formState.errors.email ? true : undefined}
                        {...form.register('email')}
                      />
                      {form.formState.errors.email && (
                        <p className="text-sm text-destructive">{t('auth.invalidEmail')}</p>
                      )}
                    </>
                  )}
                </Field>
                {failed && <p className="text-sm text-destructive">{t('auth.failed')}</p>}
                <Button
                  type="submit"
                  className="h-11 w-full"
                  disabled={form.formState.isSubmitting}
                >
                  {t('auth.submit')}
                </Button>
              </form>
            </CardContent>
          </>
        )}
      </Card>
      <p className="px-2 text-center text-xs text-muted-foreground">{t('app.safetyNote')}</p>
    </div>
  );
}
