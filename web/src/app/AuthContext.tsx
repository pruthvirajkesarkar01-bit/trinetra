import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { getFirebaseClientAuth } from '../config/firebase';
import { ApiClient, requestDevToken } from '../services/apiClient';
import type { UserProfile } from '../types/trinetra';

interface AuthContextValue {
  user: UserProfile | null;
  authLoading: boolean;
  authMode: 'firebase' | 'local';
  popupBlockedFallbackUrl: string | null;
  getIdToken: () => Promise<string | null>;
  apiClient: ApiClient;
  loginWithGoogle: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (displayName: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updateProfileSettings: (patch: Partial<UserProfile>) => void;
  logout: () => Promise<void>;
  logoutAllDevices: () => Promise<void>;
}

const STORAGE_KEY = 'trinetra_phase2_session';
const TOKEN_STORAGE_KEY = 'trinetra_dev_token';

const defaultUser: UserProfile = {
  uid: 'usr_demo_01',
  email: 'operator@trinetra.local',
  displayName: 'Lead Operator',
  sessionTimeoutMinutes: 30,
  requireScreenshotConsent: true,
};

const AuthContext = createContext<AuthContextValue | null>(null);

function loadStoredUser(): UserProfile | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const firebaseAuth = useMemo(() => getFirebaseClientAuth(), []);
  const [user, setUser] = useState<UserProfile | null>(() =>
    firebaseAuth ? null : loadStoredUser()
  );
  const [authLoading, setAuthLoading] = useState<boolean>(() => Boolean(firebaseAuth));
  const [popupBlockedFallbackUrl, setPopupBlockedFallbackUrl] = useState<string | null>(null);

  const persistLocal = useCallback((next: UserProfile | null, token?: string | null) => {
    setUser(next);
    try {
      if (next) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
      } else {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const getIdToken = useCallback(async () => {
    if (firebaseAuth?.currentUser) {
      return firebaseAuth.currentUser.getIdToken();
    }
    try {
      return localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  }, [firebaseAuth]);

  const apiClient = useMemo(() => new ApiClient(getIdToken), [getIdToken]);

  useEffect(() => {
    if (!firebaseAuth) {
      setAuthLoading(false);
      return;
    }
    return onAuthStateChanged(firebaseAuth, (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setAuthLoading(false);
      } else {
        setUser({
          uid: fbUser.uid,
          email: fbUser.email ?? '',
          displayName: fbUser.displayName ?? fbUser.email?.split('@')[0] ?? 'Operator',
          sessionTimeoutMinutes: 30,
          requireScreenshotConsent: true,
        });
        setAuthLoading(false);
        void apiClient.getMe().catch(() => undefined);
      }
    });
  }, [firebaseAuth, apiClient]);

  const loginWithGoogle = async () => {
    setPopupBlockedFallbackUrl(null);
    if (typeof window !== 'undefined') {
      const standaloneUrl = new URL(window.location.href);
      if (standaloneUrl.hostname === '127.0.0.1') {
        standaloneUrl.hostname = 'localhost';
        window.location.replace(standaloneUrl.toString());
        return;
      }
    }

    if (!firebaseAuth) {
      const token = await requestDevToken('operator@trinetra.local', 'Operator');
      persistLocal(defaultUser, token);
      return;
    }

    try {
      const cred = await signInWithPopup(firebaseAuth, new GoogleAuthProvider());
      setUser({
        uid: cred.user.uid,
        email: cred.user.email ?? '',
        displayName: cred.user.displayName ?? cred.user.email?.split('@')[0] ?? 'Operator',
        sessionTimeoutMinutes: 30,
        requireScreenshotConsent: true,
      });
      await apiClient.getMe().catch(() => undefined);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain' ||
        (typeof window !== 'undefined' && window.self !== window.top)
      ) {
        if (typeof window !== 'undefined') {
          setPopupBlockedFallbackUrl(window.location.href);
        }
      }
      throw err;
    }
  };

  const login = async (email: string, password: string) => {
    if (!email.includes('@') || password.length < 6) {
      throw new Error('Enter a valid email address and a password of at least 6 characters.');
    }

    if (firebaseAuth) {
      const cred = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
      setUser({
        uid: cred.user.uid,
        email: cred.user.email ?? email.trim().toLowerCase(),
        displayName: cred.user.displayName ?? email.split('@')[0] ?? 'Operator',
        sessionTimeoutMinutes: 30,
        requireScreenshotConsent: true,
      });
      await apiClient.getMe().catch(() => undefined);
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const displayName = cleanEmail.split('@')[0] || 'Operator';
    const token = await requestDevToken(cleanEmail, displayName);
    persistLocal(
      {
        ...defaultUser,
        email: cleanEmail,
        displayName,
      },
      token
    );
  };

  const register = async (displayName: string, email: string, password: string) => {
    if (!displayName.trim()) {
      throw new Error('Display name is required.');
    }
    if (!email.includes('@') || password.length < 8) {
      throw new Error('Use a valid email and a password of at least 8 characters.');
    }

    if (firebaseAuth) {
      const cred = await createUserWithEmailAndPassword(firebaseAuth, email.trim(), password);
      await updateProfile(cred.user, { displayName: displayName.trim() });
      setUser({
        uid: cred.user.uid,
        email: cred.user.email ?? email.trim().toLowerCase(),
        displayName: displayName.trim(),
        sessionTimeoutMinutes: 30,
        requireScreenshotConsent: true,
      });
      await apiClient.getMe().catch(() => undefined);
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const token = await requestDevToken(cleanEmail, displayName.trim());
    persistLocal(
      {
        ...defaultUser,
        uid: `usr_${Date.now()}`,
        email: cleanEmail,
        displayName: displayName.trim(),
      },
      token
    );
  };

  const sendPasswordReset = async (email: string) => {
    if (!email.includes('@')) {
      throw new Error('Enter a valid account email address.');
    }
    if (firebaseAuth) {
      await sendPasswordResetEmail(firebaseAuth, email.trim());
    }
  };

  const updateProfileSettings = (patch: Partial<UserProfile>) => {
    if (!user) return;
    const updated = { ...user, ...patch };
    if (firebaseAuth) {
      setUser(updated);
    } else {
      persistLocal(updated);
    }
  };

  const logout = async () => {
    if (firebaseAuth) {
      await signOut(firebaseAuth);
      setUser(null);
    } else {
      persistLocal(null);
    }
  };

  const logoutAllDevices = async () => {
    try {
      const token = await getIdToken();
      if (token) {
        await apiClient.logoutAll();
      }
    } catch {
      // Proceed with local sign-out
    }
    await logout();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        authMode: firebaseAuth ? 'firebase' : 'local',
        popupBlockedFallbackUrl,
        getIdToken,
        apiClient,
        loginWithGoogle,
        login,
        register,
        sendPasswordReset,
        updateProfileSettings,
        logout,
        logoutAllDevices,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
