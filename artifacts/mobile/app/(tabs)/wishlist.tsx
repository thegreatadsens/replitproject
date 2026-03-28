import React from 'react';
import { View, Text, StyleSheet, FlatList, Platform } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useGetWishlist, useRemoveFromWishlist, getGetWishlistQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { ProductCard } from '@/components/ProductCard';
import { SkeletonCard } from '@/components/SkeletonCard';
import { EmptyState } from '@/components/EmptyState';
import { C, TAB_BAR_HEIGHT, WEB_TOP_INSET } from '@/constants/colors';
import { useGeo } from '@/context/GeoContext';
import { useAuth } from '@/context/AuthContext';

export default function WishlistScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const topPad = isWeb ? WEB_TOP_INSET : insets.top;
  const { currency } = useGeo();
  const { isAuthenticated } = useAuth();
  const qc = useQueryClient();
  const removeWish = useRemoveFromWishlist();

  const { data, isLoading, refetch } = useGetWishlist({ query: { enabled: isAuthenticated } });

  const handleRemove = (productId: number) => {
    removeWish.mutate({ productId }, { onSuccess: () => qc.invalidateQueries({ queryKey: getGetWishlistQueryKey() }) });
  };

  if (!isAuthenticated) {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.header}>
          <Text style={styles.title}>{t('wishlist.title')}</Text>
        </View>
        <EmptyState icon="heart" title={t('wishlist.signInToView')} subtitle={t('wishlist.signInSubtitle')} actionLabel={t('auth.signIn')} onAction={() => router.push('/auth/login')} />
      </View>
    );
  }

  const items = data ?? [];

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('wishlist.title')}</Text>
        {items.length > 0 && <Text style={styles.count}>{t('wishlist.itemCount', { count: items.length })}</Text>}
      </View>

      {isLoading ? (
        <View style={styles.grid}>
          {[1, 2, 3, 4].map(i => <SkeletonCard key={i} />)}
        </View>
      ) : items.length === 0 ? (
        <EmptyState icon="heart" title={t('wishlist.empty')} subtitle={t('wishlist.emptySubtitle')} actionLabel={t('wishlist.browseProducts')} onAction={() => router.push('/browse')} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={item => String(item.id)}
          numColumns={2}
          contentContainerStyle={[styles.flatContent, { paddingBottom: TAB_BAR_HEIGHT + 16 }]}
          columnWrapperStyle={styles.row}
          showsVerticalScrollIndicator={false}
          initialNumToRender={8}
          maxToRenderPerBatch={10}
          windowSize={21}
          removeClippedSubviews={true}
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              currency={currency}
              isWishlisted={true}
              onPress={() => router.push(`/product/${item.id}`)}
              onWishlistToggle={() => handleRemove(item.id)}
            />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12 },
  title: { color: C.text, fontSize: 22, fontFamily: 'Inter_700Bold' },
  count: { color: C.textMuted, fontSize: 14, fontFamily: 'Inter_400Regular' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 16 },
  flatContent: { paddingHorizontal: 16, paddingTop: 4 },
  row: { gap: 12, marginBottom: 12 },
});
