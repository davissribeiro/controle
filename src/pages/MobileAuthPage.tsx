import { useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  getRedirectResult,
  signInWithRedirect,
} from 'firebase/auth';
import { ArrowRight, CheckCircle2, Cloud, LayoutGrid } from 'lucide-react';
import { getFirebaseServices, isFirebaseConfigured } from '@/core/sync/firebase';
import { Button, Card } from '@/components/ui/primitives';

export const APP_AUTH_CALLBACK_SCHEME = 'com.davissribeiro.controle://auth';

export function buildAppAuthCallbackUrl(
  idToken?: string | null,
  accessToken?: string | null,
  error?: string | null,
): string {
  const params = new URLSearchParams();
  if (idToken) params.set('id_token', idToken);
  if (accessToken) params.set('access_token', accessToken);
  if (error) params.set('error', error);
  return `${APP_AUTH_CALLBACK_SCHEME}#${params.toString()}`;
}

export function MobileAuthPage() {
  const configured = isFirebaseConfigured();
  const [loading, setLoading] = useState(false);
  const [checkingRedirect, setCheckingRedirect] = useState(configured);
  const [error, setError] = useState<string | null>(null);
  const [returnUrl, setReturnUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!configured) return;
    let active = true;
    const { auth } = getFirebaseServices();

    getRedirectResult(auth)
      .then((result) => {
        if (!active || !result) return;
        const credential = GoogleAuthProvider.credentialFromResult(result);
        const idToken = credential?.idToken ?? null;
        const accessToken = credential?.accessToken ?? null;
        if (!idToken && !accessToken) {
          setError(
            'Não foi possível obter a credencial da sua conta Google. Tente novamente.',
          );
          return;
        }
        const callbackUrl = buildAppAuthCallbackUrl(idToken, accessToken);
        setReturnUrl(callbackUrl);
        window.location.href = callbackUrl;
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Não foi possível concluir o login com Google.',
        );
      })
      .finally(() => {
        if (active) setCheckingRedirect(false);
      });

    return () => {
      active = false;
    };
  }, [configured]);

  const handleStartGoogleLogin = async () => {
    if (!configured) {
      setError('Login em nuvem não configurado neste ambiente.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { auth } = getFirebaseServices();
      await signInWithRedirect(auth, new GoogleAuthProvider());
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível iniciar o login com Google.';
      setError(msg);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--surface-canvas)] text-[var(--text-primary)] flex items-center justify-center p-4">
      <Card className="w-full max-w-md space-y-5 p-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] flex items-center justify-center shrink-0">
            <LayoutGrid className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-semibold leading-tight">
              Conectar conta no Controle
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Autenticação segura para o aplicativo Android
            </p>
          </div>
        </div>

        {returnUrl ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 p-3 text-sm text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Conta autorizada! Se o aplicativo não abrir sozinho em alguns segundos, toque no botão abaixo.
              </span>
            </div>

            <a
              href={returnUrl}
              id="mobile-auth-return-link"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] px-4 py-3 text-sm font-semibold hover:opacity-95"
            >
              <span>Voltar para o aplicativo Controle</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-[var(--text-secondary)]">
              {checkingRedirect
                ? 'Validando retorno da sua conta Google...'
                : 'Toque abaixo para escolher sua conta Google e retornar automaticamente para o aplicativo no seu celular.'}
            </p>

            {error ? (
              <p className="text-xs text-[var(--danger-primary)] rounded-xl bg-[var(--danger-soft)] p-3">
                {error}
              </p>
            ) : null}

            <Button
              id="mobile-auth-google-btn"
              onClick={handleStartGoogleLogin}
              disabled={loading || checkingRedirect}
              className="w-full py-3"
            >
              <Cloud className="w-4 h-4" aria-hidden="true" />
              <span>
                {checkingRedirect
                  ? 'Verificando...'
                  : loading
                    ? 'Redirecionando...'
                    : 'Continuar com Google'}
              </span>
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
