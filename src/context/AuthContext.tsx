import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import {
  User,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut,
  onAuthStateChanged,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithRedirectGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const pendingSignInRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    getRedirectResult(auth)
      .then(async (result) => {
        if (result?.user) {
          setUser(result.user);
          const idToken = await result.user.getIdToken();
          setToken(idToken);
        }
      })
      .catch((err) => {
        console.warn('Redirect result warning:', err);
      });

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          const idToken = await currentUser.getIdToken();
          setToken(idToken);
        } catch (error: any) {
          if (error?.code === 'auth/network-request-failed') {
            console.warn('Network temporarily unavailable while refreshing auth token.');
          } else {
            console.error('Error getting auth token:', error);
          }
        }
      } else {
        setToken(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    if (pendingSignInRef.current) {
      return pendingSignInRef.current;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const offlineErr = new Error('Sin conexión a Internet.') as Error & { code: string };
      offlineErr.code = 'auth/network-request-failed';
      throw offlineErr;
    }

    const promise = (async () => {
      try {
        const result = await signInWithPopup(auth, googleAuthProvider);
        const idToken = await result.user.getIdToken();
        setToken(idToken);
      } catch (error: any) {
        if (error?.code === 'auth/network-request-failed') {
          console.warn('Google sign-in network request failed:', error?.message || error);
        } else {
          console.error('Error signing in with Google:', error);
        }
        throw error;
      } finally {
        pendingSignInRef.current = null;
      }
    })();

    pendingSignInRef.current = promise;
    return promise;
  };

  const signInWithRedirectGoogle = async () => {
    await signInWithRedirect(auth, googleAuthProvider);
  };

  const signOut = async () => {
    try {
      await firebaseSignOut(auth);
      setUser(null);
      setToken(null);
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        signInWithGoogle,
        signInWithRedirectGoogle,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
