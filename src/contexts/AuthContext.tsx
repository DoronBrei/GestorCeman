import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { UserProfile } from '../types/ceman';

const BOOTSTRAP_ADMIN_EMAIL = 'upjsacharlie@gmail.com';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  isAuthorized: boolean;
  authReady: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthError(null);
      if (!currentUser) {
        setProfile(null);
        setAuthReady(true);
        return;
      }

      const isBootstrapAdmin =
        currentUser.emailVerified && currentUser.email === BOOTSTRAP_ADMIN_EMAIL;

      const userRef = doc(db, 'users', currentUser.uid);
      try {
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const data = snap.data() as Omit<UserProfile, 'id'>;
          setProfile({ id: snap.id, ...data });
        } else {
          const newProfile = {
            uid: currentUser.uid,
            email: currentUser.email || '',
            displayName: currentUser.displayName || currentUser.email || 'Operador',
            role: isBootstrapAdmin ? ('admin' as const) : ('operador' as const),
            ativo: isBootstrapAdmin,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, newProfile);
          setProfile({
            id: currentUser.uid,
            uid: newProfile.uid,
            email: newProfile.email,
            displayName: newProfile.displayName,
            role: newProfile.role,
            ativo: newProfile.ativo,
          });
        }
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.GET, `users/${currentUser.uid}`);
        } catch (wrapped) {
          setAuthError(wrapped instanceof Error ? wrapped.message : 'Erro ao carregar perfil.');
        }
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : 'Não foi possível concluir o login.'
      );
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  const isAdmin =
    Boolean(user?.emailVerified && user.email === BOOTSTRAP_ADMIN_EMAIL) ||
    profile?.role === 'admin';

  const isAuthorized = Boolean(user && (isAdmin || profile?.ativo));

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isAdmin,
        isAuthorized,
        authReady,
        authError,
        signInWithGoogle,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  return ctx;
}
