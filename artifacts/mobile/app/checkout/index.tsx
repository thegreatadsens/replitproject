import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, ActivityIndicator, Alert, Platform, KeyboardAvoidingView, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useGetCustomerAddresses, useAddCustomerAddress, useCreateOrder, useListShippingZones, getGetCartQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { C, formatPrice } from '@/constants/colors';
import { useGeo } from '@/context/GeoContext';
import { useCart } from '@/context/CartContext';
import { useAuth } from '@/context/AuthContext';
import type { Address } from '@workspace/api-client-react';

const PAYMENT_METHODS_MAP: Record<string, { label: string; icon: keyof typeof Feather.glyphMap }> = {
  jazzcash: { label: 'JazzCash', icon: 'smartphone' },
  easypaisa: { label: 'EasyPaisa', icon: 'smartphone' },
  stripe: { label: 'Stripe (Card)', icon: 'credit-card' },
  cod: { label: 'Cash on Delivery', icon: 'dollar-sign' },
};

export default function CheckoutScreen() {
  const { couponCode = '', discount = '0', shipping: shippingParam = '0' } = useLocalSearchParams<{ couponCode?: string; discount?: string; shipping?: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const isTablet = width >= 768;
  const { currency, paymentMethods, shippingZone } = useGeo();
  const { cart } = useCart();
  const qc = useQueryClient();

  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<string>(paymentMethods[0] ?? 'cod');
  const [notes, setNotes] = useState('');
  const [showAddAddress, setShowAddAddress] = useState(false);

  // Address form state
  const [addrFullName, setAddrFullName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrCountry, setAddrCountry] = useState('PK');

  const { data: addresses, isLoading: addrLoading, refetch: refetchAddresses } = useGetCustomerAddresses();
  const addAddress = useAddCustomerAddress();
  const createOrder = useCreateOrder();

  const subtotal = cart?.subtotal ?? 0;
  const discountAmt = parseFloat(discount) || 0;
  const shippingCost = parseFloat(shippingParam) || 0;
  const total = subtotal - discountAmt + shippingCost;

  const handleSaveAddress = () => {
    if (!addrFullName.trim() || !addrPhone.trim() || !addrLine1.trim() || !addrCity.trim()) {
      Alert.alert('Error', 'Please fill all required fields');
      return;
    }
    addAddress.mutate({ data: { fullName: addrFullName, phone: addrPhone, addressLine1: addrLine1, city: addrCity, country: addrCountry, isDefault: addresses?.length === 0 } }, {
      onSuccess: (newAddr) => {
        setSelectedAddressId(newAddr.id);
        setShowAddAddress(false);
        refetchAddresses();
      },
      onError: () => Alert.alert('Error', 'Failed to save address'),
    });
  };

  const handlePlaceOrder = () => {
    if (!selectedAddressId) { Alert.alert('Error', 'Please select a delivery address'); return; }
    if (cart?.items?.length === 0) { Alert.alert('Error', 'Your cart is empty'); return; }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    createOrder.mutate({
      data: {
        addressId: selectedAddressId,
        paymentMethod: selectedPayment,
        couponCode: couponCode || null,
        notes: notes || null,
      }
    }, {
      onSuccess: (order) => {
        qc.invalidateQueries({ queryKey: getGetCartQueryKey() });
        Alert.alert('Order Placed!', `Order #${order.id} has been placed successfully.`, [
          { text: 'View Order', onPress: () => { router.replace(`/orders/${order.id}`); } },
        ]);
      },
      onError: (err: { data?: unknown }) => {
        const d = err?.data as { error?: string } | undefined;
        Alert.alert('Error', d?.error ?? 'Failed to place order');
      },
    });
  };

  if (addrLoading) return <View style={styles.container}><ActivityIndicator color={C.primary} style={{ marginTop: 60 }} /></View>;

  const selectedAddr = addresses?.find(a => a.id === selectedAddressId) ?? (addresses?.find(a => a.isDefault) ?? addresses?.[0]);
  if (!selectedAddressId && selectedAddr) setSelectedAddressId(selectedAddr.id);

  const maxContentWidth = isTablet ? Math.min(width * 0.6, 600) : width;
  const horizontalPad = isTablet ? (width - maxContentWidth) / 2 : 0;

  return (
    <KeyboardAvoidingView
      style={[styles.container, horizontalPad ? { paddingHorizontal: horizontalPad } : undefined]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      <ScrollView contentContainerStyle={{ paddingBottom: 120, padding: 16 }} showsVerticalScrollIndicator={false}>
        {/* Address selection */}
        <Text style={styles.sectionTitle}>Delivery Address</Text>
        {(addresses ?? []).map(addr => (
          <Pressable key={addr.id} onPress={() => setSelectedAddressId(addr.id)} style={[styles.addrCard, selectedAddressId === addr.id && styles.addrCardSelected]}>
            <View style={styles.addrRadio}>
              {selectedAddressId === addr.id ? (
                <View style={styles.radioFilled} />
              ) : null}
            </View>
            <View style={styles.addrInfo}>
              <Text style={styles.addrName}>{addr.fullName}</Text>
              <Text style={styles.addrText}>{addr.addressLine1}, {addr.city}, {addr.country}</Text>
              <Text style={styles.addrText}>{addr.phone}</Text>
            </View>
          </Pressable>
        ))}

        <Pressable onPress={() => setShowAddAddress(!showAddAddress)} style={styles.addAddrBtn}>
          <Feather name="plus" size={16} color={C.primary} />
          <Text style={styles.addAddrText}>Add New Address</Text>
        </Pressable>

        {showAddAddress && (
          <View style={styles.addrForm}>
            <TextInput style={styles.input} placeholder="Full Name *" placeholderTextColor={C.textMuted} value={addrFullName} onChangeText={setAddrFullName} />
            <TextInput style={styles.input} placeholder="Phone *" placeholderTextColor={C.textMuted} value={addrPhone} onChangeText={setAddrPhone} keyboardType="phone-pad" />
            <TextInput style={styles.input} placeholder="Address Line 1 *" placeholderTextColor={C.textMuted} value={addrLine1} onChangeText={setAddrLine1} />
            <TextInput style={styles.input} placeholder="City *" placeholderTextColor={C.textMuted} value={addrCity} onChangeText={setAddrCity} />
            <TextInput style={styles.input} placeholder="Country (e.g. PK)" placeholderTextColor={C.textMuted} value={addrCountry} onChangeText={setAddrCountry} autoCapitalize="characters" maxLength={2} />
            <Pressable onPress={handleSaveAddress} style={styles.saveAddrBtn} disabled={addAddress.isPending}>
              <Text style={styles.saveAddrText}>{addAddress.isPending ? 'Saving...' : 'Save Address'}</Text>
            </Pressable>
          </View>
        )}

        {/* Payment method */}
        <Text style={[styles.sectionTitle, { marginTop: 24 }]}>Payment Method</Text>
        {paymentMethods.map(pm => {
          const info = PAYMENT_METHODS_MAP[pm] ?? { label: pm.toUpperCase(), icon: 'credit-card' as const };
          return (
            <Pressable key={pm} onPress={() => setSelectedPayment(pm)} style={[styles.paymentCard, selectedPayment === pm && styles.paymentCardSelected]}>
              <View style={styles.addrRadio}>
                {selectedPayment === pm ? <View style={styles.radioFilled} /> : null}
              </View>
              <Feather name={info.icon} size={20} color={selectedPayment === pm ? C.primary : C.textSecondary} />
              <Text style={[styles.paymentLabel, selectedPayment === pm && { color: C.primary }]}>{info.label}</Text>
            </Pressable>
          );
        })}

        {/* Notes */}
        <Text style={[styles.sectionTitle, { marginTop: 24 }]}>Order Notes (optional)</Text>
        <TextInput style={[styles.input, { height: 80, textAlignVertical: 'top' }]} placeholder="Any special instructions..." placeholderTextColor={C.textMuted} value={notes} onChangeText={setNotes} multiline />

        {/* Summary */}
        <View style={styles.summaryCard}>
          <SummaryRow label="Subtotal" value={formatPrice(subtotal, currency)} />
          {discountAmt > 0 && <SummaryRow label="Discount" value={`-${formatPrice(discountAmt, currency)}`} valueStyle={{ color: C.success }} />}
          <SummaryRow label="Shipping" value={shippingCost === 0 ? 'FREE' : formatPrice(shippingCost, currency)} valueStyle={shippingCost === 0 ? { color: C.success } : {}} />
          <View style={styles.divider} />
          <SummaryRow label="Total" value={formatPrice(total, currency)} bold />
        </View>
      </ScrollView>

      {/* Place order button */}
      <View style={[styles.bottomBar, { paddingBottom: isWeb ? 34 : insets.bottom + 8 }]}>
        <Pressable onPress={handlePlaceOrder} style={[styles.placeBtn, createOrder.isPending && { opacity: 0.7 }]} disabled={createOrder.isPending}>
          {createOrder.isPending ? (
            <ActivityIndicator color={C.white} />
          ) : (
            <>
              <Text style={styles.placeBtnText}>Place Order</Text>
              <Text style={styles.placeBtnAmount}>{formatPrice(total, currency)}</Text>
            </>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

type SummaryRowProps = { label: string; value: string; valueStyle?: object; bold?: boolean };
function SummaryRow({ label, value, valueStyle = {}, bold = false }: SummaryRowProps) {
  return (
    <View style={styles.summaryRow}>
      <Text style={[styles.summaryLabel, bold && { color: C.text, fontFamily: 'Inter_700Bold', fontSize: 15 }]}>{label}</Text>
      <Text style={[styles.summaryValue, bold && { color: C.text, fontFamily: 'Inter_700Bold', fontSize: 15 }, valueStyle]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  sectionTitle: { color: C.text, fontSize: 16, fontFamily: 'Inter_700Bold', marginBottom: 12 },
  addrCard: { flexDirection: 'row', gap: 12, backgroundColor: C.bgCard, borderRadius: 12, padding: 14, marginBottom: 8, borderWidth: 1.5, borderColor: C.border, alignItems: 'flex-start' },
  addrCardSelected: { borderColor: C.primary },
  addrRadio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: C.primary, justifyContent: 'center', alignItems: 'center', marginTop: 2 },
  radioFilled: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.primary },
  addrInfo: { flex: 1 },
  addrName: { color: C.text, fontSize: 14, fontFamily: 'Inter_600SemiBold', marginBottom: 2 },
  addrText: { color: C.textSecondary, fontSize: 13, fontFamily: 'Inter_400Regular' },
  addAddrBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 },
  addAddrText: { color: C.primary, fontSize: 14, fontFamily: 'Inter_500Medium' },
  addrForm: { backgroundColor: C.bgCard, borderRadius: 14, padding: 16, gap: 10, marginBottom: 12, borderWidth: 1, borderColor: C.border },
  input: { backgroundColor: C.bgElevated, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, color: C.text, fontSize: 14, fontFamily: 'Inter_400Regular', borderWidth: 1, borderColor: C.border },
  saveAddrBtn: { backgroundColor: C.primary, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  saveAddrText: { color: C.white, fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  paymentCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.bgCard, borderRadius: 12, padding: 14, marginBottom: 8, borderWidth: 1.5, borderColor: C.border },
  paymentCardSelected: { borderColor: C.primary },
  paymentLabel: { color: C.text, fontSize: 15, fontFamily: 'Inter_500Medium' },
  summaryCard: { backgroundColor: C.bgCard, borderRadius: 14, padding: 16, gap: 8, borderWidth: 1, borderColor: C.border, marginTop: 12 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryLabel: { color: C.textSecondary, fontSize: 14, fontFamily: 'Inter_400Regular' },
  summaryValue: { color: C.text, fontSize: 14, fontFamily: 'Inter_500Medium' },
  divider: { height: 1, backgroundColor: C.border },
  bottomBar: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.border },
  placeBtn: { backgroundColor: C.primary, borderRadius: 14, height: 52, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20 },
  placeBtnText: { color: C.white, fontSize: 17, fontFamily: 'Inter_700Bold' },
  placeBtnAmount: { color: C.white, fontSize: 15, fontFamily: 'Inter_600SemiBold' },
});
