import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { Browser as CapacitorBrowser } from '@capacitor/browser';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { getFirebaseServices, isFirebaseConfigured } from './firebase';
import { firestoreSyncEngine } from './firestoreSync';
import type { SyncSnapshot } from './types';

export const NATIVE_MOBILE_AUTH_URL = 'https://controle-pessoal.cloud.run/auth-app';

export interface NativeAuthCallbackPayload {
  idToken: string | null;
  accessToken: string | null;
  error: string | null;
}

export function parseNativeAuthCallbackUrl(
  rawUrl: string,
): NativeAuthCallbackPayload | null {
  try {
    const parsed = new URL(rawUrl);
    if (
      parsed.protocol !== 'com.davissribeiro.controle:' ||
      parsed.hostname !== 'auth'
    ) {
      return null;
    }
    const fragment = parsed.hash.replace(/^#/, '');
    const params = fragment ? new URLSearchParams(fragment) : parsed.searchParams;
    return {
      idToken: params.get('id_token'),
      accessToken: params.get('access_token'),
      error: params.get('error'),
    };
  } catch {
    return null;
  }
}

export interface CloudUserInfo {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

interface SyncContextValue {
  configured: boolean;
  user: CloudUserInfo | null;
  authLoading: boolean;
  signingIn: boolean;
  authError: string | null;
  standaloneAuthUrl: string | null;
  sync: SyncSnapshot;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
}

const SyncContext = createContext<SyncContextValue | null>(null);

function mapUser(u: User | null): CloudUserInfo | null {
  if (!u) return null;
  return {
    uid: u.uid,
    email: u.email,
    displayName: u.displayName,
    photoURL: u.photoURL,
  };
}

function isEmbeddedFrame(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

function isNativeAppPlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

const POPUP_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/unauthorized-domain',
]);

export function SyncProvider({ children }: { children: ReactNode }) {
  const configured = isFirebaseConfigured();
  const [user, setUser] = useState<CloudUserInfo | null>(null);
  const [authLoading, setAuthLoading] = useState(configured);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [standaloneAuthUrl, setStandaloneAuthUrl] = useState<string | null>(
    null,
  );
  const [sync, setSync] = useState<SyncSnapshot>(() =>
    firestoreSyncEngine.getSnapshot(),
  );

  useEffect(() => {
    return firestoreSyncEngine.subscribe(setSync);
  }, []);

  useEffect(() => {
    if (!configured) return;
    // Skip attaching real Firebase Auth listeners during jsdom unit tests
    if (
      typeof import.meta !== 'undefined' &&
      (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE ===
        'test'
    ) {
      setAuthLoading(false);
      return;
    }

    const { auth } = getFirebaseServices();
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(mapUser(firebaseUser));
      setAuthLoading(false);
      if (firebaseUser) {
        setAuthError(null);
        setStandaloneAuthUrl(null);
        setSigningIn(false);
        void firestoreSyncEngine.attachUser(firebaseUser.uid);
      } else {
        firestoreSyncEngine.detachUser();
      }
    });

    const handleNativeCallbackUrl = async (url: string) => {
      const payload = parseNativeAuthCallbackUrl(url);
      if (!payload) return;

      CapacitorBrowser.close().catch(() => {});

      if (payload.error) {
        setAuthError(payload.error);
        setSigningIn(false);
        return;
      }

      if (!payload.idToken && !payload.accessToken) {
        setAuthError('Credencial do Google não recebida. Tente novamente.');
        setSigningIn(false);
        return;
      }

      setSigningIn(true);
      setAuthError(null);
      try {
        const credential = GoogleAuthProvider.credential(
          payload.idToken,
          payload.accessToken,
        );
        await signInWithCredential(auth, credential);
      } catch (err) {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Não foi possível concluir o login no aplicativo.',
        );
      } finally {
        setSigningIn(false);
      }
    };

    let removeUrlListener: (() => void) | null = null;
    let removeBrowserListener: (() => void) | null = null;

    if (isNativeAppPlatform()) {
      CapacitorApp.getLaunchUrl()
        .then((res) => {
          if (res?.url) {
            void handleNativeCallbackUrl(res.url);
          }
        })
        .catch(() => {});

      CapacitorApp.addListener('appUrlOpen', (event) => {
        void handleNativeCallbackUrl(event.url);
      })
        .then((handle) => {
          removeUrlListener = () => {
            void handle.remove();
          };
        })
        .catch(() => {});

      CapacitorBrowser.addListener('browserFinished', () => {
        window.setTimeout(() => {
          if (!auth.currentUser) {
            setSigningIn(false);
          }
        }, 1200);
      })
        .then((handle) => {
          removeBrowserListener = () => {
            void handle.remove();
          };
        })
        .catch(() => {});
    }

    return () => {
      unsub();
      removeUrlListener?.();
      removeBrowserListener?.();
      firestoreSyncEngine.detachUser();
    };
  }, [configured]);

  const signInWithGoogle = useCallback(async () => {
    if (!configured) return;
    setAuthError(null);

    if (isNativeAppPlatform()) {
      setSigningIn(true);
      try {
        await CapacitorBrowser.open({
          url: NATIVE_MOBILE_AUTH_URL,
          toolbarColor: '#0F766E',
        });
      } catch (err) {
        setSigningIn(false);
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Não foi possível abrir a tela de login no navegador.',
        );
      }
      return;
    }

    const standaloneUrl = new URL(window.location.href);
    if (standaloneUrl.hostname === '127.0.0.1') {
      standaloneUrl.hostname = 'localhost';
      window.location.replace(standaloneUrl.toString());
      return;
    }

    const embedded = isEmbeddedFrame();
    if (embedded) {
      setStandaloneAuthUrl(standaloneUrl.toString());
    }

    setSigningIn(true);
    try {
      const { auth } = getFirebaseServices();
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';

      if (POPUP_FALLBACK_CODES.has(code)) {
        if (embedded || code === 'auth/popup-blocked') {
          setStandaloneAuthUrl(standaloneUrl.toString());
        }
        setAuthError(
          code === 'auth/unauthorized-domain'
            ? 'Este endereço ainda não está autorizado para login. Abra no endereço oficial ou tente novamente em instantes.'
            : code === 'auth/popup-closed-by-user'
              ? 'A janela de login foi fechada antes de concluir. Tente novamente.'
              : 'Não foi possível concluir o login na janela pop-up. Você pode abrir o aplicativo direto no navegador para entrar.',
        );
      } else {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Não foi possível conectar com sua conta Google.',
        );
      }
    } finally {
      setSigningIn(false);
    }
  }, [configured]);

  const signOut = useCallback(async () => {
    if (!configured) return;
    const { auth } = getFirebaseServices();
    await firebaseSignOut(auth);
    firestoreSyncEngine.detachUser();
  }, [configured]);

  const syncNow = useCallback(async () => {
    await firestoreSyncEngine.syncNow();
  }, []);

  const value = useMemo<SyncContextValue>(
    () => ({
      configured,
      user,
      authLoading,
      signingIn,
      authError,
      standaloneAuthUrl,
      sync,
      signInWithGoogle,
      signOut,
      syncNow,
    }),
    [
      configured,
      user,
      authLoading,
      signingIn,
      authError,
      standaloneAuthUrl,
      sync,
      signInWithGoogle,
      signOut,
      syncNow,
    ],
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

const FALLBACK_SYNC_CONTEXT: SyncContextValue = {
  configured: false,
  user: null,
  authLoading: false,
  signingIn: false,
  authError: null,
  standaloneAuthUrl: null,
  sync: {
    mode: 'local_only',
    state: 'idle',
    lastSyncedAt: null,
    pendingCount: 0,
    errorMessage: null,
  },
  signInWithGoogle: async () => {},
  signOut: async () => {},
  syncNow: async () => {},
};

export function useSync(): SyncContextValue {
  const ctx = useContext(SyncContext);
  return ctx ?? FALLBACK_SYNC_CONTEXT;
}
