import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, Text, View, type ScrollViewInstance } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import ColorHeader from '@/components/ColorHeader';
import LineIcon from '@/components/LineIcon';
import { StyledButton } from '@/components/StyledButton';
import { markPartFinished, markTutorialOffered } from '@/state/useTutorialStore';
import { sharedStyles } from '@/theme/sharedStyles';
import { useAppStyles, type AppTheme } from '@/theme/useAppTheme';
import { getWorkoutColor } from '@/theme/workoutColors';
import { EXAMPLES } from '@/tutorial/examples';
import { TUTORIAL_PARTS } from '@/tutorial/parts';

const STEPS = TUTORIAL_PARTS.flatMap((part, partIndex) =>
  part.steps.map((step, stepIndex) => ({ ...step, part, partIndex, stepIndex }))
);

type Params = {
  part: string; // where to start
  from?: 'profile';
  only?: 'true'; // stop after this part
};

export default function TutorialScreen() {
  const params = useLocalSearchParams<Params>();
  const router = useRouter();
  const styles = useAppStyles(makeStyles);
  const scroll = useRef<ScrollViewInstance>(null);
  const fromProfile = params.from === 'profile';
  const single = params.only === 'true';
  const firstIndex = Math.max(0, STEPS.findIndex((step) => step.part.id === params.part));
  const [index, setIndex] = useState(firstIndex);
  const [done, setDone] = useState(false);

  const { part, partIndex, stepIndex, title, text, example } = STEPS[index];
  const isLastStep = stepIndex === part.steps.length - 1;
  const nextPart = single ? undefined : TUTORIAL_PARTS[partIndex + 1];
  const Example = EXAMPLES[example];

  useEffect(markTutorialOffered, []); // also when this screen was opened from a link

  const leave = useCallback(() => {
    if (!fromProfile) router.dismissTo('/');
    else if (router.canGoBack()) router.back();
    else router.replace('/profileScreen');
  }, [fromProfile, router]);

  function goTo(step: number) {
    setIndex(step);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  function next() {
    if (isLastStep) markPartFinished(part.id);
    if (!isLastStep || nextPart) goTo(index + 1);
    else if (fromProfile) leave();
    else setDone(true);
  }

  const back = useCallback(() => {
    if (done) setDone(false);
    else if (index > (single ? firstIndex : 0)) goTo(index - 1);
    else if (fromProfile) leave();
    else router.replace('/welcome');
  }, [done, firstIndex, fromProfile, index, leave, router, single]);

  // The back button of an Android phone does the same as the one on the screen
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        back();
        return true;
      });
      return () => subscription.remove();
    }, [back])
  );

  if (done) {
    return (
      <FinishScreen
        onCreate={() => {
          router.dismissTo('/');
          router.push('/workout');
        }}
        onHome={leave}
      />
    );
  }

  return (
    <View style={styles.background}>
      <ColorHeader
        title={part.name}
        longTitle
        color={getWorkoutColor(part.color, part.id).fill}
        onBack={back}
        right={
          <StyledButton
            label={fromProfile ? 'Close' : 'Skip'}
            color="transparent"
            style={styles.leave}
            onPress={leave}
          />
        }
        segments={part.steps.map((step, i) => ({
          key: step.example,
          size: 1,
          filled: i <= stepIndex ? 1 : 0,
        }))}
        progressLabel={`Step ${stepIndex + 1} of ${part.steps.length}`}
      />
      <SafeAreaView style={styles.screen} edges={['bottom']}>
        <ScrollView ref={scroll} contentContainerStyle={styles.step}>
          <View style={styles.explanation} accessibilityLiveRegion="polite">
            <Text style={styles.stepTitle} accessibilityRole="header">
              {title}
            </Text>
            <Text style={styles.text}>{text}</Text>
          </View>
          <Example key={example} />
        </ScrollView>
        <View style={styles.footer}>
          <StyledButton
            label={!isLastStep ? 'Next' : nextPart ? `Next part: ${nextPart.name}` : 'Finish'}
            size="large"
            onPress={next}
          />
        </View>
      </SafeAreaView>
    </View>
  );
}

function FinishScreen({ onCreate, onHome }: { onCreate: () => void; onHome: () => void }) {
  const styles = useAppStyles(makeStyles);
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.finish}>
        <View style={styles.finishMessage}>
          <View style={styles.checks} aria-hidden importantForAccessibility="no-hide-descendants">
            {TUTORIAL_PARTS.map((part) => (
              <View
                key={part.id}
                style={[styles.check, { backgroundColor: getWorkoutColor(part.color, part.id).fill }]}
              >
                <LineIcon name="check" color="#FFFFFF" size={26} strokeWidth={2} />
              </View>
            ))}
          </View>
          <View style={styles.explanation} accessibilityLiveRegion="polite">
            <Text style={styles.title} accessibilityRole="header">
              You’re ready to train
            </Text>
            <Text style={styles.text}>
              Make your first workout now, or look around. The tutorial stays in Profile if you want
              to see a part again.
            </Text>
          </View>
        </View>
        <View style={styles.buttons}>
          <StyledButton label="Create my first workout" size="large" onPress={onCreate} />
          <StyledButton label="Go to Home" size="large" variant="secondary" onPress={onHome} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (theme: AppTheme) => {
  const shared = sharedStyles(theme);
  return {
    ...shared,
    background: { flex: 1, backgroundColor: theme.background },
    leave: { paddingHorizontal: 12 },
    step: { padding: 16, paddingTop: 24, gap: 16 },
    explanation: { paddingHorizontal: 4, gap: 8 },
    stepTitle: { ...shared.title, fontSize: 24, lineHeight: 32, letterSpacing: -0.4 },
    text: { ...shared.body, lineHeight: 24, color: theme.secondaryText },
    footer: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },
    finish: { flexGrow: 1, padding: 16, gap: 20 },
    finishMessage: { marginVertical: 'auto' as const, gap: 24 },
    checks: {
      flexDirection: 'row' as const,
      flexWrap: 'wrap' as const,
      gap: 10,
      paddingHorizontal: 4,
    },
    check: {
      width: 52,
      height: 52,
      borderRadius: 26,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
    buttons: { gap: 10 },
  };
};
