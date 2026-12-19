import { Tabs } from 'expo-router';
import { MIN_TOUCH, colors } from '@/theme/tokens';
import { T } from '@/components/ui';
import { tr } from '@/i18n/tr';

const icon = (glyph: string) =>
  function TabIcon({ color }: { color: unknown }) {
    return (
      <T color={String(color)} importantForAccessibility="no" accessibilityElementsHidden>
        {glyph}
      </T>
    );
  };

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarStyle: { minHeight: MIN_TOUCH + 12, backgroundColor: colors.surface },
        tabBarLabelStyle: { fontSize: 13, fontWeight: '600' },
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: { color: colors.ink },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: tr.tabs.search,
          headerTitle: tr.tabs.searchHeader,
          tabBarIcon: icon('⌕'),
        }}
      />
      <Tabs.Screen
        name="firsatlar"
        options={{
          title: tr.tabs.deals,
          headerTitle: tr.tabs.dealsHeader,
          tabBarIcon: icon('◆'),
        }}
      />
      <Tabs.Screen name="favoriler" options={{ title: tr.tabs.favorites, tabBarIcon: icon('♡') }} />
      <Tabs.Screen name="hesap" options={{ title: tr.tabs.account, tabBarIcon: icon('●') }} />
    </Tabs>
  );
}
