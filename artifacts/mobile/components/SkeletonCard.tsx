import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Dimensions } from 'react-native';
import { C } from '@/constants/colors';

const { width } = Dimensions.get('window');
const CARD_WIDTH = (width - 48) / 2;

export function SkeletonCard() {
  const opacity = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.7, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.3, duration: 700, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, []);

  return (
    <Animated.View style={[styles.container, { opacity }]}>
      <View style={styles.image} />
      <View style={styles.info}>
        <View style={styles.titleLine} />
        <View style={styles.titleLineShort} />
        <View style={styles.priceLine} />
      </View>
    </Animated.View>
  );
}

export function SkeletonBanner() {
  const opacity = useRef(new Animated.Value(0.3)).current;
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.7, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.3, duration: 700, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, []);
  return <Animated.View style={[styles.banner, { opacity }]} />;
}

const styles = StyleSheet.create({
  container: {
    width: CARD_WIDTH,
    backgroundColor: C.bgCard,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: C.border,
  },
  image: { width: '100%', aspectRatio: 1, backgroundColor: C.bgElevated },
  info: { padding: 10, gap: 6 },
  titleLine: { height: 12, backgroundColor: C.bgElevated, borderRadius: 4, width: '90%' },
  titleLineShort: { height: 12, backgroundColor: C.bgElevated, borderRadius: 4, width: '60%' },
  priceLine: { height: 14, backgroundColor: C.bgElevated, borderRadius: 4, width: '40%', marginTop: 2 },
  banner: { width, height: 180, backgroundColor: C.bgElevated },
});
