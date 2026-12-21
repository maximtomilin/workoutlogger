import { supabase } from '../lib/supabase';

export type Friend = {
  user_id: string;
  display_name: string;
  friend_code: string;
  streak_count: number;
};

export type FriendRequest = {
  request_id: string;
  user_id: string;
  display_name: string;
  friend_code: string;
  direction: 'incoming' | 'outgoing';
  created_at: string;
};

export type FriendOverview = {
  friendCode: string;
  friends: Friend[];
  requests: FriendRequest[];
};

export async function getFriendOverview(): Promise<FriendOverview> {
  const [codeResult, friendsResult, requestsResult] = await Promise.all([
    supabase.rpc('get_my_friend_code'),
    supabase.rpc('list_my_friends'),
    supabase.rpc('list_friend_requests'),
  ]);

  if (codeResult.error) throw new Error(codeResult.error.message);
  if (friendsResult.error) throw new Error(friendsResult.error.message);
  if (requestsResult.error) throw new Error(requestsResult.error.message);
  if (!codeResult.data) throw new Error('Your friend code could not be loaded.');
  if (!friendsResult.data) throw new Error('Your friend list could not be loaded.');
  if (!requestsResult.data) throw new Error('Your friend requests could not be loaded.');

  return {
    friendCode: codeResult.data,
    friends: friendsResult.data,
    requests: requestsResult.data,
  };
}

export async function sendFriendRequest(friendCode: string): Promise<void> {
  const { error } = await supabase.rpc('send_friend_request', {
    p_friend_code: friendCode.trim(),
  });
  if (error) throw new Error(error.message);
}

export async function respondToFriendRequest(
  requestId: string,
  accept: boolean
): Promise<void> {
  const { error } = await supabase.rpc('respond_to_friend_request', {
    p_request_id: requestId,
    p_accept: accept,
  });
  if (error) throw new Error(error.message);
}
