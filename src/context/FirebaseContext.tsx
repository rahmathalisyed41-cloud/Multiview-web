import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, FOUNDER_EMAIL, googleProvider } from '../firebase';
import {
  loadActiveCuratedStreams,
  loadGlobalAppConfig,
  loadUserSubscription,
  syncUserAccountOnLogin,
} from '../services/firestoreService';
import {
  type AppConfig,
  type CuratedStream,
  DEFAULT_APP_CONFIG,
  type UserProfile,
  type UserSubscription,
} from '../types/database';

interface FirebaseContextValue {
  authReady: boolean;
  user: User | null;
  userProfile: UserProfile | null;
  userSubscription: UserSubscription | null;
  hasActiveSubscription: boolean;
  isFounder: boolean;
  appConfig: AppConfig;
  curatedStreams: CuratedStream[];
  authError: string | null;
  signingIn: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshPublicData: () => Promise<void>;
  refreshUserSubscription: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [userSubscription, setUserSubscription] = useState<UserSubscription | null>(null);
  const [appConfig, setAppConfig] = useState<AppConfig>(DEFAULT_APP_CONFIG);
  const [curatedStreams, setCuratedStreams] = useState<CuratedStream[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const refreshPublicData = useCallback(async () => {
    try {
      const [config, streams] = await Promise.all([
        loadGlobalAppConfig(),
        loadActiveCuratedStreams(),
      ]);
      setAppConfig(config);
      setCuratedStreams(streams);
    } catch (error) {
      console.error('Failed to load public platform config:', error);
    }
  }, []);

  const refreshUserSubscription = useCallback(async () => {
    if (!auth.currentUser) {
      setUserSubscription(null);
      return;
    }
    try {
      const sub = await loadUserSubscription(auth.currentUser.uid);
      setUserSubscription(sub);
    } catch (error) {
      console.error('Failed to load user subscription:', error);
    }
  }, []);

  useEffect(() => {
    void refreshPublicData();
  }, [refreshPublicData]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);

      if (nextUser) {
        try {
          const [profile, sub] = await Promise.all([
            syncUserAccountOnLogin(nextUser),
            loadUserSubscription(nextUser.uid).catch(() => null),
          ]);
          setUserProfile(profile);
          setUserSubscription(sub);
        } catch (error) {
          console.error('Failed to sync user profile:', error);
        }
      } else {
        setUserProfile(null);
        setUserSubscription(null);
      }

      setAuthReady(true);
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error: unknown) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Google sign-in could not be completed.';
      setAuthError(msg);
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const isFounder =
    Boolean(user) &&
    user?.email === FOUNDER_EMAIL &&
    user?.emailVerified === true;

  const hasActiveSubscription = Boolean(
    isFounder ||
      (userSubscription &&
        userSubscription.status === 'active' &&
        (userSubscription.expiresAt?.toMillis() ?? 0) > Date.now())
  );

  return (
    <FirebaseContext.Provider
      value={{
        authReady,
        user,
        userProfile,
        userSubscription,
        hasActiveSubscription,
        isFounder,
        appConfig,
        curatedStreams,
        authError,
        signingIn,
        signInWithGoogle,
        signOutUser,
        refreshPublicData,
        refreshUserSubscription,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider.');
  }
  return ctx;
}
