import React, { useRef, useState, useEffect } from 'react';
import { View, ScrollView, Image, StyleSheet, Pressable, useWindowDimensions } from 'react-native';
import { C } from '@/constants/colors';
import { ms, verticalScale } from '@/utils/scale';
import type { Banner } from '@workspace/api-client-react';
import { router } from 'expo-router';

interface Props {
  banners: Banner[];
}

export function BannerCarousel({ banners }: Props) {
  const { width } = useWindowDimensions();
  const bannerHeight = verticalScale(180);

  const [currentIndex, setCurrentIndex] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const activeBanners = banners.filter(b => b.isActive);

  useEffect(() => {
    if (activeBanners.length <= 1) return;
    timerRef.current = setInterval(() => {
      setCurrentIndex(prev => {
        const next = (prev + 1) % activeBanners.length;
        scrollRef.current?.scrollTo({ x: next * width, animated: true });
        return next;
      });
    }, 4000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [activeBanners.length, width]);

  const handleBannerPress = (banner: Banner) => {
    if (!banner.linkType || !banner.linkValue) return;
    if (banner.linkType === 'product') router.push(`/product/${banner.linkValue}`);
    else if (banner.linkType === 'category') router.push(`/category/${banner.linkValue}`);
  };

  if (activeBanners.length === 0) return null;

  return (
    <View>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onMomentumScrollEnd={e => {
          const idx = Math.round(e.nativeEvent.contentOffset.x / width);
          setCurrentIndex(idx);
        }}
      >
        {activeBanners.map(banner => (
          <Pressable
            key={banner.id}
            onPress={() => handleBannerPress(banner)}
            style={{ width, height: bannerHeight }}
          >
            <Image source={{ uri: banner.imageUrl }} style={styles.image} resizeMode="cover" />
          </Pressable>
        ))}
      </ScrollView>
      {activeBanners.length > 1 && (
        <View style={styles.dots}>
          {activeBanners.map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                i === currentIndex && styles.dotActive,
              ]}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  image: { width: '100%', height: '100%' },
  dots: {
    position: 'absolute',
    bottom: ms(10),
    alignSelf: 'center',
    flexDirection: 'row',
    gap: ms(6),
  },
  dot: {
    width: ms(6),
    height: ms(6),
    borderRadius: ms(3),
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  dotActive: { backgroundColor: C.primary, width: ms(18) },
});
