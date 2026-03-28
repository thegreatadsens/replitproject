import React, { useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, Image, TextInput, Platform, Alert, ActivityIndicator } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import { useGetCart, useUpdateCartItem, useRemoveCartItem, useClearCart, useValidateCoupon, getGetCartQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { EmptyState } from '@/components/EmptyState';
import { C, formatPrice, TAB_BAR_HEIGHT, WEB_TOP_INSET } from '@/constants/colors';
import { useGeo } from '@/context/GeoContext';
import { useAuth } from '@/context/AuthContext';
import type { CartItem } from '@workspace/api-client-react';

export default function CartScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const topPad = isWeb ? WEB_TOP_INSET : insets.top;
  const { currency, shippingZone } = useGeo();
  const { isAuthenticated } = useAuth();
  const qc = useQueryClient();

  const [couponCode, setCouponCode] = useState('');
  const [couponMsg, setCouponMsg] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [appliedCode, setAppliedCode] = useState('');

  const { data: cart, isLoading } = useGetCart({ query: { enabled: isAuthenticated } });
  const updateItem = useUpdateCartItem();
  const removeItem = useRemoveCartItem();
  const clearCart = useClearCart();
  const validateCoupon = useValidateCoupon();

  if (!isAuthenticated) {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.header}>
          <Text style={styles.title}>{t('cart.title')}</Text>
        </View>
        <EmptyState icon="shopping-bag" title={t('cart.signInToView')} subtitle={t('cart.signInSubtitle')} actionLabel={t('auth.signIn')} onAction={() => router.push('/auth/login')} />
      </View>
    );
  }

  const items = cart?.items ?? [];
  const subtotal = cart?.subtotal ?? 0;
  const shippingCost = shippingZone?.shippingCost ?? 0;
  const freeThreshold = shippingZone?.freeShippingThreshold;
  const isFreeShipping = freeThreshold ? subtotal >= freeThreshold : false;
  const actualShipping = isFreeShipping ? 0 : shippingCost;
  const total = subtotal - couponDiscount + actualShipping;

  const handleQtyChange = (id: number, qty: number) => {
    if (qty < 1) return;
    updateItem.mutate({ id, data: { quantity: qty } }, {
      onSuccess: () => qc.invalidateQueries({ queryKey: getGetCartQueryKey() }),
    });
  };

  const handleRemove = (id: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    removeItem.mutate({ id }, {
      onSuccess: () => qc.invalidateQueries({ queryKey: getGetCartQueryKey() }),
    });
  };

  const handleApplyCoupon = () => {
    if (!couponCode.trim()) return;
    validateCoupon.mutate({ data: { code: couponCode.trim(), orderAmount: subtotal } }, {
      onSuccess: (res) => {
        if (res.valid) {
          setAppliedCode(couponCode);
          setCouponDiscount(res.discountAmount ?? 0);
          setCouponMsg(res.message ?? 'Coupon applied!');
        } else {
          setCouponMsg(res.message ?? 'Invalid coupon');
          setCouponDiscount(0);
          setAppliedCode('');
        }
      },
      onError: () => {
        setCouponMsg('Failed to validate coupon');
      },
    });
  };

  const handleCheckout = () => {
    if (items.length === 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({ pathname: '/checkout', params: { couponCode: appliedCode, discount: couponDiscount, shipping: actualShipping } });
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.header}><Text style={styles.title}>{t('cart.title')}</Text></View>
        <ActivityIndicator color={C.primary} style={{ marginTop: 60 }} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('cart.title')}</Text>
        {items.length > 0 && (
          <Pressable onPress={() => {
            Alert.alert(t('cart.clearCart'), t('cart.clearCartMsg'), [
              { text: t('common.cancel'), style: 'cancel' },
              { text: t('cart.clear'), style: 'destructive', onPress: () => clearCart.mutate(undefined, { onSuccess: () => qc.invalidateQueries({ queryKey: getGetCartQueryKey() }) }) },
            ]);
          }}>
            <Text style={styles.clearBtn}>{t('cart.clear')}</Text>
          </Pressable>
        )}
      </View>

      {items.length === 0 ? (
        <EmptyState icon="shopping-bag" title={t('cart.empty')} subtitle={t('cart.emptySubtitle')} actionLabel={t('common.browse')} onAction={() => router.push('/browse')} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={item => String(item.id)}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: TAB_BAR_HEIGHT + 180 }}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={styles.divider} />}
          renderItem={({ item }) => (
            <CartItemRow item={item} currency={currency} onQtyChange={handleQtyChange} onRemove={handleRemove} />
          )}
          ListFooterComponent={
            <View style={styles.footer}>
              {/* Coupon */}
              <View style={styles.couponRow}>
                <TextInput
                  style={styles.couponInput}
                  placeholder={t('cart.couponPlaceholder')}
                  placeholderTextColor={C.textMuted}
                  value={couponCode}
                  onChangeText={setCouponCode}
                  autoCapitalize="characters"
                />
                <Pressable onPress={handleApplyCoupon} style={styles.couponBtn} disabled={validateCoupon.isPending}>
                  <Text style={styles.couponBtnText}>{validateCoupon.isPending ? '...' : t('cart.applyCoupon')}</Text>
                </Pressable>
              </View>
              {couponMsg !== '' && (
                <Text style={[styles.couponMsg, couponDiscount > 0 ? { color: C.success } : { color: C.error }]}>{couponMsg}</Text>
              )}

              {/* Summary */}
              <View style={styles.summaryCard}>
                <SummaryRow label={t('cart.subtotal')} value={formatPrice(subtotal, currency)} />
                {couponDiscount > 0 && <SummaryRow label={t('cart.discount')} value={`-${formatPrice(couponDiscount, currency)}`} valueStyle={{ color: C.success }} />}
                <SummaryRow label={t('cart.shipping')} value={isFreeShipping ? t('cart.free') : formatPrice(actualShipping, currency)} valueStyle={isFreeShipping ? { color: C.success } : {}} />
                <View style={styles.dividerThin} />
                <SummaryRow label={t('cart.total')} value={formatPrice(total, currency)} bold />
              </View>

              {freeThreshold && !isFreeShipping && (
                <Text style={styles.freeShipHint}>{t('cart.freeShippingHint', { amount: formatPrice(freeThreshold - subtotal, currency) })}</Text>
              )}

              <Pressable onPress={handleCheckout} style={styles.checkoutBtn}>
                <Text style={styles.checkoutText}>{t('cart.proceedToCheckout')}</Text>
                <Feather name="arrow-right" size={18} color={C.white} />
              </Pressable>
            </View>
          }
        />
      )}
    </View>
  );
}

