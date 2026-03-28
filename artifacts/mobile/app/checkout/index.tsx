import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, ActivityIndicator, Alert, Platform, KeyboardAvoidingView, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { useGetCustomerAddresses, useAddCustomerAddress, useCreateOrder, getGetCartQueryKey, customFetch } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { C, formatPrice } from '@/constants/colors';
import { useGeo } from '@/context/GeoContext';
import { useCart } from '@/context/CartContext';
import type { Address } from '@workspace/api-client-react';

interface BankDetails { bankName?: string; accountTitle?: string; accountNumber?: string; iban?: string; swiftCode?: string; branch?: string; }

const PAYMENT_METHODS_MAP: Record<string, { label: string; icon: keyof typeof Feather.glyphMap }> = {
  jazzcash:     { label: 'JazzCash',          icon: 'smartphone' },
  easypaisa:    { label: 'Easypaisa',          icon: 'smartphone' },
  stripe:       { label: 'Card (Stripe)',       icon: 'credit-card' },
  paypal:       { label: 'PayPal',              icon: 'globe' },
  cod:          { label: 'Cash on Delivery',    icon: 'dollar-sign' },
  bank_transfer:{ label: 'Bank Transfer',       icon: 'briefcase' },
};

type StripeCheckoutResult = { sessionId: string; url: string };
type PaypalCreateResult = { paypalOrderId: string; approvalUrl: string };
type PaypalCaptureResult = { captured: boolean; transactionId: string | null };
type JazzResult = { formToken: string };
type EasypaisaResult = { formToken: string };

const API_BASE = `https://${process.env.EXPO_PUBLIC_DOMAIN ?? ''}`;
const CALLBACK_URL = `${API_BASE}/api/payments/callback`;

