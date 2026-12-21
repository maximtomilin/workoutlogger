import { useCallback, useEffect, useState, type ReactNode } from 'react';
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
import { getMyDisplayName, saveMyDisplayName } from '@/services/profileService';
import {
  getMyStreak,
  saveStreakSettings,
  type StreakGoalMode,
  type StreakSummary,
} from '@/services/streakService';
import { useAuthStore } from '@/state/useAuthStore';
import { useSettingsStore } from '@/state/useSettingsStore';
import { useAppStyles, useAppTheme } from '@/theme/useAppTheme';

const WEEK_DAYS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 7, label: 'Sun' },
];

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
  const [friendView, setFriendView] = useState<'find' | 'list'>('list');
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [loadingDisplayName, setLoadingDisplayName] = useState(true);
  const [savingDisplayName, setSavingDisplayName] = useState(false);
  const [displayNameError, setDisplayNameError] = useState<string | null>(null);
  const [displayNameMessage, setDisplayNameMessage] = useState<string | null>(null);
  const [streakSettings, setStreakSettings] = useState<StreakSummary | null>(null);
  const [goalMode, setGoalMode] = useState<StreakGoalMode>('weekly_target');
  const [selectedDays, setSelectedDays] = useState<number[]>([]);
  const [weeklyGoal, setWeeklyGoal] = useState(3);
  const [loadingStreak, setLoadingStreak] = useState(true);
  const [savingStreak, setSavingStreak] = useState(false);
  const [streakError, setStreakError] = useState<string | null>(null);
  const [streakMessage, setStreakMessage] = useState<string | null>(null);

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

  const loadStreak = useCallback(async () => {
    setLoadingStreak(true);
    setStreakError(null);
    try {
      const current = await getMyStreak();
      setStreakSettings(current);
      setGoalMode(current.goal_mode);
      setSelectedDays(current.days_of_week);
      setWeeklyGoal(current.weekly_goal);
    } catch (e) {
      setStreakError(e instanceof Error ? e.message : 'Could not load your streak settings.');
    } finally {
      setLoadingStreak(false);
    }
  }, []);

  const loadDisplayName = useCallback(async () => {
    setLoadingDisplayName(true);
    setDisplayNameError(null);
    try {
      const current = await getMyDisplayName();
      setDisplayName(current);
      setDisplayNameInput(current ?? '');
    } catch (e) {
      setDisplayNameError(e instanceof Error ? e.message : 'Could not load your screen name.');
    } finally {
      setLoadingDisplayName(false);
    }
  }, []);

  useEffect(() => {
    void loadFriendOverview();
    void loadStreak();
    void loadDisplayName();
  }, [loadDisplayName, loadFriendOverview, loadStreak, user?.id]);

  async function saveDisplayName() {
    setSavingDisplayName(true);
    setDisplayNameError(null);
    setDisplayNameMessage(null);
    try {
      const normalizedName = displayNameInput.trim();
      await saveMyDisplayName(normalizedName);
      setDisplayName(normalizedName);
      setDisplayNameInput(normalizedName);
      setDisplayNameMessage('Screen name saved.');
    } catch (e) {
      setDisplayNameError(e instanceof Error ? e.message : 'Could not save your screen name.');
    } finally {
      setSavingDisplayName(false);
    }
  }

  function toggleDay(day: number) {
    setSelectedDays((current) =>
      current.includes(day)
        ? current.filter((value) => value !== day)
        : [...current, day].sort((a, b) => a - b)
    );
    setStreakError(null);
    setStreakMessage(null);
  }

  function changeGoalMode(mode: StreakGoalMode) {
    setGoalMode(mode);
    setStreakError(null);
    setStreakMessage(null);
  }

  async function saveGoal() {
    if (goalMode === 'scheduled_days' && selectedDays.length === 0) {
      setStreakError('Select at least one day for your weekly goal.');
      return;
    }

    setSavingStreak(true);
    setStreakError(null);
    setStreakMessage(null);
    try {
      await saveStreakSettings({
        goalMode,
        daysOfWeek: goalMode === 'scheduled_days' ? selectedDays : [],
        weeklyGoal: goalMode === 'scheduled_days' ? selectedDays.length : weeklyGoal,
      });
      setStreakMessage('Weekly goal saved.');
      await loadStreak();
    } catch (e) {
      setStreakError(e instanceof Error ? e.message : 'Could not save your weekly goal.');
    } finally {
      setSavingStreak(false);
    }
  }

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
        <CollapsibleSection title="Account">
          <Text style={styles.label}>Screen name</Text>
          {loadingDisplayName ? (
            <ActivityIndicator color={theme.accent} />
          ) : (
            <Text style={styles.email}>
              {displayName ?? user?.email ?? 'Unknown account'}
            </Text>
          )}
          {user?.email && <Text style={styles.description}>{user.email}</Text>}
          <View style={styles.addFriendRow}>
            <TextInput
              value={displayNameInput}
              onChangeText={(value) => {
                setDisplayNameInput(value);
                setDisplayNameError(null);
                setDisplayNameMessage(null);
              }}
              placeholder="Choose a screen name"
              placeholderTextColor="#888"
              autoCapitalize="words"
              autoCorrect={false}
              maxLength={32}
              style={styles.friendCodeInput}
              accessibilityLabel="Screen name"
            />
            <Pressable
              style={[styles.smallButton, savingDisplayName && styles.disabled]}
              onPress={saveDisplayName}
              disabled={savingDisplayName}
              accessibilityRole="button"
            >
              <Text style={styles.smallButtonText}>
                {savingDisplayName ? 'Saving…' : 'Save'}
              </Text>
            </Pressable>
          </View>
          {displayNameError && <Text style={styles.error}>{displayNameError}</Text>}
          {displayNameMessage && <Text style={styles.success}>{displayNameMessage}</Text>}
        </CollapsibleSection>

        <CollapsibleSection title="Weekly workout goal">
          <Text style={styles.description}>
            Your streak increases for each day you complete a workout. If you miss a weekly goal,
            it resets when the next week begins.
          </Text>
          {streakSettings && (
            <Text style={styles.streakSummary}>
              Current streak: {streakSettings.streak_count} days · This week:{' '}
              {streakSettings.workouts_this_week}/{streakSettings.weekly_goal}
            </Text>
          )}

          <View style={styles.goalModeRow}>
            <Pressable
              style={[styles.goalModeButton, goalMode === 'scheduled_days' && styles.goalModeSelected]}
              onPress={() => changeGoalMode('scheduled_days')}
              disabled={loadingStreak || savingStreak}
              accessibilityRole="radio"
              accessibilityState={{ selected: goalMode === 'scheduled_days' }}
            >
              <Text
                style={[
                  styles.goalModeText,
                  goalMode === 'scheduled_days' && styles.goalModeTextSelected,
                ]}
              >
                Choose days
              </Text>
            </Pressable>
            <Pressable
              style={[styles.goalModeButton, goalMode === 'weekly_target' && styles.goalModeSelected]}
              onPress={() => changeGoalMode('weekly_target')}
              disabled={loadingStreak || savingStreak}
              accessibilityRole="radio"
              accessibilityState={{ selected: goalMode === 'weekly_target' }}
            >
              <Text
                style={[
                  styles.goalModeText,
                  goalMode === 'weekly_target' && styles.goalModeTextSelected,
                ]}
              >
                Weekly target
              </Text>
            </Pressable>
          </View>

          {goalMode === 'scheduled_days' ? (
            <>
              <Text style={styles.description}>
                Pick your usual days. Workouts on other days still count toward the goal.
              </Text>
              <View style={styles.weekDaysRow}>
                {WEEK_DAYS.map((day) => {
                  const selected = selectedDays.includes(day.value);
                  return (
                    <Pressable
                      key={day.value}
                      style={[styles.dayButton, selected && styles.dayButtonSelected]}
                      onPress={() => toggleDay(day.value)}
                      disabled={loadingStreak || savingStreak}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={day.label}
                    >
                      <Text style={[styles.dayButtonText, selected && styles.dayButtonTextSelected]}>
                        {day.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.description}>
                Weekly goal: {selectedDays.length} {selectedDays.length === 1 ? 'workout' : 'workouts'}
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.description}>How many times per week?</Text>
              <View style={styles.weeklyGoalRow}>
                {[1, 2, 3, 4, 5, 6, 7].map((count) => (
                  <Pressable
                    key={count}
                    style={[styles.goalCountButton, weeklyGoal === count && styles.dayButtonSelected]}
                    onPress={() => {
                      setWeeklyGoal(count);
                      setStreakError(null);
                      setStreakMessage(null);
                    }}
                    disabled={loadingStreak || savingStreak}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: weeklyGoal === count }}
                    accessibilityLabel={`${count} ${count === 1 ? 'workout' : 'workouts'} per week`}
                  >
                    <Text
                      style={[
                        styles.dayButtonText,
                        weeklyGoal === count && styles.dayButtonTextSelected,
                      ]}
                    >
                      {count}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}

          <Pressable
            style={[styles.saveGoalButton, (loadingStreak || savingStreak) && styles.disabled]}
            onPress={saveGoal}
            disabled={loadingStreak || savingStreak}
            accessibilityRole="button"
          >
            {savingStreak ? (
              <ActivityIndicator color={theme.primaryText} />
            ) : (
              <Text style={styles.saveGoalText}>Save weekly goal</Text>
            )}
          </Pressable>
          {streakError && <Text style={styles.error}>{streakError}</Text>}
          {streakMessage && <Text style={styles.success}>{streakMessage}</Text>}
        </CollapsibleSection>

        <CollapsibleSection
          title="Friends"
          onExpand={() => setFriendView('list')}
        >
          <View style={styles.goalModeRow}>
            <Pressable
              style={[styles.goalModeButton, friendView === 'find' && styles.goalModeSelected]}
              onPress={() => setFriendView('find')}
              accessibilityRole="radio"
              accessibilityState={{ selected: friendView === 'find' }}
            >
              <Text style={[styles.goalModeText, friendView === 'find' && styles.goalModeTextSelected]}>
                Find by code
              </Text>
            </Pressable>
            <Pressable
              style={[styles.goalModeButton, friendView === 'list' && styles.goalModeSelected]}
              onPress={() => setFriendView('list')}
              accessibilityRole="radio"
              accessibilityState={{ selected: friendView === 'list' }}
            >
              <Text style={[styles.goalModeText, friendView === 'list' && styles.goalModeTextSelected]}>
                Friend list
              </Text>
            </Pressable>
          </View>

          {friendView === 'find' ? (
            <>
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
            </>
          ) : (
            <>
              <Text style={styles.subheading}>Friend requests</Text>
              {!loadingFriends && friendOverview?.requests.length === 0 && (
                <Text style={styles.description}>No pending friend requests.</Text>
              )}
              {friendOverview?.requests.map((request) => (
                <View key={request.request_id} style={styles.friendRow}>
                  <View style={styles.friendInfo}>
                    <Text style={styles.friendEmail}>{request.display_name}</Text>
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
                    <Text style={styles.friendEmail}>{friend.display_name}</Text>
                    <Text style={styles.description}>Code: {friend.friend_code}</Text>
                  </View>
                  <View style={styles.friendStreak}>
                    <Text style={styles.friendStreakText}>
                      {friend.streak_count}
                      {friend.streak_count >= 5 ? ' 🔥' : ''}
                    </Text>
                    <Text style={styles.friendStreakLabel}>day streak</Text>
                  </View>
                </View>
              ))}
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
            </>
          )}
          {friendError && <Text style={styles.error}>{friendError}</Text>}
          {friendMessage && <Text style={styles.success}>{friendMessage}</Text>}
        </CollapsibleSection>

        <CollapsibleSection title="Appearance">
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
        </CollapsibleSection>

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

function CollapsibleSection({
  title,
  children,
  onExpand,
}: {
  title: string;
  children: ReactNode;
  onExpand?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const styles = useAppStyles(baseStyles);

  function toggleExpanded() {
    const nextExpanded = !expanded;
    setExpanded(nextExpanded);
    if (nextExpanded) onExpand?.();
  }

  return (
    <View style={styles.card}>
      <Pressable
        style={styles.sectionHeader}
        onPress={toggleExpanded}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
      >
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.sectionChevron}>{expanded ? '▼' : '▶'}</Text>
      </Pressable>
      {expanded && <View style={styles.sectionContent}>{children}</View>}
    </View>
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
  card: { padding: 16, borderRadius: 12, backgroundColor: '#f3f3f3' },
  sectionHeader: {
    minHeight: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionChevron: { fontSize: 14, color: '#666' },
  sectionContent: { gap: 6, marginTop: 10 },
  label: { color: '#666', fontSize: 13 },
  email: { fontSize: 16, fontWeight: '600' },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  settingInfo: { flex: 1, gap: 4 },
  settingTitle: { fontSize: 16, fontWeight: '600' },
  description: { color: '#666', fontSize: 13, lineHeight: 18 },
  error: { color: '#c00' },
  success: { color: '#16803c', fontSize: 14 },
  sectionTitle: { fontSize: 19, fontWeight: '700' },
  streakSummary: { fontSize: 14, fontWeight: '600' },
  goalModeRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  goalModeButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#bbb',
    backgroundColor: '#fff',
  },
  goalModeSelected: { backgroundColor: '#111', borderColor: '#111' },
  goalModeText: { color: '#333', fontSize: 13, fontWeight: '600' },
  goalModeTextSelected: { color: '#fff' },
  weekDaysRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  dayButton: {
    flex: 1,
    minWidth: 0,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#bbb',
    backgroundColor: '#fff',
  },
  dayButtonSelected: { backgroundColor: '#111', borderColor: '#111' },
  dayButtonText: { color: '#333', fontSize: 12, fontWeight: '600' },
  dayButtonTextSelected: { color: '#fff' },
  weeklyGoalRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  goalCountButton: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#bbb',
    backgroundColor: '#fff',
  },
  saveGoalButton: {
    backgroundColor: '#111',
    minHeight: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  saveGoalText: { color: '#fff', fontSize: 14, fontWeight: '600' },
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
  friendStreak: { alignItems: 'center', minWidth: 74 },
  friendStreakText: { fontSize: 16, fontWeight: '700' },
  friendStreakLabel: { color: '#666', fontSize: 11 },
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
