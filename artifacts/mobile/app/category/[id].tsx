import React, { useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, Platform } from 'react-native';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useListProducts, useListCategories, useGetWishlist, useAddToWishlist, useRemoveFromWishlist, getGetWishlistQueryKey } from '@workspace/api-client-react';
import type { ListProductsCurrency } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { ProductCard } from '@/components/ProductCard';
import { SkeletonCard } from '@/components/SkeletonCard';
import { EmptyState } from '@/components/EmptyState';
import { C } from '@/constants/colors';
import { useGeo } from '@/context/GeoContext';
import { useAuth } from '@/context/AuthContext';

export default function CategoryScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const categoryId = parseInt(id ?? '0');
  const { currency } = useGeo();
  const { isAuthenticated } = useAuth();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);

  const { data: categories } = useListCategories();
  const category = categories?.find(c => c.id === categoryId);

  const { data, isLoading, isFetching } = useListProducts({ category: categoryId, page, limit: 20, currency: currency as ListProductsCurrency });
  const { data: wishlistData } = useGetWishlist({ query: { enabled: isAuthenticated } });
  const wishlistIds = new Set((wishlistData ?? []).map(p => p.id));
  const addWish = useAddToWishlist();
  const removeWish = useRemoveFromWishlist();

  const toggleWish = (productId: number) => {
    if (!isAuthenticated) { router.push('/auth/login'); return; }
    if (wishlistIds.has(productId)) {
      removeWish.mutate({ productId }, { onSuccess: () => qc.invalidateQueries({ queryKey: getGetWishlistQueryKey() }) });
    } else {
      addWish.mutate({ data: { productId } }, { onSuccess: () => qc.invalidateQueries({ queryKey: getGetWishlistQueryKey() }) });
    }
  };

  const items = data?.items ?? [];

  return (
    <>
      <Stack.Screen options={{ headerTitle: category?.name ?? t('categories.title') }} />
      <View style={styles.container}>
        {isLoading ? (
          <View style={styles.grid}>
            {[1, 2, 3, 4].map(i => <SkeletonCard key={i} />)}
          </View>
        ) : items.length === 0 ? (
          <EmptyState icon="package" title={t('categories.noProducts')} subtitle={t('categories.noProductsSubtitle')} />
        ) : (
          <FlatList
            data={items}
            keyExtractor={item => String(item.id)}
            numColumns={2}
            contentContainerStyle={styles.flatContent}
            columnWrapperStyle={styles.row}
            showsVerticalScrollIndicator={false}
            onEndReached={() => { if (data && page < data.totalPages && !isFetching) setPage(p => p + 1); }}
            onEndReachedThreshold={0.3}
            ListFooterComponent={isFetching ? <ActivityIndicator color={C.primary} style={{ padding: 20 }} /> : null}
            initialNumToRender={8}
            maxToRenderPerBatch={10}
            windowSize={21}
            removeClippedSubviews={true}
            renderItem={({ item }) => (
              <ProductCard
                product={item}
                currency={currency}
                isWishlisted={wishlistIds.has(item.id)}
                onPress={() => router.push(`/product/${item.id}`)}
                onWishlistToggle={() => toggleWish(item.id)}
              />
            )}
          />
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, padding: 16 },
  flatContent: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 },
  row: { gap: 12, marginBottom: 12 },
});
