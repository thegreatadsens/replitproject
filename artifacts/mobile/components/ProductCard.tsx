import React from 'react';
import { View, Text, StyleSheet, Pressable, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { C, formatPrice } from '@/constants/colors';
import { ms, sp } from '@/utils/scale';
import type { ProductCard as ProductCardType } from '@workspace/api-client-react';

interface Props {
  product: ProductCardType;
  currency?: string;
  isWishlisted?: boolean;
  onPress: () => void;
  onWishlistToggle?: () => void;
}

export function ProductCard({ product, currency = 'PKR', isWishlisted = false, onPress, onWishlistToggle }: Props) {
  const { width } = useWindowDimensions();
  const numCols = width >= 768 ? 3 : 2;
  const CARD_WIDTH = (width - ms(16) * (numCols + 1)) / numCols;

  const displayPrice = product.salePrice ?? product.price;
  const hasDiscount = !!product.salePrice && product.salePrice < product.price;

  const handleWishlist = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onWishlistToggle?.();
  };

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.container, { width: CARD_WIDTH }, pressed && styles.pressed]}>
      <View style={styles.imageWrap}>
        {product.imageUrl ? (
          <Image source={{ uri: product.imageUrl }} style={styles.image} contentFit="cover" transition={200} />
        ) : (
          <View style={styles.imagePlaceholder}>
            <Feather name="image" size={28} color={C.textMuted} />
          </View>
        )}
        {hasDiscount && (
          <View style={styles.discountBadge}>
            <Text style={styles.discountText}>{product.discountPercent}% OFF</Text>
          </View>
        )}
        {!product.inStock && (
          <View style={styles.outOfStockOverlay}>
            <Text style={styles.outOfStockText}>Out of Stock</Text>
          </View>
        )}
        {onWishlistToggle && (
          <Pressable onPress={handleWishlist} style={styles.wishBtn} hitSlop={8}>
            <Feather name="heart" size={16} color={isWishlisted ? C.primary : C.white} fill={isWishlisted ? C.primary : 'none'} />
          </Pressable>
        )}
      </View>
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={2}>{product.title}</Text>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{formatPrice(displayPrice, currency)}</Text>
          {hasDiscount && (
            <Text style={styles.originalPrice}>{formatPrice(product.price, currency)}</Text>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: C.bgCard,
    borderRadius: ms(12),
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: C.border,
    margin: ms(6),
  },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  imageWrap: { position: 'relative', width: '100%', aspectRatio: 1 },
  image: { width: '100%', height: '100%' },
  imagePlaceholder: { width: '100%', height: '100%', backgroundColor: C.bgElevated, justifyContent: 'center', alignItems: 'center' },
  discountBadge: { position: 'absolute', top: ms(8), left: ms(8), backgroundColor: C.primary, borderRadius: ms(6), paddingHorizontal: ms(6), paddingVertical: ms(2) },
  discountText: { color: C.white, fontSize: sp(10), fontFamily: 'Inter_700Bold' },
  outOfStockOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' },
  outOfStockText: { color: C.white, fontSize: sp(12), fontFamily: 'Inter_600SemiBold' },
  wishBtn: { position: 'absolute', top: ms(8), right: ms(8), backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: ms(20), padding: ms(6) },
  info: { padding: ms(10) },
  title: { color: C.text, fontSize: sp(13), fontFamily: 'Inter_500Medium', lineHeight: sp(18), marginBottom: ms(6) },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: ms(6) },
  price: { color: C.primary, fontSize: sp(14), fontFamily: 'Inter_700Bold' },
  originalPrice: { color: C.textMuted, fontSize: sp(11), fontFamily: 'Inter_400Regular', textDecorationLine: 'line-through' },
});
