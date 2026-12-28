import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { getFirebaseServices, isFirebaseConfigured } from './firebase';
import { firestoreSyncEngine } from './firestoreSync';
import type { SyncSnapshot } from './types';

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
        void firestoreSyncEngine.attachUser(firebaseUser.uid);
      } else {
        firestoreSyncEngine.detachUser();
      }
    });

    return () => {
      unsub();
      firestoreSyncEngine.detachUser();
    };
  }, [configured]);

  const signInWithGoogle = useCallback(async () => {
    if (!configured) return;
    setAuthError(null);

    const standaloneUrl = new URL(window.location.href);
    if (standaloneUrl.hostname === '127.0.0.1') {
      standaloneUrl.hostname = 'localhost';
      window.location.replace(standaloneUrl.toString());
      return;
    }

    if (isEmbeddedFrame()) {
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
        setStandaloneAuthUrl(standaloneUrl.toString());
        setAuthError(
          code === 'auth/unauthorized-domain'
            ? 'Este endereço ainda não está autorizado para login. Abra no endereço oficial ou tente novamente em instantes.'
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
