import React from 'react';
import { Keyboard } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useReducedMotion } from 'react-native-reanimated';
import { Press } from './kit';
import { useColors } from '@/hooks/useColors';

export function ScrollToTopButton({ onPress, bottom = 12 }: {
  onPress: (animated: boolean) => void;
  bottom?: number;
}) {
  const colors = useColors();
  const reduce = useReducedMotion();
  return (
    <Press testID="scroll-to-top" label="Zum Seitenanfang"
      onPress={() => { Keyboard.dismiss(); onPress(!reduce); }}
      style={{
        position: 'absolute', right: 16, bottom,
        width: 44, height: 44, borderRadius: 22,
        alignItems: 'center', justifyContent: 'center',
        backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1,
        shadowColor: colors.foreground, shadowOpacity: 0.1,
        shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3,
      }}>
      <Feather name="arrow-up" size={20} color={colors.primary} />
    </Press>
  );
}
