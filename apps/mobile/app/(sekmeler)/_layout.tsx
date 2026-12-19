import { Tabs } from 'expo-router';
import { MIN_TOUCH, colors } from '@/theme/tokens';
import { T } from '@/components/ui';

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
      <Tabs.Screen name="index" options={{ title: 'Ara', headerTitle: 'Fırsatmeydanı', tabBarIcon: icon('⌕') }} />
      <Tabs.Screen name="firsatlar" options={{ title: 'Fırsatlar', headerTitle: 'Doğrulanmış fırsatlar', tabBarIcon: icon('◆') }} />
      <Tabs.Screen name="favoriler" options={{ title: 'Favoriler', tabBarIcon: icon('♡') }} />
      <Tabs.Screen name="hesap" options={{ title: 'Hesap', tabBarIcon: icon('●') }} />
    </Tabs>
  );
}
