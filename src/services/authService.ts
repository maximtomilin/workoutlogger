import { supabase } from '../lib/supabase';
import type { User } from '../types';

export async function login(email: string, password: string): Promise<User> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw new Error(error.message);
  if (!data.user?.email) throw new Error('Supabase returned a user without an email address.');

  const { error: claimError } = await supabase.rpc('claim_legacy_data');
  if (claimError) throw new Error(claimError.message);

  return { id: data.user.id, email: data.user.email };
}

export type RegistrationResult = {
  user: User;
  requiresEmailConfirmation: boolean;
};

export async function registerAccount(
  email: string,
  password: string
): Promise<RegistrationResult> {
  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
  });
  if (error) throw new Error(error.message);
  if (!data.user?.email) throw new Error('Supabase returned a user without an email address.');

  if (data.session) {
    const { error: claimError } = await supabase.rpc('claim_legacy_data');
    if (claimError) throw new Error(claimError.message);
  }

  return {
    user: { id: data.user.id, email: data.user.email },
    requiresEmailConfirmation: data.session === null,
  };
}

export async function logout(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
}

export async function getCurrentUser(): Promise<User | null> {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw new Error(error.message);
  if (!data.user) return null;
  if (!data.user.email) throw new Error('Supabase returned a user without an email address.');
  return { id: data.user.id, email: data.user.email };
}
