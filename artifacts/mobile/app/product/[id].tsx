import React, { useState, useMemo, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, Image, Dimensions,
  Alert, ActivityIndicator, Platform, TextInput, Modal,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {
  useGetProduct, useAddCartItem, useAddToWishlist, useRemoveFromWishlist,
  useGetWishlist, getGetCartQueryKey, getGetWishlistQueryKey,
  useGetProductReviews, useCreateProductReview,
} from '@workspace/api-client-react';
import type { GetProductCurrency, ProductVariant } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { ProductCard } from '@/components/ProductCard';
import { C, formatPrice } from '@/constants/colors';
import { useGeo } from '@/context/GeoContext';
import { useAuth } from '@/context/AuthContext';

const { width } = Dimensions.get('window');

function StarRating({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3, 4, 5].map(i => (
        <Feather
          key={i}
          name={i <= Math.round(rating) ? 'star' : 'star'}
          size={size}
          color={i <= Math.round(rating) ? '#F59E0B' : '#D1D5DB'}
        />
      ))}
    </View>
  );
}

function RatingBar({ count, total, label }: { count: number; total: number; label: string }) {
  const pct = total > 0 ? (count / total) * 100 : 0;
  return (
    <View style={styles.ratingBarRow}>
      <Text style={styles.ratingBarLabel}>{label}</Text>
      <View style={styles.ratingBarTrack}>
        <View style={[styles.ratingBarFill, { width: `${pct}%` }]} />
      </View>
      <Text style={styles.ratingBarCount}>{count}</Text>
    </View>
  );
}

