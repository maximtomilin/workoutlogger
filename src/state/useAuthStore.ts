import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { closeAccount, getRememberedUser, openAccount } from '../offline/account';
import { login, logout, registerAccount } from '../services/authService';
import type { User } from '../types';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authError: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  initializeSession: () => () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,
  authError: null,
  login: async (email, password) => {
    const user = await login(email, password);
    openAccount(user);
    set({ user, isAuthenticated: true, authError: null });
  },
  register: async (email, password) => {
    const result = await registerAccount(email, password);
    if (result.requiresEmailConfirmation) return true;
    openAccount(result.user);
    set({ user: result.user, isAuthenticated: true, authError: null });
    return false;
  },
  logout: async () => {
    await logout();
    await closeAccount();
    set({ user: null, isAuthenticated: false, authError: null });
  },
  initializeSession: () => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        void closeAccount();
        set({ user: null, isAuthenticated: false, isLoading: false, authError: null });
      } else if (event !== 'INITIAL_SESSION' && event !== 'SIGNED_IN' && session?.user.email) {
        const user = { id: session.user.id, email: session.user.email };
        openAccount(user);
        set({
          user,
          isAuthenticated: true,
          isLoading: false,
          authError: null,
        });
      }
    });

    (async () => {
      // Android remembers who signed in, so the app opens without waiting for a connection
      const remembered = await getRememberedUser();
      if (remembered) {
        openAccount(remembered);
        set({ user: remembered, isAuthenticated: true, isLoading: false, authError: null });
      }

      const { data, error } = await supabase.auth.getSession();
      if (remembered) {
        // An error means Supabase could not be reached. Without one, the sign-in is really gone.
        if (!error && !data.session) {
          await closeAccount();
          set({ user: null, isAuthenticated: false, isLoading: false, authError: null });
        }
        return;
      }

      if (error) throw error;
      const authUser = data.session?.user;
      if (authUser?.email) {
        const { error: claimError } = await supabase.rpc('claim_legacy_data');
        if (claimError) throw claimError;
        const user = { id: authUser.id, email: authUser.email };
        openAccount(user);
        set({
          user,
          isAuthenticated: true,
          isLoading: false,
          authError: null,
        });
      } else {
        set({ user: null, isAuthenticated: false, isLoading: false, authError: null });
      }
    })().catch((error: unknown) => {
      set({
        user: null,
        isAuthenticated: false,
        isLoading: false,
        authError: error instanceof Error ? error.message : 'Could not restore your session.',
      });
    });

    return () => subscription.unsubscribe();
  },
}));