function CartItemRow({ item, currency, onQtyChange, onRemove }: {
  item: CartItem; currency: string;
  onQtyChange: (id: number, qty: number) => void;
  onRemove: (id: number) => void;
}) {
  return (
    <View style={styles.cartItem}>
      <Pressable onPress={() => router.push(`/product/${item.productId}`)}>
        {item.imageUrl ? (
          <Image source={{ uri: item.imageUrl }} style={styles.itemImage} resizeMode="cover" />
        ) : (
          <View style={[styles.itemImage, { backgroundColor: C.bgElevated, justifyContent: 'center', alignItems: 'center' }]}>
            <Feather name="image" size={20} color={C.textMuted} />
          </View>
        )}
      </Pressable>
      <View style={styles.itemInfo}>
        <Text style={styles.itemTitle} numberOfLines={2}>{item.title}</Text>
        {item.variantLabel && <Text style={styles.itemVariant}>{item.variantLabel}</Text>}
        <Text style={styles.itemPrice}>{formatPrice(item.price, currency)}</Text>
        <View style={styles.qtyRow}>
          <Pressable onPress={() => onQtyChange(item.id, item.quantity - 1)} style={styles.qtyBtn} hitSlop={6}>
            <Feather name="minus" size={14} color={C.text} />
          </Pressable>
          <Text style={styles.qty}>{item.quantity}</Text>
          <Pressable onPress={() => onQtyChange(item.id, item.quantity + 1)} style={styles.qtyBtn} hitSlop={6}>
            <Feather name="plus" size={14} color={C.text} />
          </Pressable>
        </View>
      </View>
      <Pressable onPress={() => onRemove(item.id)} style={styles.removeBtn} hitSlop={8}>
        <Feather name="trash-2" size={16} color={C.error} />
      </Pressable>
    </View>
  );
}

