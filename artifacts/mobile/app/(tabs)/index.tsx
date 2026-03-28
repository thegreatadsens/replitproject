import React from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, RefreshControl, Platform, Image } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  useGetRemoteConfig, useListProducts, useListCategories,
  useGetWishlist, useAddToWishlist, useRemoveFromWishlist, getGetWishlistQueryKey,
} from '@workspace/api-client-react';
import type { AppSection, ListProductsParams, ListProductsSection, ListProductsSortBy, ListProductsCurrency } from '@workspace/api-client-react';
import { BannerCarousel } from '@/components/BannerCarousel';
import { ProductCard } from '@/components/ProductCard';
import { SkeletonCard, SkeletonBanner } from '@/components/SkeletonCard';
import { C, TAB_BAR_HEIGHT, WEB_TOP_INSET } from '@/constants/colors';
import { useGeo } from '@/context/GeoContext';
import { useAuth } from '@/context/AuthContext';
import { ms, sp } from '@/utils/scale';

const CARD_GAP = ms(12);

function SectionRow({ section }: { section: AppSection }) {
  const { t } = useTranslation();
  const { currency } = useGeo();
  const { isAuthenticated } = useAuth();
  const qc = useQueryClient();
  const { data: wishlistData } = useGetWishlist({ query: { enabled: isAuthenticated } });
  const wishlistIds = new Set((wishlistData ?? []).map(p => p.id));
  const addWish = useAddToWishlist();
  const removeWish = useRemoveFromWishlist();

  const sectionMap: Record<string, Partial<ListProductsParams>> = {
    flash_sale: { sortBy: 'discount' as ListProductsSortBy, onSale: true },
    new_arrivals: { section: 'new_arrivals' as ListProductsSection, sortBy: 'newest' as ListProductsSortBy },
    best_sellers: { section: 'best_sellers' as ListProductsSection, sortBy: 'popularity' as ListProductsSortBy },
    trending: { section: 'trending' as ListProductsSection, sortBy: 'popularity' as ListProductsSortBy },
    featured: { section: 'featured' as ListProductsSection, featured: true },
  };
  const sortMap: Record<string, string> = {
    flash_sale: 'discount', new_arrivals: 'newest', best_sellers: 'popularity', trending: 'popularity', featured: '',
  };

  const queryParams = sectionMap[section.key] ?? { sortBy: 'newest' as ListProductsSortBy };
  const { data, isLoading } = useListProducts({ limit: section.productLimit, currency: currency as ListProductsCurrency, ...queryParams });

  const toggleWish = (productId: number) => {
    if (!isAuthenticated) { router.push('/auth/login'); return; }
    if (wishlistIds.has(productId)) {
      removeWish.mutate({ productId }, { onSuccess: () => qc.invalidateQueries({ queryKey: getGetWishlistQueryKey() }) });
    } else {
      addWish.mutate({ data: { productId } }, { onSuccess: () => qc.invalidateQueries({ queryKey: getGetWishlistQueryKey() }) });
    }
  };

  if (isLoading) {
    return (
      <View>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleSkel} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizScroll}>
          {[1, 2, 3].map(i => (
            <View key={i} style={{ width: 160, marginRight: CARD_GAP }}>
              <SkeletonCard />
            </View>
          ))}
        </ScrollView>
      </View>
    );
  }

  const items = data?.items ?? [];
  if (items.length === 0) return null;

  return (
    <View>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{section.label}</Text>
        <Pressable onPress={() => router.push({ pathname: '/browse', params: { sort: sortMap[section.key] ?? '' } })}>
          <Text style={styles.seeAll}>{t('common.seeAll')}</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizScroll}>
        {items.map(product => (
          <View key={product.id} style={{ width: 160, marginRight: CARD_GAP }}>
            <ProductCard
              product={product}
              currency={currency}
              isWishlisted={wishlistIds.has(product.id)}
              onPress={() => router.push(`/product/${product.id}`)}
              onWishlistToggle={() => toggleWish(product.id)}
            />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function CategoryRow() {
  const { t } = useTranslation();
  const { data: categories, isLoading } = useListCategories();
  const [imgErrors, setImgErrors] = React.useState<Set<number>>(new Set());

  const visibleCats = (categories ?? []).filter(c => c.isVisible).slice(0, 10);

  return (
    <View style={styles.categorySection}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{t('home.categories')}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: ms(16), gap: ms(12) }}>
        {visibleCats.map(cat => {
          const bg = cat.color ? cat.color + '22' : C.bgCard;
          const border = cat.color ? cat.color + '44' : C.border;
          const letter = (cat.name || '?').charAt(0).toUpperCase();
          const showImage = !!cat.iconUrl && !imgErrors.has(cat.id);
          return (
            <Pressable key={cat.id} onPress={() => router.push(`/category/${cat.id}`)} style={styles.catItem}>
              <View style={[styles.catIcon, { backgroundColor: bg, borderColor: border }]}>
                {showImage ? (
                  <Image
                    source={{ uri: cat.iconUrl! }}
                    style={styles.catImage}
                    resizeMode="cover"
                    onError={() => setImgErrors(prev => new Set(prev).add(cat.id))}
                  />
                ) : (
                  <Text style={[styles.catInitial, { color: cat.color ?? C.primary }]}>{letter}</Text>
                )}
              </View>
              <Text style={styles.catName} numberOfLines={2}>{cat.name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

export default function HomeScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const topPad = isWeb ? WEB_TOP_INSET : insets.top;
  const bottomPad = TAB_BAR_HEIGHT;
  const [refreshing, setRefreshing] = React.useState(false);
  const qc = useQueryClient();

  const { data: config, isLoading: configLoading, refetch: refetchConfig } = useGetRemoteConfig({
    query: { refetchInterval: 60000 },
  });

  const onRefresh = async () => {
    setRefreshing(true);
    await refetchConfig();
    qc.invalidateQueries();
    setRefreshing(false);
  };

  const visibleSections = (config?.sections ?? [])
    .filter(s => s.isVisible)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.storeName}>{config?.store?.name ?? 'MobiShop'}</Text>
          <Text style={styles.tagline}>{config?.store?.tagline ?? t('home.tagline')}</Text>
        </View>
        <Pressable onPress={() => router.push('/browse')} style={styles.searchBtn}>
          <Feather name="search" size={22} color={C.text} />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: bottomPad + 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.primary} />}
      >
        {/* Banners */}
        {configLoading ? <SkeletonBanner /> : <BannerCarousel banners={config?.banners ?? []} />}

        {/* Categories */}
        <CategoryRow />

        {/* Sections from remote config */}
        {visibleSections.map(section => (
          <View key={section.key} style={styles.sectionWrap}>
            <SectionRow section={section} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: ms(16), paddingBottom: ms(12) },
  storeName: { color: C.text, fontSize: sp(22), fontFamily: 'Inter_700Bold' },
  tagline: { color: C.textSecondary, fontSize: sp(12), fontFamily: 'Inter_400Regular', marginTop: ms(1) },
  searchBtn: { width: ms(40), height: ms(40), borderRadius: ms(20), backgroundColor: C.bgElevated, justifyContent: 'center', alignItems: 'center' },
  categorySection: { marginTop: ms(20) },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: ms(16), marginBottom: ms(12) },
  sectionTitle: { color: C.text, fontSize: sp(17), fontFamily: 'Inter_700Bold' },
  sectionTitleSkel: { height: ms(17), width: ms(120), backgroundColor: C.bgElevated, borderRadius: ms(4) },
  seeAll: { color: C.primary, fontSize: sp(13), fontFamily: 'Inter_500Medium' },
  horizScroll: { paddingHorizontal: ms(16) },
  sectionWrap: { marginTop: ms(24) },
  catItem: { alignItems: 'center', gap: ms(7), width: ms(70) },
  catIcon: { width: ms(62), height: ms(62), borderRadius: ms(18), backgroundColor: C.bgCard, justifyContent: 'center', alignItems: 'center', borderWidth: 1.5, borderColor: C.border, overflow: 'hidden' },
  catImage: { width: ms(62), height: ms(62), borderRadius: ms(18) },
  catInitial: { fontSize: sp(22), fontFamily: 'Inter_700Bold' },
  catName: { color: C.textSecondary, fontSize: sp(11), fontFamily: 'Inter_500Medium', textAlign: 'center', lineHeight: sp(14) },
});
