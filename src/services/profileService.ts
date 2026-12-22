import { supabase } from '../lib/supabase';
import { withCache } from '../offline/account';

const MAX_DISPLAY_NAME_LENGTH = 32;

export function getMyDisplayName(): Promise<string | null> {
  return withCache('display-name', loadMyDisplayName);
}

async function loadMyDisplayName(): Promise<string | null> {
  const { data, error } = await supabase.rpc('get_my_display_name');
  if (error) throw new Error(error.message);
  if (data !== null && typeof data !== 'string') {
    throw new Error('Your screen name could not be loaded.');
  }
  return data;
}

export async function saveMyDisplayName(displayName: string): Promise<void> {
  const normalizedName = displayName.trim();
  if (!normalizedName) throw new Error('Enter a screen name.');
  if (normalizedName.length > MAX_DISPLAY_NAME_LENGTH) {
    throw new Error(`Screen names must be ${MAX_DISPLAY_NAME_LENGTH} characters or fewer.`);
  }

  const { error } = await supabase.rpc('save_my_display_name', {
    p_display_name: normalizedName,
  });
  if (error) throw new Error(error.message);
}
