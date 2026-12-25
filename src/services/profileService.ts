import { api } from '../lib/api';
import { withCache } from '../offline/account';

const MAX_DISPLAY_NAME_LENGTH = 32;

export function getMyDisplayName(): Promise<string | null> {
  return withCache('display-name', loadMyDisplayName);
}

async function loadMyDisplayName(): Promise<string | null> {
  return (await api.get<{ display_name: string | null }>('/profile')).display_name;
}

export async function saveMyDisplayName(displayName: string): Promise<void> {
  const normalizedName = displayName.trim();
  if (!normalizedName) throw new Error('Enter a screen name.');
  if (normalizedName.length > MAX_DISPLAY_NAME_LENGTH) {
    throw new Error(`Screen names must be ${MAX_DISPLAY_NAME_LENGTH} characters or fewer.`);
  }

  await api.put('/profile/display-name', { display_name: normalizedName });
}
