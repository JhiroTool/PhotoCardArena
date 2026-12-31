import React, {createContext, useContext, useEffect, useState} from 'react';
import type {Session, User} from '@supabase/supabase-js';
import {supabase} from '../lib/supabase';

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{error: string | null}>;
  signUp: (
    email: string,
    password: string,
  ) => Promise<{error: string | null; needsConfirm: boolean}>;
  resetPassword: (email: string) => Promise<{error: string | null}>;
  deleteAccount: () => Promise<{error: string | null}>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({children}: {children: React.ReactNode}): React.JSX.Element {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({data}) => {
        setSession(data.session);
        setLoading(false);
      })
      .catch(() => {
        setSession(null);
        setLoading(false);
      });
    const {data: listener} = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
    });
    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    const {error} = await supabase.auth.signInWithPassword({email, password});
    return {error: error?.message ?? null};
  };

  const signUp = async (email: string, password: string) => {
    const {data, error} = await supabase.auth.signUp({email, password});
    return {
      error: error?.message ?? null,
      // When email confirmation is on, there is no session until the user
      // opens the link in the inbox.
      needsConfirm: !error && !data.session,
    };
  };

  const resetPassword = async (email: string) => {
    const {error} = await supabase.auth.resetPasswordForEmail(email.trim());
    return {error: error?.message ?? null};
  };

  const deleteAccount = async () => {
    const {error} = await supabase.rpc('delete_own_account');
    return {error: error?.message ?? null};
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        loading,
        signIn,
        signUp,
        resetPassword,
        deleteAccount,
        signOut,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return value;
}
