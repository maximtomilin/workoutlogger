import { auth } from '../lib/api';
import type { User } from '../types';

export async function login(email: string, password: string): Promise<User> {
  const user = await auth.signIn(email.trim(), password);
  return { id: user.id, email: user.email };
}

export async function registerAccount(email: string, password: string): Promise<User> {
  const user = await auth.signUp(email.trim(), password);
  return { id: user.id, email: user.email };
}

export function logout(): Promise<void> {
  return auth.signOut();
}