export default function CheckoutScreen() {
  const { t } = useTranslation();
  const { couponCode = '', discount = '0', shipping: shippingParam = '0' } = useLocalSearchParams<{ couponCode?: string; discount?: string; shipping?: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const isTablet = width >= 768;
  const { currency, paymentMethods } = useGeo();
  const { cart } = useCart();
  const qc = useQueryClient();

  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<string>(paymentMethods[0] ?? 'cod');
  const [notes, setNotes] = useState('');
  const [showAddAddress, setShowAddAddress] = useState(false);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [bankDetails, setBankDetails] = useState<BankDetails | null>(null);

  useEffect(() => {
    customFetch<{ bankDetails?: BankDetails }>('/api/app/config').then(cfg => {
      if (cfg?.bankDetails && Object.keys(cfg.bankDetails).length > 0) setBankDetails(cfg.bankDetails);
    }).catch(() => {});
  }, []);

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
  // Cart prices are already in the user's display currency (server-side conversion)
  const totalInCurrency = parseFloat(total.toFixed(2));

  const handleSaveAddress = () => {
    if (!addrFullName.trim() || !addrPhone.trim() || !addrLine1.trim() || !addrCity.trim()) {
      Alert.alert(t('common.error'), t('checkout.fullNameRequired'));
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

  // ── Helpers ────────────────────────────────────────────────────────────────

  const placeOrderAfterPayment = (paymentRef: string, paymentMethod: string): Promise<void> => {
    return new Promise((resolve, reject) => {
      createOrder.mutate({
        data: {
          addressId: selectedAddressId!,
          paymentMethod,
          couponCode: couponCode || null,
          notes: `${notes ? notes + ' | ' : ''}PayRef:${paymentRef}`,
        }
      }, {
        onSuccess: (order) => {
          qc.invalidateQueries({ queryKey: getGetCartQueryKey() });
          Alert.alert(t('checkout.paymentSuccessful'), t('checkout.orderConfirmedMsg', { id: order.id }), [
            { text: t('checkout.viewOrder'), onPress: () => router.replace(`/orders/${order.id}`) },
          ]);
          resolve();
        },
        onError: (err: { data?: unknown }) => {
          const d = err?.data as { error?: string } | undefined;
          reject(new Error(d?.error ?? 'Failed to create order'));
        },
      });
    });
  };

  const placeOrderDirectly = (): Promise<void> => {
    return new Promise((resolve, reject) => {
      createOrder.mutate({
        data: {
          addressId: selectedAddressId!,
          paymentMethod: selectedPayment,
          couponCode: couponCode || null,
          notes: notes || null,
        }
      }, {
        onSuccess: (order) => {
          qc.invalidateQueries({ queryKey: getGetCartQueryKey() });
          if (selectedPayment === 'bank_transfer' && bankDetails) {
            const bd = bankDetails;
            const lines = [
              `Order #${order.id} placed! Please transfer the payment to:`,
              '',
              bd.bankName ? `Bank: ${bd.bankName}` : '',
              bd.accountTitle ? `Account: ${bd.accountTitle}` : '',
              bd.accountNumber ? `Number: ${bd.accountNumber}` : '',
              bd.iban ? `IBAN: ${bd.iban}` : '',
              bd.swiftCode ? `SWIFT: ${bd.swiftCode}` : '',
              bd.branch ? `Branch: ${bd.branch}` : '',
            ].filter(Boolean).join('\n');
            Alert.alert(t('checkout.bankTransferDetails'), lines, [
              { text: t('checkout.viewOrder'), onPress: () => router.replace(`/orders/${order.id}`) },
            ]);
          } else {
            Alert.alert(t('checkout.orderPlaced'), t('checkout.orderPlacedMsg', { id: order.id }), [
              { text: t('checkout.viewOrder'), onPress: () => router.replace(`/orders/${order.id}`) },
            ]);
          }
          resolve();
        },
        onError: (err: { data?: unknown }) => {
          const d = err?.data as { error?: string } | undefined;
          reject(new Error(d?.error ?? 'Failed to place order'));
        },
      });
    });
  };

  // ── Stripe ─────────────────────────────────────────────────────────────────

  const handleStripePayment = async () => {
    const result = await customFetch<StripeCheckoutResult>('/api/payments/stripe/checkout', {
      method: 'POST',
      body: JSON.stringify({
        amount: totalInCurrency,
        currency,
        successUrl: `${CALLBACK_URL}?method=stripe&status=success`,
        cancelUrl: `${CALLBACK_URL}?status=cancelled`,
      }),
    });
    if (!result?.url) throw new Error('Stripe checkout URL not received');

    const browserResult = await WebBrowser.openAuthSessionAsync(result.url, CALLBACK_URL);
    if (browserResult.type !== 'success') throw new Error('Payment cancelled');

    // Verify payment then create order
    const verify = await customFetch<{ paid: boolean; sessionId: string }>(
      `/api/payments/stripe/verify/${result.sessionId}`
    );
    if (!verify?.paid) throw new Error('Stripe payment not confirmed');
    await placeOrderAfterPayment(result.sessionId, 'stripe');
  };

  // ── PayPal ─────────────────────────────────────────────────────────────────

  const handlePaypalPayment = async () => {
    const ppResult = await customFetch<PaypalCreateResult>('/api/payments/paypal/create', {
      method: 'POST',
      body: JSON.stringify({
        amount: totalInCurrency,
        currency,
        returnUrl: `${CALLBACK_URL}?method=paypal&status=success`,
        cancelUrl: `${CALLBACK_URL}?status=cancelled`,
      }),
    });
    if (!ppResult?.approvalUrl) throw new Error('PayPal approval URL not received');

    const browserResult = await WebBrowser.openAuthSessionAsync(ppResult.approvalUrl, CALLBACK_URL);
    if (browserResult.type !== 'success') throw new Error('PayPal payment cancelled');

    // Capture the payment
    const capture = await customFetch<PaypalCaptureResult>('/api/payments/paypal/capture', {
      method: 'POST',
      body: JSON.stringify({ paypalOrderId: ppResult.paypalOrderId }),
    });
    if (!capture?.captured) throw new Error('PayPal capture failed');
    await placeOrderAfterPayment(capture.transactionId ?? ppResult.paypalOrderId, 'paypal');
  };

  // ── JazzCash ───────────────────────────────────────────────────────────────

  const handleJazzcashPayment = async () => {
    const tempRef = Date.now();
    const jzResult = await customFetch<JazzResult>('/api/payments/jazzcash', {
      method: 'POST',
      body: JSON.stringify({
        amount: total, // always PKR for JazzCash
        orderId: tempRef,
        returnUrl: `${CALLBACK_URL}?method=jazzcash&status=success`,
      }),
    });
    if (!jzResult?.formToken) throw new Error('JazzCash configuration error');

    // Server returns a one-time token — open the server-rendered form page
    const formPageUrl = `${API_BASE}/api/payments/jazzcash/form?token=${jzResult.formToken}`;
    const browserResult = await WebBrowser.openAuthSessionAsync(formPageUrl, CALLBACK_URL);
    if (browserResult.type !== 'success') throw new Error('JazzCash payment cancelled');

    await placeOrderAfterPayment(`JC${tempRef}`, 'jazzcash');
  };

  // ── Easypaisa ──────────────────────────────────────────────────────────────

  const handleEasypaisaPayment = async () => {
    const tempRef = Date.now();
    const epResult = await customFetch<EasypaisaResult>('/api/payments/easypaisa', {
      method: 'POST',
      body: JSON.stringify({
        amount: total, // always PKR for Easypaisa
        orderId: tempRef,
        returnUrl: `${CALLBACK_URL}?method=easypaisa&status=success`,
      }),
    });
    if (!epResult?.formToken) throw new Error('Easypaisa configuration error');

    // Server returns a one-time token — open the server-rendered form page
    const formPageUrl = `${API_BASE}/api/payments/easypaisa/form?token=${epResult.formToken}`;
    const browserResult = await WebBrowser.openAuthSessionAsync(formPageUrl, CALLBACK_URL);
    if (browserResult.type !== 'success') throw new Error('Easypaisa payment cancelled');

    await placeOrderAfterPayment(`EP${tempRef}`, 'easypaisa');
  };

  // ── Main handler ───────────────────────────────────────────────────────────

  const handlePlaceOrder = async () => {
    if (!selectedAddressId) { Alert.alert(t('common.error'), t('checkout.selectDeliveryAddress')); return; }
    if (!cart?.items?.length) { Alert.alert(t('common.error'), t('checkout.cartEmpty')); return; }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    setIsProcessingPayment(true);

    try {
      if (selectedPayment === 'cod' || selectedPayment === 'bank_transfer') {
        await placeOrderDirectly();
        return;
      }
      if (selectedPayment === 'stripe') {
        await handleStripePayment();
      } else if (selectedPayment === 'paypal') {
        await handlePaypalPayment();
      } else if (selectedPayment === 'jazzcash') {
        await handleJazzcashPayment();
      } else if (selectedPayment === 'easypaisa') {
        await handleEasypaisaPayment();
      } else {
        await placeOrderDirectly();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Payment failed';
      if (msg !== 'Payment cancelled' && msg !== 'PayPal payment cancelled' &&
          msg !== 'JazzCash payment cancelled' && msg !== 'Easypaisa payment cancelled') {
        Alert.alert('Payment Failed', msg);
      }
    } finally {
      setIsProcessingPayment(false);
    }
  };

  if (addrLoading) return <View style={styles.container}><ActivityIndicator color={C.primary} style={{ marginTop: 60 }} /></View>;

  const selectedAddr = addresses?.find(a => a.id === selectedAddressId) ?? (addresses?.find(a => a.isDefault) ?? addresses?.[0]);
  if (!selectedAddressId && selectedAddr) setSelectedAddressId(selectedAddr.id);

  const maxContentWidth = isTablet ? Math.min(width * 0.6, 600) : width;
  const horizontalPad = isTablet ? (width - maxContentWidth) / 2 : 0;
  const isBusy = isProcessingPayment || createOrder.isPending;

  return (
    <KeyboardAvoidingView
      style={[styles.container, horizontalPad ? { paddingHorizontal: horizontalPad } : undefined]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      <ScrollView contentContainerStyle={{ paddingBottom: 120, padding: 16 }} showsVerticalScrollIndicator={false}>
        {/* Address selection */}
        <Text style={styles.sectionTitle}>{t('checkout.deliveryAddress')}</Text>
        {(addresses ?? []).map(addr => (
          <Pressable key={addr.id} onPress={() => setSelectedAddressId(addr.id)} style={[styles.addrCard, selectedAddressId === addr.id && styles.addrCardSelected]}>
            <View style={styles.addrRadio}>
              {selectedAddressId === addr.id ? <View style={styles.radioFilled} /> : null}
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
          <Text style={styles.addAddrText}>{t('checkout.addNewAddress')}</Text>
        </Pressable>

        {showAddAddress && (
          <View style={styles.addrForm}>
            <TextInput style={styles.input} placeholder={t('checkout.addrFullName')} placeholderTextColor={C.textMuted} value={addrFullName} onChangeText={setAddrFullName} />
            <TextInput style={styles.input} placeholder={t('checkout.addrPhone')} placeholderTextColor={C.textMuted} value={addrPhone} onChangeText={setAddrPhone} keyboardType="phone-pad" />
            <TextInput style={styles.input} placeholder={t('checkout.addrLine1')} placeholderTextColor={C.textMuted} value={addrLine1} onChangeText={setAddrLine1} />
            <TextInput style={styles.input} placeholder={t('checkout.addrCity')} placeholderTextColor={C.textMuted} value={addrCity} onChangeText={setAddrCity} />
            <TextInput style={styles.input} placeholder={t('checkout.addrCountry')} placeholderTextColor={C.textMuted} value={addrCountry} onChangeText={setAddrCountry} autoCapitalize="characters" maxLength={2} />
            <Pressable onPress={handleSaveAddress} style={styles.saveAddrBtn} disabled={addAddress.isPending}>
              <Text style={styles.saveAddrText}>{addAddress.isPending ? t('checkout.saving') : t('checkout.saveAddress')}</Text>
            </Pressable>
          </View>
        )}

        {/* Payment method */}
        <Text style={[styles.sectionTitle, { marginTop: 24 }]}>{t('checkout.paymentMethod')}</Text>
        {paymentMethods.map(pm => {
          const info = PAYMENT_METHODS_MAP[pm] ?? { label: pm.toUpperCase(), icon: 'credit-card' as const };
          return (
            <Pressable key={pm} onPress={() => setSelectedPayment(pm)} style={[styles.paymentCard, selectedPayment === pm && styles.paymentCardSelected]}>
              <View style={styles.addrRadio}>
                {selectedPayment === pm ? <View style={styles.radioFilled} /> : null}
              </View>
              <Feather name={info.icon} size={20} color={selectedPayment === pm ? C.primary : C.textSecondary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.paymentLabel, selectedPayment === pm && { color: C.primary }]}>{info.label}</Text>
                {pm === 'cod' && <Text style={styles.paymentSub}>Pay when your order arrives</Text>}
                {pm === 'bank_transfer' && <Text style={styles.paymentSub}>Bank details shown after order</Text>}
                {pm === 'stripe' && <Text style={styles.paymentSub}>Visa, Mastercard, AMEX</Text>}
                {pm === 'paypal' && <Text style={styles.paymentSub}>Pay with your PayPal account</Text>}
                {pm === 'jazzcash' && <Text style={styles.paymentSub}>JazzCash mobile wallet</Text>}
                {pm === 'easypaisa' && <Text style={styles.paymentSub}>Easypaisa mobile wallet</Text>}
              </View>
            </Pressable>
          );
        })}

        {/* Notes */}
        <Text style={[styles.sectionTitle, { marginTop: 24 }]}>{t('checkout.orderNotes')}</Text>
        <TextInput style={[styles.input, { height: 80, textAlignVertical: 'top' }]} placeholder={t('checkout.notesPlaceholder')} placeholderTextColor={C.textMuted} value={notes} onChangeText={setNotes} multiline />

        {/* Summary */}
        <View style={styles.summaryCard}>
          <SummaryRow label={t('checkout.subtotal')} value={formatPrice(subtotal, currency)} />
          {discountAmt > 0 && <SummaryRow label={t('checkout.discount')} value={`-${formatPrice(discountAmt, currency)}`} valueStyle={{ color: C.success }} />}
          <SummaryRow label={t('checkout.shipping')} value={shippingCost === 0 ? t('checkout.free') : formatPrice(shippingCost, currency)} valueStyle={shippingCost === 0 ? { color: C.success } : {}} />
          <View style={styles.divider} />
          <SummaryRow label={t('checkout.total')} value={formatPrice(total, currency)} bold />
        </View>
      </ScrollView>

      {/* Place order button */}
      <View style={[styles.bottomBar, { paddingBottom: isWeb ? 34 : insets.bottom + 8 }]}>
        <Pressable onPress={() => { void handlePlaceOrder(); }} style={[styles.placeBtn, isBusy && { opacity: 0.7 }]} disabled={isBusy}>
          {isBusy ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <ActivityIndicator color={C.white} size="small" />
              <Text style={styles.placeBtnText}>{t('checkout.processing')}</Text>
            </View>
          ) : (
            <>
              <Text style={styles.placeBtnText}>
                {selectedPayment === 'cod' ? t('checkout.placeOrder') :
                 selectedPayment === 'bank_transfer' ? t('checkout.placeOrder') :
                 t('checkout.payWith', { method: PAYMENT_METHODS_MAP[selectedPayment]?.label ?? selectedPayment })}
              </Text>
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
  paymentSub: { color: C.textMuted, fontSize: 12, fontFamily: 'Inter_400Regular', marginTop: 2 },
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
