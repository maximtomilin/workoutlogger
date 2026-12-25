import { api } from '../lib/api';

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
  const [profile, friends, requests] = await Promise.all([
    api.get<{ friend_code: string }>('/profile'),
    api.get<Friend[]>('/friends'),
    api.get<FriendRequest[]>('/friend-requests'),
  ]);
  return { friendCode: profile.friend_code, friends, requests };
}

export function sendFriendRequest(friendCode: string): Promise<void> {
  return api.post('/friend-requests', { friend_code: friendCode.trim() });
}

export function respondToFriendRequest(requestId: string, accept: boolean): Promise<void> {
  return api.post(`/friend-requests/${requestId}/respond`, { accept });
}
