import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTabBarSpace } from '@/components/FloatingTabBar';
import LineIcon from '@/components/LineIcon';
import { StyledButton } from '@/components/StyledButton';
import ThemedSwitch from '@/components/ThemedSwitch';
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
import { sharedStyles } from '@/theme/sharedStyles';
import { font, useAppStyles, useAppTheme, type AppTheme } from '@/theme/useAppTheme';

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
  const styles = useAppStyles(makeStyles);
  const tabBarSpace = useTabBarSpace();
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

  const shownName = displayName ?? user?.email ?? '';

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: tabBarSpace }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.title, styles.titleBlock]}>Profile</Text>

        <View style={styles.person}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{(shownName || '?').charAt(0).toUpperCase()}</Text>
          </View>
          <View style={styles.fill}>
            <Text style={styles.personName} numberOfLines={1}>
              {shownName}
            </Text>
            {streakSettings && (
              <Text style={styles.note}>{streakSettings.streak_count} day streak</Text>
            )}
          </View>
        </View>

        <CollapsibleSection title="Account">
          {user?.email && <Text style={styles.note}>Signed in as {user.email}</Text>}
          <Text style={styles.label}>Screen name</Text>
          <View style={styles.row}>
            <TextInput
              value={displayNameInput}
              onChangeText={(value) => {
                setDisplayNameInput(value);
                setDisplayNameError(null);
                setDisplayNameMessage(null);
              }}
              placeholder="Choose a screen name"
              placeholderTextColor={theme.secondaryText}
              autoCapitalize="words"
              autoCorrect={false}
              maxLength={32}
              style={styles.inlineInput}
              accessibilityLabel="Screen name"
            />
            <StyledButton
              label="Save"
              onPress={saveDisplayName}
              isLoading={savingDisplayName}
              disabled={loadingDisplayName}
            />
          </View>
          {displayNameError && <Text style={styles.error}>{displayNameError}</Text>}
          {displayNameMessage && <Text style={styles.success}>{displayNameMessage}</Text>}
        </CollapsibleSection>

        <CollapsibleSection title="Weekly workout goal">
          <Text style={styles.note}>
            Your streak increases for each day you complete a workout. If you miss a weekly goal,
            it resets when the next week begins.
          </Text>
          {streakSettings && (
            <Text style={styles.label}>
              {streakSettings.workouts_this_week} of {streakSettings.weekly_goal} this week
            </Text>
          )}

          <View style={styles.options}>
            <Pressable
              style={[styles.option, goalMode === 'scheduled_days' && styles.optionSelected]}
              onPress={() => changeGoalMode('scheduled_days')}
              disabled={loadingStreak || savingStreak}
              accessibilityRole="radio"
              accessibilityState={{ selected: goalMode === 'scheduled_days' }}
            >
              <Text
                style={[
                  styles.optionText,
                  goalMode === 'scheduled_days' && styles.optionTextSelected,
                ]}
              >
                Choose days
              </Text>
            </Pressable>
            <Pressable
              style={[styles.option, goalMode === 'weekly_target' && styles.optionSelected]}
              onPress={() => changeGoalMode('weekly_target')}
              disabled={loadingStreak || savingStreak}
              accessibilityRole="radio"
              accessibilityState={{ selected: goalMode === 'weekly_target' }}
            >
              <Text
                style={[
                  styles.optionText,
                  goalMode === 'weekly_target' && styles.optionTextSelected,
                ]}
              >
                Weekly target
              </Text>
            </Pressable>
          </View>

          {goalMode === 'scheduled_days' ? (
            <>
              <Text style={styles.note}>
                Pick your usual days. Workouts on other days still count toward the goal.
              </Text>
              <View style={styles.options}>
                {WEEK_DAYS.map((day) => {
                  const selected = selectedDays.includes(day.value);
                  return (
                    <Pressable
                      key={day.value}
                      style={[styles.option, selected && styles.optionSelected]}
                      onPress={() => toggleDay(day.value)}
                      disabled={loadingStreak || savingStreak}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={day.label}
                    >
                      <Text style={[styles.optionText, selected && styles.optionTextSelected]}>
                        {day.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.note}>
                Weekly goal: {selectedDays.length} {selectedDays.length === 1 ? 'workout' : 'workouts'}
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.note}>How many times per week?</Text>
              <View style={styles.options}>
                {[1, 2, 3, 4, 5, 6, 7].map((count) => (
                  <Pressable
                    key={count}
                    style={[styles.option, weeklyGoal === count && styles.optionSelected]}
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
                        styles.optionText,
                        weeklyGoal === count && styles.optionTextSelected,
                      ]}
                    >
                      {count}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}

          <StyledButton
            label="Save weekly goal"
            onPress={saveGoal}
            isLoading={savingStreak}
            disabled={loadingStreak}
          />
          {streakError && <Text style={styles.error}>{streakError}</Text>}
          {streakMessage && <Text style={styles.success}>{streakMessage}</Text>}
        </CollapsibleSection>

        <CollapsibleSection
          title="Friends"
          onExpand={() => setFriendView('list')}
        >
          <View style={styles.options}>
            <Pressable
              style={[styles.option, friendView === 'find' && styles.optionSelected]}
              onPress={() => setFriendView('find')}
              accessibilityRole="radio"
              accessibilityState={{ selected: friendView === 'find' }}
            >
              <Text style={[styles.optionText, friendView === 'find' && styles.optionTextSelected]}>
                Find by code
              </Text>
            </Pressable>
            <Pressable
              style={[styles.option, friendView === 'list' && styles.optionSelected]}
              onPress={() => setFriendView('list')}
              accessibilityRole="radio"
              accessibilityState={{ selected: friendView === 'list' }}
            >
              <Text style={[styles.optionText, friendView === 'list' && styles.optionTextSelected]}>
                Friend list
              </Text>
            </Pressable>
          </View>

          {friendView === 'find' ? (
            <>
              <Text style={styles.label}>Your friend code</Text>
              {loadingFriends && !friendOverview ? (
                <ActivityIndicator color={theme.text} />
              ) : (
                <Text style={styles.friendCode}>
                  {friendOverview?.friendCode ?? 'Unavailable'}
                </Text>
              )}
              <Text style={styles.note}>Share this code so others can add you.</Text>

              <View style={styles.row}>
                <TextInput
                  value={friendCodeInput}
                  onChangeText={setFriendCodeInput}
                  placeholder="Enter a friend code"
                  placeholderTextColor={theme.secondaryText}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  style={styles.inlineInput}
                  accessibilityLabel="Friend code"
                />
                <StyledButton
                  label="Add"
                  onPress={submitFriendRequest}
                  isLoading={friendAction === 'send'}
                  disabled={!friendCodeInput.trim() || friendAction !== null}
                />
              </View>
            </>
          ) : (
            <>
              <Text style={styles.label}>Friend requests</Text>
              {!loadingFriends && friendOverview?.requests.length === 0 && (
                <Text style={styles.note}>No pending friend requests.</Text>
              )}
              {friendOverview?.requests.map((request) => (
                <View key={request.request_id} style={styles.friendRow}>
                  <View style={styles.fill}>
                    <Text style={styles.itemTitle}>{request.display_name}</Text>
                    <Text style={styles.note}>
                      {request.direction === 'incoming'
                        ? `Code: ${request.friend_code}`
                        : 'Request sent'}
                    </Text>
                  </View>
                  {request.direction === 'incoming' ? (
                    <View style={styles.actions}>
                      <StyledButton
                        label="Accept"
                        style={styles.smallButton}
                        onPress={() => handleFriendRequest(request.request_id, true)}
                        disabled={friendAction !== null}
                      />
                      <StyledButton
                        label="Decline"
                        variant="secondary"
                        style={styles.smallButton}
                        onPress={() => handleFriendRequest(request.request_id, false)}
                        disabled={friendAction !== null}
                      />
                    </View>
                  ) : null}
                </View>
              ))}

              <Text style={styles.label}>Your friends</Text>
              {!loadingFriends && friendOverview?.friends.length === 0 && (
                <Text style={styles.note}>Your accepted friends will appear here.</Text>
              )}
              {friendOverview?.friends.map((friend) => (
                <View key={friend.user_id} style={styles.friendRow}>
                  <View style={styles.fill}>
                    <Text style={styles.itemTitle}>{friend.display_name}</Text>
                    <Text style={styles.note}>Code: {friend.friend_code}</Text>
                  </View>
                  <View style={styles.friendStreak}>
                    <Text style={styles.itemTitle}>
                      {friend.streak_count}
                    </Text>
                    <Text style={styles.note}>day streak</Text>
                  </View>
                </View>
              ))}
              <StyledButton
                label="Refresh friends"
                variant="secondary"
                onPress={() => void loadFriendOverview()}
                isLoading={loadingFriends}
                disabled={friendAction !== null}
              />
            </>
          )}
          {friendError && <Text style={styles.error}>{friendError}</Text>}
          {friendMessage && <Text style={styles.success}>{friendMessage}</Text>}
        </CollapsibleSection>

        <View style={[styles.card, styles.settingRow]}>
          <Text style={styles.itemTitle}>Dark mode</Text>
          <ThemedSwitch value={darkMode} onValueChange={setDarkMode} label="Dark mode" />
        </View>

        {error && <Text style={styles.error}>{error}</Text>}

        <StyledButton label="Sign out" variant="secondary" onPress={signOut} isLoading={signingOut} />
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
  const theme = useAppTheme();
  const styles = useAppStyles(makeStyles);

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
        <Text style={styles.itemTitle}>{title}</Text>
        <View style={expanded && styles.flipped}>
          <LineIcon name="down" color={theme.secondaryText} />
        </View>
      </Pressable>
      {expanded && <View style={styles.sectionContent}>{children}</View>}
    </View>
  );
}

const makeStyles = (theme: AppTheme) => {
  const shared = sharedStyles(theme);
  return {
    ...shared,
    card: { ...shared.card, paddingVertical: 0 },
    person: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 16,
      paddingHorizontal: 4,
      paddingBottom: 4,
    },
    avatar: {
      width: 64,
      height: 64,
      borderRadius: 32,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      backgroundColor: theme.primary,
    },
    avatarText: { fontFamily: font.semibold, fontSize: 26, lineHeight: 38, color: theme.primaryText },
    personName: { fontFamily: font.semibold, fontSize: 20, lineHeight: 28, color: theme.text },
    sectionHeader: {
      minHeight: 60,
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
    },
    flipped: { transform: [{ rotate: '180deg' }] },
    sectionContent: { gap: 14, paddingBottom: 20 },
    settingRow: {
      minHeight: 60,
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      justifyContent: 'space-between' as const,
    },
    inlineInput: { ...shared.input, flex: 1, minWidth: 0 },
    options: { flexDirection: 'row' as const, gap: 6 },
    option: {
      flex: 1,
      minWidth: 0,
      height: 44,
      borderRadius: 22,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      backgroundColor: theme.field,
    },
    optionSelected: { backgroundColor: theme.primary },
    optionText: { fontFamily: font.semibold, fontSize: 13, lineHeight: 20, color: theme.text },
    optionTextSelected: { color: theme.primaryText },
    friendCode: {
      fontFamily: font.semibold,
      fontSize: 24,
      lineHeight: 34,
      letterSpacing: 2,
      color: theme.text,
    },
    friendRow: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 10,
      paddingVertical: 10,
      ...shared.divider,
    },
    friendStreak: { alignItems: 'flex-end' as const },
    actions: { flexDirection: 'row' as const, gap: 6 },
    smallButton: { paddingHorizontal: 14 },
  };
};
