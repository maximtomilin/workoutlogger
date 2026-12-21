import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  getFriendOverview,
  respondToFriendRequest,
  sendFriendRequest,
  type FriendOverview,
} from '@/services/friendService';
import { useAuthStore } from '@/state/useAuthStore';
import { useSettingsStore } from '@/state/useSettingsStore';
import { useAppStyles, useAppTheme } from '@/theme/useAppTheme';

export default function ProfileScreen() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const darkMode = useSettingsStore((state) => state.darkMode);
  const setDarkMode = useSettingsStore((state) => state.setDarkMode);
  const theme = useAppTheme();
  const styles = useAppStyles(baseStyles);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [friendOverview, setFriendOverview] = useState<FriendOverview | null>(null);
  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [friendError, setFriendError] = useState<string | null>(null);
  const [friendMessage, setFriendMessage] = useState<string | null>(null);
  const [loadingFriends, setLoadingFriends] = useState(true);
  const [friendAction, setFriendAction] = useState<string | null>(null);

  const loadFriendOverview = useCallback(async () => {
    setLoadingFriends(true);
    setFriendError(null);
    try {
      setFriendOverview(await getFriendOverview());
    } catch (e) {
      setFriendError(e instanceof Error ? e.message : 'Could not load your friends.');
    } finally {
      setLoadingFriends(false);
    }
  }, []);

  useEffect(() => {
    void loadFriendOverview();
  }, [loadFriendOverview, user?.id]);

  async function submitFriendRequest() {
    setFriendAction('send');
    setFriendError(null);
    setFriendMessage(null);
    try {
      await sendFriendRequest(friendCodeInput);
      setFriendCodeInput('');
      setFriendMessage('Friend request sent.');
      await loadFriendOverview();
    } catch (e) {
      setFriendError(e instanceof Error ? e.message : 'Could not send friend request.');
    } finally {
      setFriendAction(null);
    }
  }

  async function handleFriendRequest(requestId: string, accept: boolean) {
    setFriendAction(requestId);
    setFriendError(null);
    setFriendMessage(null);
    try {
      await respondToFriendRequest(requestId, accept);
      setFriendMessage(accept ? 'Friend request accepted.' : 'Friend request declined.');
      await loadFriendOverview();
    } catch (e) {
      setFriendError(e instanceof Error ? e.message : 'Could not update friend request.');
    } finally {
      setFriendAction(null);
    }
  }

  async function signOut() {
    setSigningOut(true);
    setError(null);
    try {
      await logout();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not sign out.');
      setSigningOut(false);
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Profile & settings</Text>
        <View style={styles.card}>
          <Text style={styles.label}>Signed in as</Text>
          <Text style={styles.email}>{user?.email ?? 'Unknown account'}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Friends</Text>
          <Text style={styles.label}>Your friend code</Text>
          {loadingFriends && !friendOverview ? (
            <ActivityIndicator color={theme.accent} />
          ) : (
            <Text style={styles.friendCode}>
              {friendOverview?.friendCode ?? 'Unavailable'}
            </Text>
          )}
          <Text style={styles.description}>Share this code so others can add you.</Text>

          <View style={styles.addFriendRow}>
            <TextInput
              value={friendCodeInput}
              onChangeText={setFriendCodeInput}
              placeholder="Enter a friend code"
              placeholderTextColor="#888"
              autoCapitalize="characters"
              autoCorrect={false}
              style={styles.friendCodeInput}
              accessibilityLabel="Friend code"
            />
            <Pressable
              style={[
                styles.smallButton,
                (!friendCodeInput.trim() || friendAction !== null) && styles.disabled,
              ]}
              onPress={submitFriendRequest}
              disabled={!friendCodeInput.trim() || friendAction !== null}
              accessibilityRole="button"
            >
              <Text style={styles.smallButtonText}>
                {friendAction === 'send' ? 'Sending…' : 'Add'}
              </Text>
            </Pressable>
          </View>

          <Text style={styles.subheading}>Friend requests</Text>
          {!loadingFriends && friendOverview?.requests.length === 0 && (
            <Text style={styles.description}>No pending friend requests.</Text>
          )}
          {friendOverview?.requests.map((request) => (
            <View key={request.request_id} style={styles.friendRow}>
              <View style={styles.friendInfo}>
                <Text style={styles.friendEmail}>{request.email}</Text>
                <Text style={styles.description}>
                  {request.direction === 'incoming'
                    ? `Code: ${request.friend_code}`
                    : 'Request sent'}
                </Text>
              </View>
              {request.direction === 'incoming' ? (
                <View style={styles.requestActions}>
                  <Pressable
                    style={styles.smallButton}
                    onPress={() => handleFriendRequest(request.request_id, true)}
                    disabled={friendAction !== null}
                    accessibilityRole="button"
                  >
                    <Text style={styles.smallButtonText}>Accept</Text>
                  </Pressable>
                  <Pressable
                    style={styles.secondaryButton}
                    onPress={() => handleFriendRequest(request.request_id, false)}
                    disabled={friendAction !== null}
                    accessibilityRole="button"
                  >
                    <Text style={styles.secondaryButtonText}>Decline</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ))}

          <Text style={styles.subheading}>Your friends</Text>
          {!loadingFriends && friendOverview?.friends.length === 0 && (
            <Text style={styles.description}>Your accepted friends will appear here.</Text>
          )}
          {friendOverview?.friends.map((friend) => (
            <View key={friend.user_id} style={styles.friendRow}>
              <View style={styles.friendInfo}>
                <Text style={styles.friendEmail}>{friend.email}</Text>
                <Text style={styles.description}>Code: {friend.friend_code}</Text>
              </View>
            </View>
          ))}
          {friendError && <Text style={styles.error}>{friendError}</Text>}
          {friendMessage && <Text style={styles.success}>{friendMessage}</Text>}
          <Pressable
            style={styles.refreshButton}
            onPress={() => void loadFriendOverview()}
            disabled={loadingFriends || friendAction !== null}
            accessibilityRole="button"
          >
            <Text style={styles.refreshText}>
              {loadingFriends ? 'Refreshing…' : 'Refresh friends'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingTitle}>Dark mode</Text>
              <Text style={styles.description}>Use a darker appearance throughout the app.</Text>
            </View>
            <Switch
              value={darkMode}
              onValueChange={setDarkMode}
              trackColor={{ false: '#BDBDBD', true: theme.accent }}
              thumbColor={darkMode ? '#FFFFFF' : '#F4F4F4'}
              accessibilityLabel="Dark mode"
              accessibilityRole="switch"
              accessibilityState={{ checked: darkMode }}
            />
          </View>
        </View>

        {error && <Text style={styles.error}>{error}</Text>}

        <Pressable
          style={[styles.signOutButton, signingOut && styles.disabled]}
          onPress={signOut}
          disabled={signingOut}
          accessibilityRole="button"
        >
          {signingOut ? (
            <ActivityIndicator color={theme.primaryText} />
          ) : (
            <Text style={styles.signOutText}>Sign out</Text>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  content: {
    padding: 20,
    gap: 16,
  },
  title: { fontSize: 28, fontWeight: '700' },
  card: { padding: 16, borderRadius: 12, backgroundColor: '#f3f3f3', gap: 6 },
  label: { color: '#666', fontSize: 13 },
  email: { fontSize: 16, fontWeight: '600' },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  settingInfo: { flex: 1, gap: 4 },
  settingTitle: { fontSize: 16, fontWeight: '600' },
  description: { color: '#666', fontSize: 13, lineHeight: 18 },
  error: { color: '#c00' },
  success: { color: '#16803c', fontSize: 14 },
  sectionTitle: { fontSize: 19, fontWeight: '700' },
  friendCode: { fontSize: 22, fontWeight: '700', letterSpacing: 2 },
  addFriendRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  friendCodeInput: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#111',
    backgroundColor: '#fff',
  },
  smallButton: {
    backgroundColor: '#111',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallButtonText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  secondaryButton: {
    borderWidth: 1,
    borderColor: '#bbb',
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: { color: '#333', fontSize: 13, fontWeight: '600' },
  subheading: { fontSize: 15, fontWeight: '600', marginTop: 10 },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#ddd',
  },
  friendInfo: { flex: 1, gap: 3 },
  friendEmail: { fontSize: 14, fontWeight: '600' },
  requestActions: { flexDirection: 'row', gap: 6 },
  refreshButton: { alignSelf: 'flex-start', paddingVertical: 4 },
  refreshText: { color: '#0A84FF', fontSize: 14, fontWeight: '600' },
  signOutButton: {
    backgroundColor: '#111',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  signOutText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  disabled: { opacity: 0.5 },
});