function SummaryRow({ label, value, valueStyle = {}, bold = false }: { label: string; value: string; valueStyle?: object; bold?: boolean }) {
  return (
    <View style={styles.summaryRow}>
      <Text style={[styles.summaryLabel, bold && { color: C.text, fontFamily: 'Inter_700Bold', fontSize: 16 }]}>{label}</Text>
      <Text style={[styles.summaryValue, bold && { color: C.text, fontFamily: 'Inter_700Bold', fontSize: 16 }, valueStyle]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12 },
  title: { color: C.text, fontSize: 22, fontFamily: 'Inter_700Bold' },
  clearBtn: { color: C.error, fontSize: 14, fontFamily: 'Inter_500Medium' },
  divider: { height: 1, backgroundColor: C.border, marginVertical: 12 },
  dividerThin: { height: 1, backgroundColor: C.border, marginVertical: 8 },
  cartItem: { flexDirection: 'row', gap: 12 },
  itemImage: { width: 80, height: 80, borderRadius: 10 },
  itemInfo: { flex: 1, gap: 4 },
  itemTitle: { color: C.text, fontSize: 14, fontFamily: 'Inter_500Medium', lineHeight: 18 },
  itemVariant: { color: C.textMuted, fontSize: 12, fontFamily: 'Inter_400Regular' },
  itemPrice: { color: C.primary, fontSize: 15, fontFamily: 'Inter_700Bold' },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  qtyBtn: { width: 28, height: 28, borderRadius: 8, backgroundColor: C.bgElevated, justifyContent: 'center', alignItems: 'center' },
  qty: { color: C.text, fontSize: 15, fontFamily: 'Inter_600SemiBold', minWidth: 20, textAlign: 'center' },
  removeBtn: { padding: 6 },
  footer: { marginTop: 24, gap: 12 },
  couponRow: { flexDirection: 'row', gap: 10 },
  couponInput: { flex: 1, backgroundColor: C.bgCard, borderRadius: 10, paddingHorizontal: 14, height: 44, color: C.text, fontFamily: 'Inter_400Regular', borderWidth: 1, borderColor: C.border },
  couponBtn: { backgroundColor: C.bgElevated, borderRadius: 10, paddingHorizontal: 18, justifyContent: 'center', borderWidth: 1, borderColor: C.border },
  couponBtnText: { color: C.text, fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  couponMsg: { fontSize: 13, fontFamily: 'Inter_400Regular', marginTop: -4 },
  summaryCard: { backgroundColor: C.bgCard, borderRadius: 14, padding: 16, gap: 8, borderWidth: 1, borderColor: C.border },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryLabel: { color: C.textSecondary, fontSize: 14, fontFamily: 'Inter_400Regular' },
  summaryValue: { color: C.text, fontSize: 14, fontFamily: 'Inter_500Medium' },
  freeShipHint: { color: C.warning, fontSize: 12, fontFamily: 'Inter_400Regular', textAlign: 'center' },
  checkoutBtn: { backgroundColor: C.primary, borderRadius: 14, height: 52, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 4 },
  checkoutText: { color: C.white, fontSize: 17, fontFamily: 'Inter_700Bold' },
});
