import React from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Platform, Alert, ActivityIndicator } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGetCustomerProfile } from '@workspace/api-client-react';
import { EmptyState } from '@/components/EmptyState';
import { C, TAB_BAR_HEIGHT, WEB_TOP_INSET } from '@/constants/colors';
import { useAuth } from '@/context/AuthContext';
import { useTranslation } from 'react-i18next';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const isWeb = Platform.OS === 'web';
  const topPad = isWeb ? WEB_TOP_INSET : insets.top;
  const { isAuthenticated, logout, user } = useAuth();

  const { data: profile, isLoading } = useGetCustomerProfile({ query: { enabled: isAuthenticated } });

  const handleLogout = () => {
    Alert.alert(t('auth.signOut'), t('profile.signOutConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('auth.signOut'), style: 'destructive', onPress: () => logout() },
    ]);
  };

  if (!isAuthenticated) {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.header}>
          <Text style={styles.title}>{t('profile.title')}</Text>
        </View>
        <EmptyState icon="user" title={t('profile.signInTitle')} subtitle={t('profile.signInSubtitle')} actionLabel={t('auth.signIn')} onAction={() => router.push('/auth/login')} />
        <View style={styles.bottomLinks}>
          <Pressable onPress={() => router.push('/auth/register')} style={styles.linkBtn}>
            <Text style={styles.linkText}>{t('profile.createAccount')}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const displayName = profile?.name ?? user?.name ?? 'Customer';
  const displayEmail = profile?.email ?? user?.email ?? '';

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('profile.title')}</Text>
        <Pressable onPress={handleLogout}>
          <Feather name="log-out" size={20} color={C.textSecondary} />
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: TAB_BAR_HEIGHT + 24 }}>
        {/* Avatar */}
        <View style={styles.avatarSection}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{displayName.charAt(0).toUpperCase()}</Text>
          </View>
          <Text style={styles.name}>{displayName}</Text>
          <Text style={styles.email}>{displayEmail}</Text>
        </View>

        {/* Menu items */}
        <View style={styles.section}>
          <MenuItem icon="package" label={t('profile.orders')} onPress={() => router.push('/orders')} />
          <MenuItem icon="heart" label={t('profile.wishlist')} onPress={() => router.push('/wishlist')} />
          <MenuItem icon="map-pin" label={t('profile.addresses')} onPress={() => router.push('/addresses')} />
        </View>

        <View style={styles.section}>
          <MenuItem icon="help-circle" label={t('profile.helpSupport')} onPress={() => {}} />
          <MenuItem icon="info" label={t('profile.about')} onPress={() => {}} />
        </View>

        <View style={[styles.section, { marginBottom: 0 }]}>
          <Pressable onPress={handleLogout} style={styles.logoutBtn}>
            <Feather name="log-out" size={18} color={C.error} />
            <Text style={styles.logoutText}>{t('auth.signOut')}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

function MenuItem({ icon, label, onPress }: { icon: keyof typeof Feather.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.menuItem, pressed && { opacity: 0.7 }]}>
      <View style={styles.menuIcon}>
        <Feather name={icon} size={18} color={C.primary} />
      </View>
      <Text style={styles.menuLabel}>{label}</Text>
      <Feather name="chevron-right" size={16} color={C.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 16 },
  title: { color: C.text, fontSize: 22, fontFamily: 'Inter_700Bold' },
  avatarSection: { alignItems: 'center', paddingVertical: 24, paddingHorizontal: 16 },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: C.primary, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  avatarText: { color: C.white, fontSize: 32, fontFamily: 'Inter_700Bold' },
  name: { color: C.text, fontSize: 20, fontFamily: 'Inter_700Bold', marginBottom: 4 },
  email: { color: C.textSecondary, fontSize: 14, fontFamily: 'Inter_400Regular' },
  section: { marginHorizontal: 16, marginBottom: 12, backgroundColor: C.bgCard, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: C.border },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, gap: 12, borderBottomWidth: 1, borderBottomColor: C.border },
  menuIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.bgElevated, justifyContent: 'center', alignItems: 'center' },
  menuLabel: { flex: 1, color: C.text, fontSize: 15, fontFamily: 'Inter_500Medium' },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14 },
  logoutText: { color: C.error, fontSize: 15, fontFamily: 'Inter_600SemiBold' },
  bottomLinks: { paddingHorizontal: 16, paddingBottom: TAB_BAR_HEIGHT + 16, alignItems: 'center' },
  linkBtn: { marginTop: 12 },
  linkText: { color: C.primary, fontSize: 15, fontFamily: 'Inter_500Medium' },
});
