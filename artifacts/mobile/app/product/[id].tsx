import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Image, Dimensions, Alert, ActivityIndicator, Platform } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useGetProduct, useAddCartItem, useAddToWishlist, useRemoveFromWishlist, useGetWishlist, getGetCartQueryKey, getGetWishlistQueryKey } from '@workspace/api-client-react';
import type { GetProductCurrency } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { ProductCard } from '@/components/ProductCard';
import { SkeletonCard } from '@/components/SkeletonCard';
import { C, formatPrice } from '@/constants/colors';
import { useGeo } from '@/context/GeoContext';
import { useAuth } from '@/context/AuthContext';
import type { ProductVariant } from '@workspace/api-client-react';

const { width } = Dimensions.get('window');

export default function ProductDetailScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const productId = parseInt(id ?? '0');
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const { currency } = useGeo();
  const { isAuthenticated } = useAuth();
  const qc = useQueryClient();

  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [imageIndex, setImageIndex] = useState(0);
  const [qty, setQty] = useState(1);
  const [addedToCart, setAddedToCart] = useState(false);

  const { data: product, isLoading } = useGetProduct(productId, { currency: currency as GetProductCurrency }, { query: { enabled: productId > 0 } });
  const { data: wishlistData } = useGetWishlist({ query: { enabled: isAuthenticated } });
  const wishlistIds = new Set((wishlistData ?? []).map(p => p.id));
  const isWishlisted = wishlistIds.has(productId);

  const addToCart = useAddCartItem();
  const addWish = useAddToWishlist();
  const removeWish = useRemoveFromWishlist();

  const displayPrice = product ? (selectedVariant?.price ?? product.salePrice ?? product.price) : 0;
  const originalPrice = product?.price ?? 0;
  const hasDiscount = product?.salePrice && product.salePrice < originalPrice;
  const images = product?.images ?? [];

  const handleAddToCart = () => {
    if (!isAuthenticated) { router.push('/auth/login'); return; }
    if (!product) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    addToCart.mutate({
      data: { productId, quantity: qty, variantId: selectedVariant?.id ?? null }
    }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getGetCartQueryKey() });
        setAddedToCart(true);
        setTimeout(() => setAddedToCart(false), 2000);
      },
      onError: () => Alert.alert('Error', 'Failed to add to cart'),
    });
  };

  const handleBuyNow = () => {
    handleAddToCart();
    setTimeout(() => router.push('/cart'), 300);
  };

  const toggleWish = () => {
    if (!isAuthenticated) { router.push('/auth/login'); return; }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (isWishlisted) {
      removeWish.mutate({ productId }, { onSuccess: () => qc.invalidateQueries({ queryKey: getGetWishlistQueryKey() }) });
    } else {
      addWish.mutate({ data: { productId } }, { onSuccess: () => qc.invalidateQueries({ queryKey: getGetWishlistQueryKey() }) });
    }
  };

  if (isLoading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator color={C.primary} style={{ marginTop: 100 }} />
      </View>
    );
  }

  if (!product) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{ color: C.textMuted }}>Product not found</Text>
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{
        headerRight: () => (
          <Pressable onPress={toggleWish} style={{ marginRight: 4 }}>
            <Feather name="heart" size={22} color={isWishlisted ? C.primary : C.text} />
          </Pressable>
        ),
      }} />
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        {/* Image gallery */}
        <View style={styles.imageGallery}>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={e => setImageIndex(Math.round(e.nativeEvent.contentOffset.x / width))}>
            {images.length > 0 ? images.map((uri, i) => (
              <Image key={i} source={{ uri }} style={styles.mainImage} resizeMode="contain" />
            )) : (
              <View style={[styles.mainImage, { justifyContent: 'center', alignItems: 'center', backgroundColor: C.bgCard }]}>
                <Feather name="image" size={48} color={C.textMuted} />
              </View>
            )}
          </ScrollView>
          {images.length > 1 && (
            <View style={styles.imageDots}>
              {images.map((_, i) => (
                <View key={i} style={[styles.dot, i === imageIndex && styles.dotActive]} />
              ))}
            </View>
          )}
          {!product.inStock && (
            <View style={styles.outOfStockBadge}>
              <Text style={styles.outOfStockText}>{t('product.outOfStock')}</Text>
            </View>
          )}
        </View>

        <View style={styles.content}>
          {/* Title + price */}
          <Text style={styles.productTitle}>{product.title}</Text>
          <View style={styles.priceRow}>
            <Text style={styles.price}>{formatPrice(displayPrice, currency)}</Text>
            {hasDiscount && (
              <>
                <Text style={styles.originalPrice}>{formatPrice(originalPrice, currency)}</Text>
                <View style={styles.discountBadge}>
                  <Text style={styles.discountText}>{product.discountPercent}% OFF</Text>
                </View>
              </>
            )}
          </View>

          {/* Delivery info */}
          {product.deliveryText && (
            <View style={styles.deliveryRow}>
              <Feather name="truck" size={14} color={C.success} />
              <Text style={styles.deliveryText}>{product.deliveryText}</Text>
            </View>
          )}

          {/* Quantity selector */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Quantity</Text>
            <View style={styles.qtyRow}>
              <Pressable onPress={() => setQty(q => Math.max(1, q - 1))} style={styles.qtyBtn}>
                <Feather name="minus" size={16} color={C.text} />
              </Pressable>
              <Text style={styles.qty}>{qty}</Text>
              <Pressable onPress={() => setQty(q => q + 1)} style={styles.qtyBtn}>
                <Feather name="plus" size={16} color={C.text} />
              </Pressable>
            </View>
          </View>

          {/* Variants */}
          {product.variants.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Options</Text>
              <View style={styles.variantRow}>
                {product.variants.map(v => (
                  <Pressable key={v.id} onPress={() => setSelectedVariant(v.id === selectedVariant?.id ? null : v)}
                    style={[styles.variantChip, selectedVariant?.id === v.id && styles.variantChipActive, v.stockQty === 0 && styles.variantChipDisabled]}>
                    <Text style={[styles.variantLabel, selectedVariant?.id === v.id && styles.variantLabelActive]}>{v.name}: {v.value}</Text>
                    {v.price && <Text style={[styles.variantPrice, selectedVariant?.id === v.id && styles.variantLabelActive]}>+{formatPrice(v.price - product.price, currency)}</Text>}
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          {/* Description */}
          {product.description && (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Description</Text>
              <Text style={styles.description}>{product.description}</Text>
            </View>
          )}

          {/* Related products */}
          {product.relatedProducts.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Related Products</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                {product.relatedProducts.map(p => (
                  <View key={p.id} style={{ width: 160 }}>
                    <ProductCard product={p} currency={currency} onPress={() => router.replace(`/product/${p.id}`)} />
                  </View>
                ))}
              </ScrollView>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Bottom action bar */}
      <View style={[styles.bottomBar, { paddingBottom: isWeb ? 34 : insets.bottom + 8 }]}>
        <Pressable onPress={handleBuyNow} style={styles.buyNowBtn} disabled={!product.inStock}>
          <Text style={styles.buyNowText}>{t('product.buyNow')}</Text>
        </Pressable>
        <Pressable onPress={handleAddToCart} style={[styles.addCartBtn, (!product.inStock || addedToCart) && styles.addCartBtnSuccess]} disabled={!product.inStock || addToCart.isPending}>
          {addToCart.isPending ? (
            <ActivityIndicator color={C.white} size="small" />
          ) : (
            <>
              <Feather name={addedToCart ? "check" : "shopping-bag"} size={18} color={C.white} />
              <Text style={styles.addCartText}>{addedToCart ? t('product.added') : t('product.addToCart')}</Text>
            </>
          )}
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  imageGallery: { position: 'relative', backgroundColor: C.bgCard },
  mainImage: { width, height: 320 },
  imageDots: { position: 'absolute', bottom: 10, alignSelf: 'center', flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.4)' },
  dotActive: { backgroundColor: C.primary, width: 18 },
  outOfStockBadge: { position: 'absolute', top: 16, right: 16, backgroundColor: C.error, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 4 },
  outOfStockText: { color: C.white, fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  content: { padding: 16, gap: 0 },
  productTitle: { color: C.text, fontSize: 20, fontFamily: 'Inter_700Bold', lineHeight: 28, marginBottom: 10 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  price: { color: C.primary, fontSize: 24, fontFamily: 'Inter_700Bold' },
  originalPrice: { color: C.textMuted, fontSize: 15, fontFamily: 'Inter_400Regular', textDecorationLine: 'line-through' },
  discountBadge: { backgroundColor: C.primary + '22', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  discountText: { color: C.primary, fontSize: 12, fontFamily: 'Inter_700Bold' },
  deliveryRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 16, backgroundColor: C.success + '15', borderRadius: 8, padding: 10 },
  deliveryText: { color: C.success, fontSize: 13, fontFamily: 'Inter_500Medium', flex: 1 },
  section: { marginTop: 20 },
  sectionLabel: { color: C.text, fontSize: 15, fontFamily: 'Inter_700Bold', marginBottom: 10 },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  qtyBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: C.bgElevated, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: C.border },
  qty: { color: C.text, fontSize: 18, fontFamily: 'Inter_600SemiBold', minWidth: 28, textAlign: 'center' },
  variantRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  variantChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: C.bgCard, borderWidth: 1.5, borderColor: C.border },
  variantChipActive: { borderColor: C.primary, backgroundColor: C.primary + '15' },
  variantChipDisabled: { opacity: 0.4 },
  variantLabel: { color: C.textSecondary, fontSize: 13, fontFamily: 'Inter_500Medium' },
  variantLabelActive: { color: C.primary },
  variantPrice: { color: C.textMuted, fontSize: 11, fontFamily: 'Inter_400Regular', marginTop: 2 },
  description: { color: C.textSecondary, fontSize: 14, fontFamily: 'Inter_400Regular', lineHeight: 22 },
  bottomBar: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.border },
  buyNowBtn: { flex: 1, backgroundColor: C.bgElevated, borderRadius: 12, height: 50, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: C.border },
  buyNowText: { color: C.text, fontSize: 15, fontFamily: 'Inter_600SemiBold' },
  addCartBtn: { flex: 2, backgroundColor: C.primary, borderRadius: 12, height: 50, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  addCartBtnSuccess: { backgroundColor: C.success },
  addCartText: { color: C.white, fontSize: 15, fontFamily: 'Inter_600SemiBold' },
});
