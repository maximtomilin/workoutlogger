import { create } from 'zustand';
import { auth } from '../lib/api';
import { closeAccount, getRememberedUser, openAccount } from '../offline/account';
import { login, logout, registerAccount } from '../services/authService';
import type { User } from '../types';
import { closeTutorial, openTutorial, useTutorialStore } from './useTutorialStore';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authError: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  initializeSession: () => () => void;
}

// Right after signing in, the full user is on this device
async function openTutorialAfterSignIn(userId: string): Promise<void> {
  await openTutorial(userId, await auth.getSessionUser());
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,
  authError: null,
  login: async (email, password) => {
    const user = await login(email, password);
    await openTutorialAfterSignIn(user.id);
    openAccount(user);
    set({ user, isAuthenticated: true, authError: null });
  },
  register: async (email, password) => {
    const user = await registerAccount(email, password);
    await openTutorialAfterSignIn(user.id);
    openAccount(user);
    set({ user, isAuthenticated: true, authError: null });
  },
  logout: async () => {
    await logout();
    closeTutorial();
    await closeAccount();
    set({ user: null, isAuthenticated: false, authError: null });
  },
  initializeSession: () => {
    const stopListening = auth.onChange((account) => {
      if (!account) {
        closeTutorial();
        void closeAccount();
        set({ user: null, isAuthenticated: false, isLoading: false, authError: null });
        return;
      }
      const user = { id: account.id, email: account.email };
      void openTutorial(user.id, account).then(() => {
        if (useTutorialStore.getState().userId !== user.id) return; // signed out in the meantime
        openAccount(user);
        set({ user, isAuthenticated: true, isLoading: false, authError: null });
      });
    });

    (async () => {
      // Android remembers who signed in, so the app opens without waiting for a connection
      const remembered = await getRememberedUser();
      if (remembered) {
        await openTutorial(remembered.id, null);
        openAccount(remembered);
        set({ user: remembered, isAuthenticated: true, isLoading: false, authError: null });
      }

      let account;
      try {
        account = await auth.getSessionUser();
      } catch (e) {
        if (remembered) return; // the server can't be reached, so stay signed in
        throw e;
      }
      if (account?.id !== remembered?.id && remembered) {
        // The sign-in is really gone
        closeTutorial();
        await closeAccount();
      }
      if (!account) {
        set({ user: null, isAuthenticated: false, isLoading: false, authError: null });
        return;
      }
      const user = { id: account.id, email: account.email };
      await openTutorial(user.id, account);
      openAccount(user);
      set({ user, isAuthenticated: true, isLoading: false, authError: null });
    })().catch((error: unknown) => {
      set({
        user: null,
        isAuthenticated: false,
        isLoading: false,
        authError: error instanceof Error ? error.message : 'Could not restore your session.',
      });
    });

    return stopListening;
  },
}));
