import { useMemo, useState, type ComponentProps } from 'react';
import { useWindowDimensions } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import FloatingTabBar from '@/components/FloatingTabBar';
import { createTabSlide, TAB_TRANSITION } from '@/components/useTabSlide';
import { useAppTheme } from '@/theme/useAppTheme';

const TABS = [
  { name: 'index', title: 'Home', icon: 'home' },
  { name: 'exercisesScreen', title: 'Exercises', icon: 'dumbbell' },
  { name: 'historyScreen', title: 'History', icon: 'clock' },
  { name: 'profileScreen', title: 'Profile', icon: 'person' },
] as const;

const ICONS = TABS.map((tab) => tab.icon);

export default function TabsLayout() {
  const theme = useAppTheme();
  const { width } = useWindowDimensions();
  const [slide] = useState(() => createTabSlide(TABS.length));

  // Pages slide in from the side of the tab you tapped
  const screenOptions = useMemo<ComponentProps<typeof Tabs>['screenOptions']>(
    () =>
      ({ route }) => {
        const offset = slide.offsets[TABS.findIndex((tab) => tab.name === route.name)];
        const translateX = offset.interpolate({ inputRange: [-1, 1], outputRange: [-width, width] });
        return {
          headerShown: false,
          lazy: false, // so a page is already there when it slides in for the first time
          sceneStyle: { backgroundColor: theme.background },
          transitionSpec: TAB_TRANSITION,
          sceneStyleInterpolator: () => ({ sceneStyle: { transform: [{ translateX }] } }),
        };
      },
    [slide, theme.background, width]
  );

  return (
    <Tabs
      screenOptions={screenOptions}
      tabBar={(props) => <FloatingTabBar {...props} icons={ICONS} slide={slide} />}
    >
      {TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title }} />
      ))}
    </Tabs>
  );
}