export default function ProductDetailScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const productId = parseInt(id ?? '0');
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const { currency } = useGeo();
  const { isAuthenticated } = useAuth();
  const qc = useQueryClient();

  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [imageIndex, setImageIndex] = useState(0);
  const [qty, setQty] = useState(1);
  const [addedToCart, setAddedToCart] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewName, setReviewName] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [showAllReviews, setShowAllReviews] = useState(false);

  const { data: product, isLoading } = useGetProduct(
    productId,
    { currency: currency as GetProductCurrency },
    { query: { enabled: productId > 0 } }
  );
  const { data: wishlistData } = useGetWishlist({ query: { enabled: isAuthenticated } });
  const { data: reviewsData, refetch: refetchReviews } = useGetProductReviews(
    productId,
    { page: 1, limit: showAllReviews ? 50 : 3 },
    { query: { enabled: productId > 0 } }
  );
  const submitReview = useCreateProductReview();

  const wishlistIds = new Set((wishlistData ?? []).map(p => p.id));
  const isWishlisted = wishlistIds.has(productId);

  const addToCart = useAddCartItem();
  const addWish = useAddToWishlist();
  const removeWish = useRemoveFromWishlist();

  const variantGroups = useMemo(() => {
    if (!product?.variants?.length) return [];
    const groups: Record<string, ProductVariant[]> = {};
    for (const v of product.variants) {
      if (!groups[v.name]) groups[v.name] = [];
      const alreadyHasValue = groups[v.name].some(existing => existing.value === v.value);
      if (!alreadyHasValue) groups[v.name].push(v);
    }
    return Object.entries(groups).map(([name, variants]) => ({ name, variants }));
  }, [product?.variants]);

  const selectedVariant = useMemo(() => {
    if (!product?.variants?.length || Object.keys(selectedOptions).length === 0) return null;
    if (Object.keys(selectedOptions).length !== variantGroups.length) return null;
    const targetKey = JSON.stringify(selectedOptions);
    return product.variants.find(v => {
      if (!v.combinationKey) return false;
      try {
        const parsed = JSON.parse(v.combinationKey);
        return JSON.stringify(parsed) === targetKey;
      } catch { return false; }
    }) ?? null;
  }, [product?.variants, selectedOptions, variantGroups.length]);

  const isOptionAvailable = useCallback((groupName: string, value: string): boolean => {
    if (!product?.variants) return false;
    const tentative = { ...selectedOptions, [groupName]: value };
    if (Object.keys(tentative).length < variantGroups.length) return true;
    const key = JSON.stringify(tentative);
    return product.variants.some(v => {
      if (!v.combinationKey) return false;
      try { return JSON.stringify(JSON.parse(v.combinationKey)) === key; } catch { return false; }
    });
  }, [product?.variants, selectedOptions, variantGroups.length]);

  const selectOption = (groupName: string, value: string) => {
    Haptics.selectionAsync();
    setSelectedOptions(prev => {
      const updated = { ...prev, [groupName]: value };
      return updated;
    });
  };

  const displayPrice = product
    ? (selectedVariant?.price ?? product.salePrice ?? product.price)
    : 0;
  const originalPrice = product?.price ?? 0;
  const hasDiscount = product?.salePrice && product.salePrice < originalPrice;
  const images = useMemo(() => {
    const base = product?.images ?? [];
    if (selectedVariant?.imageUrl) {
      return [selectedVariant.imageUrl, ...base.filter(u => u !== selectedVariant.imageUrl)];
    }
    return base;
  }, [product?.images, selectedVariant?.imageUrl]);

  const handleAddToCart = () => {
    if (!isAuthenticated) { router.push('/auth/login'); return; }
    if (!product) return;
    if (variantGroups.length > 0 && !selectedVariant) {
      Alert.alert('Select options', 'Please select all options before adding to cart.');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    addToCart.mutate(
      { data: { productId, quantity: qty, variantId: selectedVariant?.id ?? null } },
      {
        onSuccess: () => {
          qc.invalidateQueries({ queryKey: getGetCartQueryKey() });
          setAddedToCart(true);
          setTimeout(() => setAddedToCart(false), 2000);
        },
        onError: () => Alert.alert('Error', 'Failed to add to cart'),
      }
    );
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

  const handleSubmitReview = () => {
    if (!reviewName.trim()) { Alert.alert('Name required'); return; }
    submitReview.mutate(
      { id: productId, data: { reviewerName: reviewName.trim(), rating: reviewRating, comment: reviewComment.trim() || undefined } },
      {
        onSuccess: () => {
          setShowReviewModal(false);
          setReviewName(''); setReviewComment(''); setReviewRating(5);
          refetchReviews();
          Alert.alert('Thank you!', 'Your review has been submitted.');
        },
        onError: () => Alert.alert('Error', 'Failed to submit review.'),
      }
    );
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

  const reviewSummary = product.reviewsSummary;
  const reviews = reviewsData?.reviews ?? [];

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
          {/* Title + rating summary */}
          <Text style={styles.productTitle}>{product.title}</Text>
          {reviewSummary.total > 0 && (
            <Pressable style={styles.ratingSummaryRow} onPress={() => {}}>
              <StarRating rating={reviewSummary.avgRating} size={15} />
              <Text style={styles.ratingValue}>{reviewSummary.avgRating.toFixed(1)}</Text>
              <Text style={styles.ratingCount}>({reviewSummary.total} reviews)</Text>
            </Pressable>
          )}

          {/* Price row */}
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

          {/* Grouped variant selectors */}
          {variantGroups.map(group => {
            const isColorGroup = group.name.toLowerCase().includes('color') || group.name.toLowerCase().includes('colour');
            return (
              <View key={group.name} style={styles.section}>
                <View style={styles.variantGroupHeader}>
                  <Text style={styles.sectionLabel}>{group.name}</Text>
                  {selectedOptions[group.name] && (
                    <Text style={styles.selectedOptionLabel}>{selectedOptions[group.name]}</Text>
                  )}
                </View>
                <View style={styles.variantRow}>
                  {group.variants.map(v => {
                    const isSelected = selectedOptions[group.name] === v.value;
                    const isAvailable = isOptionAvailable(group.name, v.value);
                    if (isColorGroup) {
                      const colorMap: Record<string, string> = {
                        red: '#EF4444', blue: '#3B82F6', green: '#22C55E', black: '#111827',
                        white: '#F9FAFB', yellow: '#EAB308', orange: '#F97316', purple: '#A855F7',
                        pink: '#EC4899', gray: '#6B7280', grey: '#6B7280', navy: '#1E3A5F',
                        brown: '#92400E', gold: '#D97706', silver: '#9CA3AF',
                      };
                      const bgColor = colorMap[v.value.toLowerCase()] ?? C.primary;
                      return (
                        <Pressable key={v.id} onPress={() => isAvailable && selectOption(group.name, v.value)}
                          style={[styles.colorSwatch, isSelected && styles.colorSwatchActive, !isAvailable && styles.variantChipDisabled]}>
                          <View style={[styles.colorSwatchInner, { backgroundColor: bgColor }]} />
                          {!isAvailable && <View style={styles.colorSwatchStrike} />}
                        </Pressable>
                      );
                    }
                    return (
                      <Pressable key={v.id} onPress={() => isAvailable && selectOption(group.name, v.value)}
                        style={[styles.variantChip, isSelected && styles.variantChipActive, !isAvailable && styles.variantChipDisabled]}>
                        <Text style={[styles.variantLabel, isSelected && styles.variantLabelActive]}>{v.value}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            );
          })}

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

          {/* Description */}
          {product.description && (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Description</Text>
              <Text style={styles.description}>{product.description}</Text>
            </View>
          )}

          {/* Reviews section */}
          <View style={styles.section}>
            <View style={styles.reviewsHeader}>
              <Text style={styles.sectionLabel}>Customer Reviews</Text>
              <Pressable onPress={() => setShowReviewModal(true)} style={styles.writeReviewBtn}>
                <Feather name="edit-2" size={13} color={C.primary} />
                <Text style={styles.writeReviewText}>Write a Review</Text>
              </Pressable>
            </View>

            {reviewSummary.total > 0 && (
              <View style={styles.reviewSummaryBox}>
                <View style={styles.reviewScoreCol}>
                  <Text style={styles.reviewBigScore}>{reviewSummary.avgRating.toFixed(1)}</Text>
                  <StarRating rating={reviewSummary.avgRating} size={18} />
                  <Text style={styles.ratingCount}>{reviewSummary.total} reviews</Text>
                </View>
                {reviewsData?.summary && (
                  <View style={styles.reviewBarsCol}>
                    {[5, 4, 3, 2, 1].map(star => (
                      <RatingBar
                        key={star}
                        label={`${star}★`}
                        count={reviewsData.summary.breakdown[star as keyof typeof reviewsData.summary.breakdown] ?? 0}
                        total={reviewSummary.total}
                      />
                    ))}
                  </View>
                )}
              </View>
            )}

            {reviews.length === 0 && (
              <View style={styles.noReviewsBox}>
                <Feather name="message-circle" size={24} color={C.textMuted} />
                <Text style={styles.noReviewsText}>No reviews yet. Be the first!</Text>
              </View>
            )}

            {reviews.map(rev => (
              <View key={rev.id} style={styles.reviewCard}>
                <View style={styles.reviewCardTop}>
                  <View style={styles.reviewerAvatar}>
                    <Text style={styles.reviewerAvatarText}>{rev.reviewerName.charAt(0).toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={styles.reviewerName}>{rev.reviewerName}</Text>
                      {rev.verifiedPurchase && (
                        <View style={styles.verifiedBadge}>
                          <Feather name="check-circle" size={10} color={C.success} />
                          <Text style={styles.verifiedText}>Verified</Text>
                        </View>
                      )}
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
                      <StarRating rating={rev.rating} size={12} />
                      <Text style={styles.reviewDate}>{new Date(rev.createdAt).toLocaleDateString()}</Text>
                    </View>
                  </View>
                </View>
                {rev.comment && <Text style={styles.reviewComment}>{rev.comment}</Text>}
              </View>
            ))}

            {reviewsData && reviewsData.totalPages > 1 && !showAllReviews && (
              <Pressable style={styles.showMoreBtn} onPress={() => setShowAllReviews(true)}>
                <Text style={styles.showMoreText}>Show all {reviewsData.total} reviews</Text>
                <Feather name="chevron-down" size={15} color={C.primary} />
              </Pressable>
            )}
          </View>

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
        <Pressable
          onPress={handleAddToCart}
          style={[styles.addCartBtn, (!product.inStock || addedToCart) && styles.addCartBtnSuccess]}
          disabled={!product.inStock || addToCart.isPending}>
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

      {/* Write Review Modal */}
      <Modal visible={showReviewModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowReviewModal(false)}>
        <View style={[styles.modalContainer, { paddingTop: insets.top + 16 }]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Write a Review</Text>
            <Pressable onPress={() => setShowReviewModal(false)}>
              <Feather name="x" size={22} color={C.text} />
            </Pressable>
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 16 }}>
            <View>
              <Text style={styles.inputLabel}>Your Name *</Text>
              <TextInput
                style={styles.textInput} value={reviewName} onChangeText={setReviewName}
                placeholder="Enter your name" placeholderTextColor={C.textMuted}
              />
            </View>

            <View>
              <Text style={styles.inputLabel}>Rating *</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                {[1, 2, 3, 4, 5].map(s => (
                  <Pressable key={s} onPress={() => setReviewRating(s)}>
                    <Feather name="star" size={32} color={s <= reviewRating ? '#F59E0B' : C.border} />
                  </Pressable>
                ))}
              </View>
            </View>

            <View>
              <Text style={styles.inputLabel}>Review (optional)</Text>
              <TextInput
                style={[styles.textInput, { height: 100, textAlignVertical: 'top' }]}
                value={reviewComment} onChangeText={setReviewComment}
                placeholder="Share your experience..." placeholderTextColor={C.textMuted}
                multiline numberOfLines={4}
              />
            </View>

            <Pressable
              style={[styles.submitBtn, submitReview.isPending && { opacity: 0.6 }]}
              onPress={handleSubmitReview} disabled={submitReview.isPending}>
              {submitReview.isPending
                ? <ActivityIndicator color={C.white} />
                : <Text style={styles.submitBtnText}>Submit Review</Text>}
            </Pressable>
          </ScrollView>
        </View>
      </Modal>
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
  productTitle: { color: C.text, fontSize: 20, fontFamily: 'Inter_700Bold', lineHeight: 28, marginBottom: 8 },
  ratingSummaryRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  ratingValue: { color: C.text, fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  ratingCount: { color: C.textMuted, fontSize: 12, fontFamily: 'Inter_400Regular' },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  price: { color: C.primary, fontSize: 24, fontFamily: 'Inter_700Bold' },
  originalPrice: { color: C.textMuted, fontSize: 15, fontFamily: 'Inter_400Regular', textDecorationLine: 'line-through' },
  discountBadge: { backgroundColor: C.primary + '22', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  discountText: { color: C.primary, fontSize: 12, fontFamily: 'Inter_700Bold' },
  deliveryRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 16, backgroundColor: C.success + '15', borderRadius: 8, padding: 10 },
  deliveryText: { color: C.success, fontSize: 13, fontFamily: 'Inter_500Medium', flex: 1 },
  section: { marginTop: 20 },
  sectionLabel: { color: C.text, fontSize: 15, fontFamily: 'Inter_700Bold', marginBottom: 10 },
  variantGroupHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  selectedOptionLabel: { color: C.textMuted, fontSize: 13, fontFamily: 'Inter_400Regular' },
  variantRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  variantChip: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 10, backgroundColor: C.bgCard, borderWidth: 1.5, borderColor: C.border },
  variantChipActive: { borderColor: C.primary, backgroundColor: C.primary + '15' },
  variantChipDisabled: { opacity: 0.35 },
  variantLabel: { color: C.textSecondary, fontSize: 13, fontFamily: 'Inter_500Medium' },
  variantLabelActive: { color: C.primary, fontFamily: 'Inter_600SemiBold' },
  colorSwatch: { width: 36, height: 36, borderRadius: 18, padding: 3, borderWidth: 2, borderColor: 'transparent' },
  colorSwatchActive: { borderColor: C.primary },
  colorSwatchInner: { flex: 1, borderRadius: 16 },
  colorSwatchStrike: { position: 'absolute', top: '50%', left: 0, right: 0, height: 1.5, backgroundColor: C.error, transform: [{ rotate: '-45deg' }] },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  qtyBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: C.bgElevated, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: C.border },
  qty: { color: C.text, fontSize: 18, fontFamily: 'Inter_600SemiBold', minWidth: 28, textAlign: 'center' },
  description: { color: C.textSecondary, fontSize: 14, fontFamily: 'Inter_400Regular', lineHeight: 22 },
  reviewsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  writeReviewBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: C.primary + '15', borderRadius: 8 },
  writeReviewText: { color: C.primary, fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  reviewSummaryBox: { flexDirection: 'row', gap: 16, backgroundColor: C.bgCard, borderRadius: 14, padding: 14, marginBottom: 16 },
  reviewScoreCol: { alignItems: 'center', justifyContent: 'center', gap: 4, minWidth: 70 },
  reviewBigScore: { color: C.text, fontSize: 40, fontFamily: 'Inter_700Bold', lineHeight: 44 },
  reviewBarsCol: { flex: 1, gap: 6, justifyContent: 'center' },
  ratingBarRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ratingBarLabel: { color: C.textMuted, fontSize: 11, fontFamily: 'Inter_400Regular', width: 24 },
  ratingBarTrack: { flex: 1, height: 6, backgroundColor: C.border, borderRadius: 3, overflow: 'hidden' },
  ratingBarFill: { height: '100%', backgroundColor: '#F59E0B', borderRadius: 3 },
  ratingBarCount: { color: C.textMuted, fontSize: 11, fontFamily: 'Inter_400Regular', width: 20, textAlign: 'right' },
  noReviewsBox: { alignItems: 'center', gap: 8, paddingVertical: 24 },
  noReviewsText: { color: C.textMuted, fontSize: 14, fontFamily: 'Inter_400Regular' },
  reviewCard: { backgroundColor: C.bgCard, borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: C.border },
  reviewCardTop: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  reviewerAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.primary + '30', justifyContent: 'center', alignItems: 'center' },
  reviewerAvatarText: { color: C.primary, fontSize: 15, fontFamily: 'Inter_700Bold' },
  reviewerName: { color: C.text, fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  reviewDate: { color: C.textMuted, fontSize: 11, fontFamily: 'Inter_400Regular' },
  verifiedBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: C.success + '15', borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2 },
  verifiedText: { color: C.success, fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  reviewComment: { color: C.textSecondary, fontSize: 13, fontFamily: 'Inter_400Regular', lineHeight: 20 },
  showMoreBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12 },
  showMoreText: { color: C.primary, fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  bottomBar: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.border },
  buyNowBtn: { flex: 1, backgroundColor: C.bgElevated, borderRadius: 12, height: 50, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: C.border },
  buyNowText: { color: C.text, fontSize: 15, fontFamily: 'Inter_600SemiBold' },
  addCartBtn: { flex: 2, backgroundColor: C.primary, borderRadius: 12, height: 50, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  addCartBtnSuccess: { backgroundColor: C.success },
  addCartText: { color: C.white, fontSize: 15, fontFamily: 'Inter_600SemiBold' },
  modalContainer: { flex: 1, backgroundColor: C.bg },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.border },
  modalTitle: { color: C.text, fontSize: 18, fontFamily: 'Inter_700Bold' },
  inputLabel: { color: C.text, fontSize: 14, fontFamily: 'Inter_600SemiBold', marginBottom: 8 },
  textInput: { backgroundColor: C.bgCard, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, color: C.text, fontSize: 14, fontFamily: 'Inter_400Regular', borderWidth: 1, borderColor: C.border },
  submitBtn: { backgroundColor: C.primary, borderRadius: 12, height: 52, justifyContent: 'center', alignItems: 'center', marginTop: 8 },
  submitBtnText: { color: C.white, fontSize: 16, fontFamily: 'Inter_700Bold' },
});
