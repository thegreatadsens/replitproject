import React from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Image, ActivityIndicator, Alert } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useGetCustomerOrder, useCancelOrder } from '@workspace/api-client-react';
import { useTranslation } from 'react-i18next';
import { C, formatPrice } from '@/constants/colors';
import { useGeo } from '@/context/GeoContext';
import type { OrderTimelineEvent } from '@workspace/api-client-react';

const STATUS_COLORS: Record<string, string> = {
  pending: C.warning,
  confirmed: C.info,
  processing: C.info,
  shipped: C.primary,
  delivered: C.success,
  cancelled: C.error,
};

export default function OrderDetailScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const orderId = parseInt(id ?? '0');
  const { currency } = useGeo();

  const { data: order, isLoading } = useGetCustomerOrder(orderId, { query: { enabled: orderId > 0 } });
  const cancelOrder = useCancelOrder();

  const handleCancel = () => {
    Alert.alert(t('orders.cancelOrder'), t('orders.cancelConfirm'), [
      { text: t('orders.cancelKeep'), style: 'cancel' },
      { text: t('orders.cancelOrder'), style: 'destructive', onPress: () => {
        cancelOrder.mutate({ id: orderId }, {
          onSuccess: () => Alert.alert(t('orders.cancelled'), t('orders.cancelledMsg')),
          onError: () => Alert.alert(t('common.error'), t('orders.cancelError')),
        });
      }},
    ]);
  };

  if (isLoading) {
    return <View style={styles.container}><ActivityIndicator color={C.primary} style={{ marginTop: 60 }} /></View>;
  }

  if (!order) {
    return <View style={styles.container}><Text style={{ color: C.textMuted, textAlign: 'center', marginTop: 60 }}>{t('orders.notFound')}</Text></View>;
  }

  const statusColor = STATUS_COLORS[order.status] ?? C.textMuted;
  const date = new Date(order.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
  const canCancel = ['pending', 'confirmed'].includes(order.status);

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      {/* Header */}
      <View style={styles.headerCard}>
        <View style={styles.headerRow}>
          <Text style={styles.orderId}>Order #{order.id}</Text>
          <View style={[styles.statusBadge, { backgroundColor: statusColor + '22' }]}>
            <Text style={[styles.statusText, { color: statusColor }]}>{order.statusLabel}</Text>
          </View>
        </View>
        <Text style={styles.date}>{date}</Text>
        {order.trackingNumber && (
          <View style={styles.trackingRow}>
            <Feather name="truck" size={14} color={C.success} />
            <Text style={styles.trackingText}>Tracking: {order.trackingNumber}</Text>
          </View>
        )}
      </View>

      {/* Timeline */}
      {order.timeline.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('orders.orderStatus')}</Text>
          <View style={styles.timeline}>
            {order.timeline.map((event, i) => (
              <TimelineItem key={i} event={event} isLast={i === order.timeline.length - 1} />
            ))}
          </View>
        </View>
      )}

      {/* Items */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('orders.items')}</Text>
        {order.items.map(item => (
          <Pressable key={item.id} onPress={() => router.push(`/product/${item.productId}`)} style={styles.orderItem}>
            {item.imageUrl ? (
              <Image source={{ uri: item.imageUrl }} style={styles.itemImage} resizeMode="cover" />
            ) : (
              <View style={[styles.itemImage, { backgroundColor: C.bgElevated, justifyContent: 'center', alignItems: 'center' }]}>
                <Feather name="image" size={18} color={C.textMuted} />
              </View>
            )}
            <View style={styles.itemInfo}>
              <Text style={styles.itemTitle} numberOfLines={2}>{item.title}</Text>
              {item.variantLabel && <Text style={styles.itemVariant}>{item.variantLabel}</Text>}
              <View style={styles.itemPriceRow}>
                <Text style={styles.itemPrice}>{formatPrice(item.price, currency)}</Text>
                <Text style={styles.itemQty}>x{item.quantity}</Text>
              </View>
            </View>
          </Pressable>
        ))}
      </View>

      {/* Price summary */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('orders.summary')}</Text>
        <View style={styles.summaryCard}>
          <SummaryRow label={t('orders.subtotal')} value={formatPrice(order.subtotal, currency)} />
          {order.discountAmount > 0 && <SummaryRow label={t('orders.discount')} value={`-${formatPrice(order.discountAmount, currency)}`} valueStyle={{ color: C.success }} />}
          <SummaryRow label={t('orders.shipping')} value={order.shippingCost === 0 ? t('orders.free') : formatPrice(order.shippingCost, currency)} valueStyle={order.shippingCost === 0 ? { color: C.success } : {}} />
          <View style={styles.divider} />
          <SummaryRow label={t('orders.total')} value={formatPrice(order.total, currency)} bold />
          <SummaryRow label={t('orders.payment')} value={order.paymentMethod.toUpperCase()} />
        </View>
      </View>

      {/* Address */}
      {order.address && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('orders.deliveryAddress')}</Text>
          <View style={styles.addressCard}>
            <Text style={styles.addressName}>{order.address.fullName}</Text>
            <Text style={styles.addressText}>{order.address.addressLine1}</Text>
            {order.address.addressLine2 && <Text style={styles.addressText}>{order.address.addressLine2}</Text>}
            <Text style={styles.addressText}>{order.address.city}{order.address.state ? `, ${order.address.state}` : ''}, {order.address.country}</Text>
            <Text style={styles.addressText}>{order.address.phone}</Text>
          </View>
        </View>
      )}

      {canCancel && (
        <Pressable onPress={handleCancel} style={styles.cancelBtn}>
          <Text style={styles.cancelText}>{t('orders.cancelOrder')}</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

function TimelineItem({ event, isLast }: { event: OrderTimelineEvent; isLast: boolean }) {
  return (
    <View style={styles.timelineItem}>
      <View style={styles.timelineLeft}>
        <View style={[styles.timelineDot, event.completed && styles.timelineDotActive]} />
        {!isLast && <View style={[styles.timelineLine, event.completed && styles.timelineLineActive]} />}
      </View>
      <View style={styles.timelineContent}>
        <Text style={[styles.timelineLabel, event.completed && { color: C.text }]}>{event.label}</Text>
        {event.timestamp && <Text style={styles.timelineTime}>{new Date(event.timestamp).toLocaleDateString()}</Text>}
      </View>
    </View>
  );
}

function SummaryRow({ label, value, valueStyle = {}, bold = false }: { label: string; value: string; valueStyle?: object; bold?: boolean }) {
  return (
    <View style={styles.summaryRow}>
      <Text style={[styles.summaryLabel, bold && { color: C.text, fontFamily: 'Inter_700Bold' }]}>{label}</Text>
      <Text style={[styles.summaryValue, bold && { color: C.text, fontFamily: 'Inter_700Bold', fontSize: 16 }, valueStyle]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  headerCard: { margin: 16, backgroundColor: C.bgCard, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: C.border },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  orderId: { color: C.text, fontSize: 17, fontFamily: 'Inter_700Bold' },
  statusBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  statusText: { fontSize: 13, fontFamily: 'Inter_600SemiBold' },
  date: { color: C.textMuted, fontSize: 13, fontFamily: 'Inter_400Regular', marginBottom: 8 },
  trackingRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  trackingText: { color: C.success, fontSize: 13, fontFamily: 'Inter_500Medium' },
  section: { marginHorizontal: 16, marginBottom: 16 },
  sectionTitle: { color: C.text, fontSize: 15, fontFamily: 'Inter_700Bold', marginBottom: 10 },
  timeline: { backgroundColor: C.bgCard, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: C.border },
  timelineItem: { flexDirection: 'row', gap: 12, marginBottom: 4 },
  timelineLeft: { alignItems: 'center', width: 20 },
  timelineDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: C.border, marginTop: 2 },
  timelineDotActive: { backgroundColor: C.primary },
  timelineLine: { width: 2, flex: 1, backgroundColor: C.border, marginTop: 4, marginBottom: -4 },
  timelineLineActive: { backgroundColor: C.primary + '50' },
  timelineContent: { flex: 1, paddingBottom: 16 },
  timelineLabel: { color: C.textMuted, fontSize: 14, fontFamily: 'Inter_500Medium' },
  timelineTime: { color: C.textMuted, fontSize: 12, fontFamily: 'Inter_400Regular', marginTop: 2 },
  orderItem: { flexDirection: 'row', gap: 12, backgroundColor: C.bgCard, borderRadius: 12, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: C.border },
  itemImage: { width: 64, height: 64, borderRadius: 8 },
  itemInfo: { flex: 1, gap: 4 },
  itemTitle: { color: C.text, fontSize: 14, fontFamily: 'Inter_500Medium' },
  itemVariant: { color: C.textMuted, fontSize: 12, fontFamily: 'Inter_400Regular' },
  itemPriceRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  itemPrice: { color: C.primary, fontSize: 14, fontFamily: 'Inter_700Bold' },
  itemQty: { color: C.textMuted, fontSize: 13, fontFamily: 'Inter_400Regular' },
  summaryCard: { backgroundColor: C.bgCard, borderRadius: 14, padding: 16, gap: 8, borderWidth: 1, borderColor: C.border },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryLabel: { color: C.textSecondary, fontSize: 14, fontFamily: 'Inter_400Regular' },
  summaryValue: { color: C.text, fontSize: 14, fontFamily: 'Inter_500Medium' },
  divider: { height: 1, backgroundColor: C.border },
  addressCard: { backgroundColor: C.bgCard, borderRadius: 14, padding: 16, gap: 4, borderWidth: 1, borderColor: C.border },
  addressName: { color: C.text, fontSize: 15, fontFamily: 'Inter_600SemiBold', marginBottom: 4 },
  addressText: { color: C.textSecondary, fontSize: 13, fontFamily: 'Inter_400Regular' },
  cancelBtn: { marginHorizontal: 16, marginBottom: 8, borderRadius: 14, paddingVertical: 14, alignItems: 'center', borderWidth: 1.5, borderColor: C.error },
  cancelText: { color: C.error, fontSize: 15, fontFamily: 'Inter_600SemiBold' },
});
