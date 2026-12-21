import Feather from '@expo/vector-icons/Feather';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { MIN_TOUCH, colors, fonts } from '@/theme/tokens';
import { tr } from '@/i18n/tr';
import { HeaderBrand } from '@/components/brand';

type FeatherName = ComponentProps<typeof Feather>['name'];

/** Sekme simgeleri (FG-06): Feather (MIT), 24 pt; etiket her zaman görünür, simge dekoratif. */
const icon = (name: FeatherName) =>
  function TabIcon({ color }: { color: unknown }) {
    return (
      <Feather
        name={name}
        size={24}
        color={String(color)}
        importantForAccessibility="no"
        accessibilityElementsHidden
        aria-hidden
      />
    );
  };

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarStyle: { minHeight: MIN_TOUCH + 12, backgroundColor: colors.surface },
        tabBarLabelStyle: { fontSize: 13, fontFamily: fonts.body600 },
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: { color: colors.ink, fontFamily: fonts.heading600 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: tr.tabs.search,
          headerTitle: () => <HeaderBrand />,
          tabBarIcon: icon('search'),
        }}
      />
      <Tabs.Screen
        name="firsatlar"
        options={{
          title: tr.tabs.deals,
          headerTitle: tr.tabs.dealsHeader,
          tabBarIcon: icon('tag'),
        }}
      />
      <Tabs.Screen
        name="favoriler"
        options={{ title: tr.tabs.favorites, tabBarIcon: icon('heart') }}
      />
      <Tabs.Screen name="hesap" options={{ title: tr.tabs.account, tabBarIcon: icon('user') }} />
    </Tabs>
  );
}
