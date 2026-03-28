import React from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, ActivityIndicator, Platform } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useListCustomerOrders } from '@workspace/api-client-react';
import { EmptyState } from '@/components/EmptyState';
import { useTranslation } from 'react-i18next';
import { C, formatPrice } from '@/constants/colors';
import { useGeo } from '@/context/GeoContext';
import { useAuth } from '@/context/AuthContext';
import type { CustomerOrder } from '@workspace/api-client-react';

const STATUS_COLORS: Record<string, string> = {
  pending: C.warning,
  confirmed: C.info,
  processing: C.info,
  shipped: C.primary,
  delivered: C.success,
  cancelled: C.error,
};

export default function OrdersScreen() {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const { currency } = useGeo();
  const { data, isLoading } = useListCustomerOrders({ limit: 50 }, { query: { enabled: isAuthenticated } });

  if (!isAuthenticated) {
    return (
      <View style={styles.container}>
        <EmptyState icon="package" title={t('orders.signInToView')} actionLabel={t('auth.signIn')} onAction={() => router.push('/auth/login')} />
      </View>
    );
  }

  if (isLoading) {
    return <View style={styles.container}><ActivityIndicator color={C.primary} style={{ marginTop: 60 }} /></View>;
  }

  const orders = data?.items ?? [];

  return (
    <View style={styles.container}>
      {orders.length === 0 ? (
        <EmptyState icon="package" title={t('orders.empty')} subtitle={t('orders.emptySubtitle')} actionLabel={t('common.browse')} onAction={() => router.push('/')} />
      ) : (
        <FlatList
          data={orders}
          keyExtractor={item => String(item.id)}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          showsVerticalScrollIndicator={false}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={11}
          removeClippedSubviews={true}
          renderItem={({ item }) => <OrderCard order={item} currency={currency} />}
        />
      )}
    </View>
  );
}

function OrderCard({ order, currency }: { order: CustomerOrder; currency: string }) {
  const statusColor = STATUS_COLORS[order.status] ?? C.textMuted;
  const date = new Date(order.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

  return (
    <Pressable onPress={() => router.push(`/orders/${order.id}`)} style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}>
      <View style={styles.cardHeader}>
        <Text style={styles.orderId}>Order #{order.id}</Text>
        <View style={[styles.statusBadge, { backgroundColor: statusColor + '22' }]}>
          <Text style={[styles.statusText, { color: statusColor }]}>{order.statusLabel}</Text>
        </View>
      </View>
      <Text style={styles.date}>{date}</Text>
      <View style={styles.itemsPreview}>
        {order.items.slice(0, 2).map(item => (
          <Text key={item.id} style={styles.itemTitle} numberOfLines={1}>{item.title} x{item.quantity}</Text>
        ))}
        {order.items.length > 2 && <Text style={styles.moreItems}>+{order.items.length - 2} more</Text>}
      </View>
      <View style={styles.cardFooter}>
        <Text style={styles.total}>{formatPrice(order.total, currency)}</Text>
        <Feather name="chevron-right" size={16} color={C.textMuted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  card: { backgroundColor: C.bgCard, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: C.border },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  orderId: { color: C.text, fontSize: 15, fontFamily: 'Inter_600SemiBold' },
  statusBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  statusText: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  date: { color: C.textMuted, fontSize: 12, fontFamily: 'Inter_400Regular', marginBottom: 10 },
  itemsPreview: { gap: 2, marginBottom: 10 },
  itemTitle: { color: C.textSecondary, fontSize: 13, fontFamily: 'Inter_400Regular' },
  moreItems: { color: C.textMuted, fontSize: 12, fontFamily: 'Inter_400Regular' },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  total: { color: C.primary, fontSize: 16, fontFamily: 'Inter_700Bold' },
});
