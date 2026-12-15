import { create } from 'zustand';
import { supabase } from '../lib/supabase';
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
    set({ user, isAuthenticated: true, authError: null });
  },
  register: async (email, password) => {
    const result = await registerAccount(email, password);
    if (result.requiresEmailConfirmation) return true;
    set({ user: result.user, isAuthenticated: true, authError: null });
    return false;
  },
  logout: async () => {
    await logout();
    set({ user: null, isAuthenticated: false, authError: null });
  },
  initializeSession: () => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        set({ user: null, isAuthenticated: false, isLoading: false, authError: null });
      } else if (event !== 'INITIAL_SESSION' && event !== 'SIGNED_IN' && session?.user.email) {
        set({
          user: { id: session.user.id, email: session.user.email },
          isAuthenticated: true,
          isLoading: false,
          authError: null,
        });
      }
    });

    supabase.auth.getSession().then(async ({ data, error }) => {
      if (error) throw error;
      const authUser = data.session?.user;
      if (authUser?.email) {
        const { error: claimError } = await supabase.rpc('claim_legacy_data');
        if (claimError) throw claimError;
        set({
          user: { id: authUser.id, email: authUser.email },
          isAuthenticated: true,
          isLoading: false,
          authError: null,
        });
      } else {
        set({ user: null, isAuthenticated: false, isLoading: false, authError: null });
      }
    }).catch((error: unknown) => {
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
