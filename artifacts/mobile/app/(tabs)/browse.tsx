import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TextInput, Pressable, ScrollView, Platform, RefreshControl, ActivityIndicator, useWindowDimensions, Image } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useListProducts, useListCategories, useGetWishlist, useAddToWishlist, useRemoveFromWishlist, getGetWishlistQueryKey, ListProductsSortBy } from '@workspace/api-client-react';
import type { ListProductsCurrency } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { ProductCard } from '@/components/ProductCard';
import { SkeletonCard } from '@/components/SkeletonCard';
import { EmptyState } from '@/components/EmptyState';
import { C, TAB_BAR_HEIGHT, WEB_TOP_INSET } from '@/constants/colors';
import { ms, sp } from '@/utils/scale';
import { useGeo } from '@/context/GeoContext';
import { useAuth } from '@/context/AuthContext';
import type { ProductCard as ProductCardType } from '@workspace/api-client-react';

const SORTS = [
  { key: '', label: 'Relevant' },
  { key: 'newest', label: 'New' },
  { key: 'price_asc', label: 'Price ↑' },
  { key: 'price_desc', label: 'Price ↓' },
  { key: 'popularity', label: 'Best' },
  { key: 'discount', label: 'Deals' },
];

export default function BrowseScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const topPad = isWeb ? WEB_TOP_INSET : insets.top;
  const numColumns = width >= 768 ? 3 : 2;
  const { currency } = useGeo();
  const { isAuthenticated } = useAuth();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ sort?: string; category?: string }>();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<number | null>(params.category ? parseInt(params.category) : null);
  const [selectedSort, setSelectedSort] = useState(params.sort ?? '');
  const [chipImgErrors, setChipImgErrors] = useState<Set<number>>(new Set());
  const [page, setPage] = useState(1);
  const [accProducts, setAccProducts] = useState<ProductCardType[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const filterRef = useRef({ search, selectedCategory, selectedSort });

  const { data: categories } = useListCategories();
  const { data: wishlistData } = useGetWishlist({ query: { enabled: isAuthenticated } });
  const wishlistIds = new Set((wishlistData ?? []).map(p => p.id));
  const addWish = useAddToWishlist();
  const removeWish = useRemoveFromWishlist();

  const filterChanged = filterRef.current.search !== search || filterRef.current.selectedCategory !== selectedCategory || filterRef.current.selectedSort !== selectedSort;

  const { data, isLoading, isFetching } = useListProducts({
    page,
    limit: 20,
    search: search || undefined,
    category: selectedCategory ?? undefined,
    sortBy: (selectedSort || undefined) as ListProductsSortBy | undefined,
    currency: currency as ListProductsCurrency,
  });

  useEffect(() => {
    if (!data) return;
    if (page === 1 || filterChanged) {
      setAccProducts(data.items);
      filterRef.current = { search, selectedCategory, selectedSort };
    } else {
      setAccProducts(prev => {
        const ids = new Set(prev.map(p => p.id));
        const newItems = data.items.filter(p => !ids.has(p.id));
        return [...prev, ...newItems];
      });
    }
  }, [data]);

  const resetFilters = (newSearch: string, newCat: number | null, newSort: string) => {
    filterRef.current = { search: newSearch, selectedCategory: newCat, selectedSort: newSort };
    setPage(1);
    setAccProducts([]);
  };

  const handleSearch = (text: string) => {
    setSearch(text);
    resetFilters(text, selectedCategory, selectedSort);
  };

  const handleCategorySelect = (id: number | null) => {
    setSelectedCategory(id);
    resetFilters(search, id, selectedSort);
  };

  const handleSort = (key: string) => {
    setSelectedSort(key);
    resetFilters(search, selectedCategory, key);
  };

  const handleLoadMore = () => {
    if (data && page < data.totalPages && !isFetching) {
      setPage(p => p + 1);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    resetFilters(search, selectedCategory, selectedSort);
    setRefreshing(false);
  };

  const toggleWish = (productId: number) => {
    if (!isAuthenticated) { router.push('/auth/login'); return; }
    if (wishlistIds.has(productId)) {
      removeWish.mutate({ productId }, { onSuccess: () => qc.invalidateQueries({ queryKey: getGetWishlistQueryKey() }) });
    } else {
      addWish.mutate({ data: { productId } }, { onSuccess: () => qc.invalidateQueries({ queryKey: getGetWishlistQueryKey() }) });
    }
  };

  const displayItems = accProducts.length > 0 ? accProducts : (data?.items ?? []);

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.searchRow}>
        <View style={styles.searchBar}>
          <Feather name="search" size={18} color={C.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder={t('browse.searchPlaceholder')}
            placeholderTextColor={C.textMuted}
            value={search}
            onChangeText={handleSearch}
            returnKeyType="search"
          />
          {search.length > 0 && (
            <Pressable onPress={() => handleSearch('')} hitSlop={8}>
              <Feather name="x" size={16} color={C.textMuted} />
            </Pressable>
          )}
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
        {SORTS.map(s => (
          <Pressable key={s.key} onPress={() => handleSort(s.key)} style={[styles.chip, selectedSort === s.key && styles.chipActive]}>
            <Text style={[styles.chipText, selectedSort === s.key && styles.chipTextActive]}>{s.label}</Text>
          </Pressable>
        ))}
        <View style={{ width: 1, height: 24, backgroundColor: C.border, marginHorizontal: 4, alignSelf: 'center' }} />
        <Pressable onPress={() => handleCategorySelect(null)} style={[styles.chip, selectedCategory === null && styles.chipActive]}>
          <Text style={[styles.chipText, selectedCategory === null && styles.chipTextActive]}>All</Text>
        </Pressable>
        {(categories ?? []).filter(c => c.isVisible).map(cat => {
          const showChipImg = !!cat.iconUrl && !chipImgErrors.has(cat.id);
          return (
            <Pressable key={cat.id} onPress={() => handleCategorySelect(cat.id)} style={[styles.chip, selectedCategory === cat.id && styles.chipActive, showChipImg ? styles.chipWithIcon : {}]}>
              {showChipImg ? (
                <Image
                  source={{ uri: cat.iconUrl! }}
                  style={styles.chipIcon}
                  resizeMode="cover"
                  onError={() => setChipImgErrors(prev => new Set(prev).add(cat.id))}
                />
              ) : null}
              <Text style={[styles.chipText, selectedCategory === cat.id && styles.chipTextActive]}>{cat.name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {isLoading && displayItems.length === 0 ? (
        <View style={styles.grid}>
          {[1, 2, 3, 4].map(i => <SkeletonCard key={i} />)}
        </View>
      ) : displayItems.length === 0 ? (
        <EmptyState icon="search" title={t('browse.noResults')} subtitle={t('browse.noResultsSubtitle')} />
      ) : (
        <FlatList
          data={displayItems}
          keyExtractor={item => String(item.id)}
          numColumns={numColumns}
          key={numColumns}
          contentContainerStyle={[styles.flatContent, { paddingBottom: TAB_BAR_HEIGHT + 16 }]}
          columnWrapperStyle={styles.row}
          showsVerticalScrollIndicator={false}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.3}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.primary} />}
          ListFooterComponent={isFetching && page > 1 ? <ActivityIndicator color={C.primary} style={{ paddingVertical: 20 }} /> : null}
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
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  searchRow: { paddingHorizontal: ms(16), paddingBottom: ms(12) },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.bgCard, borderRadius: ms(12), paddingHorizontal: ms(14), height: ms(44), gap: ms(10), borderWidth: 1, borderColor: C.border },
  searchInput: { flex: 1, color: C.text, fontSize: sp(15), fontFamily: 'Inter_400Regular' },
  filterScroll: { paddingHorizontal: ms(16), gap: ms(8), paddingBottom: ms(12) },
  chip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: ms(14), paddingVertical: ms(7), borderRadius: ms(20), backgroundColor: C.bgCard, borderWidth: 1, borderColor: C.border },
  chipWithIcon: { paddingLeft: ms(6) },
  chipActive: { backgroundColor: C.primary, borderColor: C.primary },
  chipText: { color: C.textSecondary, fontSize: sp(13), fontFamily: 'Inter_500Medium' },
  chipTextActive: { color: C.white },
  chipIcon: { width: ms(20), height: ms(20), borderRadius: ms(10), marginRight: ms(5) },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: ms(12), paddingHorizontal: ms(16) },
  flatContent: { paddingHorizontal: ms(16), paddingTop: ms(4) },
  row: { gap: ms(12), marginBottom: ms(12) },
});
