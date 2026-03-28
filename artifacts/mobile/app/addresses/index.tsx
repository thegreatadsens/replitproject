import React, { useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, Alert, ActivityIndicator } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useGetCustomerAddresses, useDeleteCustomerAddress, getGetCustomerAddressesQueryKey } from '@workspace/api-client-react';
import type { Address } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '@/constants/colors';
import { ms, sp } from '@/utils/scale';
import { useAuth } from '@/context/AuthContext';
import { EmptyState } from '@/components/EmptyState';

export default function AddressesScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { isAuthenticated } = useAuth();
  const qc = useQueryClient();
  const { data: addresses, isLoading, refetch } = useGetCustomerAddresses({ query: { enabled: isAuthenticated } });
  const deleteAddress = useDeleteCustomerAddress();
  const [deleting, setDeleting] = useState<number | null>(null);

  useFocusEffect(React.useCallback(() => { void refetch(); }, [refetch]));

  const handleDelete = (id: number) => {
    Alert.alert(t('address.removeAddress'), t('address.removeConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.remove'), style: 'destructive',
        onPress: async () => {
          setDeleting(id);
          try {
            await deleteAddress.mutateAsync({ id });
            await qc.invalidateQueries({ queryKey: getGetCustomerAddressesQueryKey() });
          } finally {
            setDeleting(null);
          }
        },
      },
    ]);
  };

  const renderItem = ({ item }: { item: Address }) => (
    <View style={[styles.card, item.isDefault && styles.cardDefault]}>
      <View style={styles.cardRow}>
        <View style={styles.cardLeft}>
          {item.isDefault && (
            <View style={styles.defaultBadge}>
              <Text style={styles.defaultBadgeText}>{t('address.default')}</Text>
            </View>
          )}
          <Text style={styles.name}>{item.fullName}</Text>
          <Text style={styles.phone}>{item.phone}</Text>
          <Text style={styles.line}>{item.addressLine1}</Text>
          {item.addressLine2 ? <Text style={styles.line}>{item.addressLine2}</Text> : null}
          <Text style={styles.line}>{[item.city, item.state, item.postalCode].filter(Boolean).join(', ')}</Text>
          <Text style={styles.line}>{item.country}</Text>
          {item.label ? <Text style={styles.label}>{item.label}</Text> : null}
        </View>
        <View style={styles.cardActions}>
          <Pressable
            style={styles.actionBtn}
            onPress={() => router.push({ pathname: '/addresses/form', params: { id: String(item.id) } })}
          >
            <Feather name="edit-2" size={ms(16)} color={C.primary} />
          </Pressable>
          <Pressable
            style={[styles.actionBtn, styles.deleteBtn]}
            onPress={() => handleDelete(item.id)}
            disabled={deleting === item.id}
          >
            {deleting === item.id
              ? <ActivityIndicator size="small" color={C.error} />
              : <Feather name="trash-2" size={ms(16)} color={C.error} />}
          </Pressable>
        </View>
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={ms(22)} color={C.text} />
        </Pressable>
        <Text style={styles.title}>{t('address.myAddresses')}</Text>
        <Pressable
          style={styles.addBtn}
          onPress={() => router.push('/addresses/form')}
        >
          <Feather name="plus" size={ms(20)} color={C.primary} />
        </Pressable>
      </View>

      {isLoading ? (
        <ActivityIndicator color={C.primary} style={{ marginTop: 60 }} />
      ) : !addresses?.length ? (
        <EmptyState
          icon="map-pin"
          title={t('address.noAddresses')}
          subtitle={t('address.noAddressesSubtitle')}
          actionLabel={t('address.addAddress')}
          onAction={() => router.push('/addresses/form')}
        />
      ) : (
        <FlatList
          data={addresses}
          keyExtractor={item => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={{ padding: ms(16), gap: ms(12), paddingBottom: insets.bottom + ms(24) }}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: ms(16), paddingBottom: ms(12), gap: ms(12) },
  backBtn: { width: ms(36), height: ms(36), borderRadius: ms(18), backgroundColor: C.bgElevated, justifyContent: 'center', alignItems: 'center' },
  title: { flex: 1, fontSize: sp(18), fontFamily: 'Inter_700Bold', color: C.text },
  addBtn: { width: ms(36), height: ms(36), borderRadius: ms(18), backgroundColor: C.primary + '20', justifyContent: 'center', alignItems: 'center' },
  card: { backgroundColor: C.bgCard, borderRadius: ms(12), padding: ms(16), borderWidth: 1, borderColor: C.border },
  cardDefault: { borderColor: C.primary + '60', backgroundColor: C.primary + '08' },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', gap: ms(12) },
  cardLeft: { flex: 1 },
  defaultBadge: { alignSelf: 'flex-start', backgroundColor: C.primary + '20', borderRadius: ms(4), paddingHorizontal: ms(8), paddingVertical: ms(2), marginBottom: ms(6) },
  defaultBadgeText: { color: C.primary, fontSize: sp(10), fontFamily: 'Inter_600SemiBold' },
  name: { color: C.text, fontSize: sp(15), fontFamily: 'Inter_600SemiBold', marginBottom: ms(2) },
  phone: { color: C.textSecondary, fontSize: sp(13), fontFamily: 'Inter_400Regular', marginBottom: ms(4) },
  line: { color: C.textSecondary, fontSize: sp(13), fontFamily: 'Inter_400Regular', lineHeight: sp(19) },
  label: { color: C.primary, fontSize: sp(12), fontFamily: 'Inter_500Medium', marginTop: ms(6) },
  cardActions: { gap: ms(8), alignItems: 'flex-end' },
  actionBtn: { width: ms(32), height: ms(32), borderRadius: ms(8), backgroundColor: C.bgElevated, justifyContent: 'center', alignItems: 'center' },
  deleteBtn: { backgroundColor: C.error + '15' },
});
