import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { login, logout } from '../services/authService';
import type { User } from '../types';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authError: string | null;
  login: (email: string, password: string) => Promise<void>;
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
  logout: async () => {
    await logout();
    set({ user: null, isAuthenticated: false, authError: null });
  },
  initializeSession: () => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const email = session?.user.email;
      if (session?.user && email) {
        set({
          user: { id: session.user.id, email },
          isAuthenticated: true,
          isLoading: false,
          authError: null,
        });
      } else {
        set({ user: null, isAuthenticated: false, isLoading: false });
      }
    });

    supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      const authUser = data.session?.user;
      if (authUser?.email) {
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
