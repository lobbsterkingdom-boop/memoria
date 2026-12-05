import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Animated, Easing, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useMemoria } from '@/context/MemoriaContext';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';

const brain = require('../assets/images/memoria-brain.png');

/** Compact wordmark: brain + "Memoria". Shown at the top of every surface. */
export function BrandMark({ size = 26, inline = false, showProfile = false }: { size?: number; inline?: boolean; showProfile?: boolean }) {
  const colors = useColors();
  const mark = (
    <View style={[{ marginBottom: inline || showProfile ? 0 : 18 }, showProfile && { flexShrink: 1, minWidth: 0 }]}>
      <View style={styles.mark} accessible accessibilityRole="header" accessibilityLabel="Memoria">
        <Image source={brain} style={{ width: size, height: size }} resizeMode="contain" />
        <Text numberOfLines={1} style={[styles.markText, { color: colors.foreground, fontSize: size * 0.62 }]}>Memoria</Text>
      </View>
      <Clock indent={size + 7} />
    </View>
  );
  if (!showProfile) return mark;
  return (
    <View style={styles.row}>
      {mark}
      <ProfileButton />
    </View>
  );
}

/** Live local date and time, ticking every second; resyncs when the app returns to the foreground. */
export function Clock({ indent = 0 }: { indent?: number }) {
  const colors = useColors();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const run = () => {
      if (timer) clearInterval(timer);
      setNow(new Date());
      timer = setInterval(() => setNow(new Date()), 1000);
    };
    run();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') run();
      else if (timer) { clearInterval(timer); timer = undefined; }
    });
    return () => { if (timer) clearInterval(timer); sub.remove(); };
  }, []);
  const day = now.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const pad = (n: number) => String(n).padStart(2, '0');
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  return (
    <Text numberOfLines={1} testID="brand-clock" accessibilityLabel={`${now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}, ${pad(now.getHours())}:${pad(now.getMinutes())} Uhr`}
      style={[styles.clock, { color: colors.mutedForeground, marginLeft: indent }]}>
      {day} · <Text style={{ fontVariant: ['tabular-nums'] }}>{time}</Text>
    </Text>
  );
}

function ProfileButton() {
  const colors = useColors();
  const { openProfile, ready } = useMemoria();
  return (
    <Pressable testID="profile-open" onPress={openProfile} disabled={!ready} accessibilityState={{ disabled: !ready }} accessibilityRole="button" accessibilityLabel="Profil öffnen"
      hitSlop={4}
      style={({ pressed }) => [styles.profileBtn, { backgroundColor: colors.card, borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
      <View style={[styles.profileDot, { backgroundColor: colors.secondary }]}>
        <Feather name="user" size={13} color={colors.primary} />
      </View>
      <Text style={[styles.profileText, { color: colors.foreground }]}>Profil</Text>
    </Pressable>
  );
}

/** Cold-start intro: logo, name and slogan. Renders once, then fades away. */
export function LaunchIntro({ onDone }: { onDone: () => void }) {
  const colors = useColors();
  const fade = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(10)).current;
  const out = useRef(new Animated.Value(1)).current;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return;
        if (reduce) {
          fade.setValue(1); lift.setValue(0);
          timer = setTimeout(() => doneRef.current(), 1400);
          return;
        }
        Animated.parallel([
          Animated.timing(fade, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }),
          Animated.timing(lift, { toValue: 0, duration: 620, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }),
        ]).start();
        timer = setTimeout(() => {
          Animated.timing(out, { toValue: 0, duration: 360, easing: Easing.in(Easing.quad), useNativeDriver: Platform.OS !== 'web' })
            .start(() => doneRef.current());
        }, 1500);
      });
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [fade, lift, out]);

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.intro, { backgroundColor: colors.background, opacity: out }]}
      accessibilityLabel="Memoria. Your second brain."
      testID="launch-intro"
    >
      <Animated.View style={{ alignItems: 'center', opacity: fade, transform: [{ translateY: lift }] }}>
        <Image source={brain} style={{ width: 112, height: 112 }} resizeMode="contain" />
        <Text style={[styles.introName, { color: colors.foreground }]}>Memoria</Text>
        <Text style={[styles.slogan, { color: colors.mutedForeground }]}>Your second brain</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  mark: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  clock: { fontFamily: fonts.medium, fontSize: 12, letterSpacing: 0.1, marginTop: 1 },
  markText: { fontFamily: fonts.semibold, letterSpacing: -0.3 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14, minHeight: 44 },
  profileBtn: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44, paddingLeft: 6, paddingRight: 14, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth, flexShrink: 0 },
  profileDot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  profileText: { fontFamily: fonts.semibold, fontSize: 14, letterSpacing: -0.1 },
  intro: { alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  introName: { fontFamily: fonts.bold, fontSize: 34, letterSpacing: -1, marginTop: 22 },
  slogan: { fontFamily: fonts.medium, fontSize: 15, letterSpacing: 0.4, marginTop: 6 },
});
