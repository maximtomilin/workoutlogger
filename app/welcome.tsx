import { ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StyledButton } from '@/components/StyledButton';
import { markTutorialOffered } from '@/state/useTutorialStore';
import { sharedStyles } from '@/theme/sharedStyles';
import { useAppStyles, type AppTheme } from '@/theme/useAppTheme';
import PartRow from '@/tutorial/PartRow';
import { TUTORIAL_PARTS, type TutorialPartId } from '@/tutorial/parts';

// The first screen of a new account
export default function WelcomeScreen() {
  const router = useRouter();
  const styles = useAppStyles(makeStyles);

  function start(part: TutorialPartId) {
    markTutorialOffered();
    router.replace({ pathname: '/tutorial/[part]', params: { part } });
  }

  function skip() {
    markTutorialOffered();
    router.dismissTo('/');
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.page}>
        <View style={styles.intro}>
          <Text style={styles.title} accessibilityRole="header">
            Welcome to Workout Logger
          </Text>
          <Text style={styles.text}>
            A short tour shows you how everything works. It takes about 2 minutes.
          </Text>
        </View>

        <View style={styles.parts}>
          {TUTORIAL_PARTS.map((part, index) => (
            <PartRow
              key={part.id}
              part={part}
              note={part.about}
              divider={index > 0}
              onPress={() => start(part.id)}
            />
          ))}
        </View>
      </ScrollView>

      {/* Outside the list, so skipping is always possible without scrolling */}
      <View style={styles.buttons}>
        <StyledButton
          label="Start the tutorial"
          size="large"
          onPress={() => start(TUTORIAL_PARTS[0].id)}
        />
        <StyledButton label="Skip tutorial" size="large" variant="secondary" onPress={skip} />
        <Text style={[styles.note, styles.later]}>You can find it later in Profile.</Text>
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (theme: AppTheme) => {
  const shared = sharedStyles(theme);
  return {
    ...shared,
    page: { padding: 16, paddingTop: 24, gap: 20 },
    intro: { paddingHorizontal: 4, gap: 8 },
    text: { ...shared.body, lineHeight: 24, color: theme.secondaryText },
    parts: { ...shared.card, paddingVertical: 6, paddingHorizontal: 18 },
    buttons: { padding: 16, paddingTop: 8, gap: 10 },
    later: { marginTop: 4, textAlign: 'center' as const },
  };
};
