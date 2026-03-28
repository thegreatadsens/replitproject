import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator, Switch, Alert } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  useGetCustomerAddresses, useAddCustomerAddress, customFetch,
  getGetCustomerAddressesQueryKey,
} from '@workspace/api-client-react';
import type { Address, AddressRequest } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '@/constants/colors';
import { ms, sp } from '@/utils/scale';
import { useAuth } from '@/context/AuthContext';
import { TextInput } from 'react-native';

interface FormState {
  fullName: string;
  phone: string;
  label: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  isDefault: boolean;
}

const EMPTY_FORM: FormState = {
  fullName: '', phone: '', label: '', addressLine1: '', addressLine2: '',
  city: '', state: '', country: '', postalCode: '', isDefault: false,
};

function Field({
  label, value, onChange, placeholder, required, keyboardType, multiline,
}: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; required?: boolean;
  keyboardType?: 'default' | 'phone-pad' | 'numeric';
  multiline?: boolean;
}) {
  return (
    <View style={fStyles.field}>
      <Text style={fStyles.label}>{label}{required ? ' *' : ''}</Text>
      <TextInput
        style={[fStyles.input, multiline && fStyles.inputMulti]}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder ?? ''}
        placeholderTextColor={C.textSecondary + '80'}
        keyboardType={keyboardType ?? 'default'}
        multiline={multiline}
        numberOfLines={multiline ? 2 : 1}
        autoCapitalize={keyboardType === 'phone-pad' ? 'none' : 'words'}
      />
    </View>
  );
}

const fStyles = StyleSheet.create({
  field: { marginBottom: ms(16) },
  label: { color: C.textSecondary, fontSize: sp(12), fontFamily: 'Inter_500Medium', marginBottom: ms(6) },
  input: {
    backgroundColor: C.bgElevated, borderRadius: ms(10), paddingHorizontal: ms(14), paddingVertical: ms(12),
    color: C.text, fontSize: sp(14), fontFamily: 'Inter_400Regular', borderWidth: 1, borderColor: C.border,
  },
  inputMulti: { height: ms(60), textAlignVertical: 'top' },
});

export default function AddressFormScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEditing = !!id;
  const qc = useQueryClient();
  const { isAuthenticated } = useAuth();

  const { data: addresses } = useGetCustomerAddresses({ query: { enabled: isAuthenticated && isEditing } });
  const addAddress = useAddCustomerAddress();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);

  useEffect(() => {
    if (isEditing && addresses) {
      const found = (addresses as Address[]).find(a => String(a.id) === id);
      if (found) {
        setForm({
          fullName: found.fullName ?? '',
          phone: found.phone ?? '',
          label: found.label ?? '',
          addressLine1: found.addressLine1 ?? '',
          addressLine2: found.addressLine2 ?? '',
          city: found.city ?? '',
          state: found.state ?? '',
          country: found.country ?? '',
          postalCode: found.postalCode ?? '',
          isDefault: found.isDefault ?? false,
        });
      }
    }
  }, [isEditing, addresses, id]);

  const set = (key: keyof FormState) => (val: string | boolean) =>
    setForm(p => ({ ...p, [key]: val }));

  const handleSave = async () => {
    if (!form.fullName.trim() || !form.phone.trim() || !form.addressLine1.trim() || !form.city.trim() || !form.country.trim()) {
      Alert.alert(t('common.error'), t('address.missingFields'));
      return;
    }
    setSaving(true);
    try {
      const body: AddressRequest = {
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        label: form.label.trim() || undefined,
        addressLine1: form.addressLine1.trim(),
        addressLine2: form.addressLine2.trim() || undefined,
        city: form.city.trim(),
        state: form.state.trim() || undefined,
        country: form.country.trim(),
        postalCode: form.postalCode.trim() || undefined,
        isDefault: form.isDefault,
      };

      if (isEditing) {
        await customFetch(`/api/auth/addresses/${id}`, { method: 'PUT', body: JSON.stringify(body) });
      } else {
        await addAddress.mutateAsync({ data: body });
      }
      await qc.invalidateQueries({ queryKey: getGetCustomerAddressesQueryKey() });
      router.back();
    } catch (e) {
      Alert.alert(t('common.error'), t('address.failedSave'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={ms(22)} color={C.text} />
        </Pressable>
        <Text style={styles.title}>{isEditing ? t('address.editAddress') : t('address.addAddress')}</Text>
        <View style={{ width: ms(36) }} />
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: ms(16), paddingBottom: insets.bottom + ms(100) }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Field label={t('address.fullName')} value={form.fullName} onChange={set('fullName')} placeholder={t('address.fullNamePlaceholder')} required />
        <Field label={t('address.phone')} value={form.phone} onChange={set('phone')} placeholder={t('address.phonePlaceholder')} keyboardType="phone-pad" required />
        <Field label={t('address.label')} value={form.label} onChange={set('label')} placeholder={t('address.labelPlaceholder')} />
        <Field label={t('address.addressLine1')} value={form.addressLine1} onChange={set('addressLine1')} placeholder={t('address.line1Placeholder')} required multiline />
        <Field label={t('address.addressLine2')} value={form.addressLine2} onChange={set('addressLine2')} placeholder={t('address.line2Placeholder')} />
        <View style={{ flexDirection: 'row', gap: ms(12) }}>
          <View style={{ flex: 1 }}>
            <Field label={t('address.city')} value={form.city} onChange={set('city')} placeholder={t('address.cityPlaceholder')} required />
          </View>
          <View style={{ flex: 1 }}>
            <Field label={t('address.state')} value={form.state} onChange={set('state')} placeholder={t('address.statePlaceholder')} />
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: ms(12) }}>
          <View style={{ flex: 1 }}>
            <Field label={t('address.country')} value={form.country} onChange={set('country')} placeholder={t('address.countryPlaceholder')} required />
          </View>
          <View style={{ flex: 1 }}>
            <Field label={t('address.postalCode')} value={form.postalCode} onChange={set('postalCode')} placeholder={t('address.postalPlaceholder')} keyboardType="numeric" />
          </View>
        </View>

        <View style={styles.defaultRow}>
          <View>
            <Text style={styles.defaultLabel}>{t('address.setDefault')}</Text>
            <Text style={styles.defaultSub}>{t('address.setDefaultSub')}</Text>
          </View>
          <Switch
            value={form.isDefault}
            onValueChange={v => set('isDefault')(v)}
            trackColor={{ false: C.border, true: C.primary }}
            thumbColor="white"
          />
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + ms(12) }]}>
        <Pressable
          style={[styles.saveBtn, saving && { opacity: 0.7 }]}
          onPress={handleSave}
          disabled={saving}
        >
          {saving
            ? <ActivityIndicator color="white" />
            : <Text style={styles.saveBtnText}>{isEditing ? t('address.updateAddress') : t('address.saveAddress')}</Text>}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: ms(16), paddingBottom: ms(12), gap: ms(12) },
  backBtn: { width: ms(36), height: ms(36), borderRadius: ms(18), backgroundColor: C.bgElevated, justifyContent: 'center', alignItems: 'center' },
  title: { flex: 1, fontSize: sp(18), fontFamily: 'Inter_700Bold', color: C.text },
  defaultRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: C.bgCard, borderRadius: ms(12), padding: ms(16), borderWidth: 1, borderColor: C.border },
  defaultLabel: { color: C.text, fontSize: sp(14), fontFamily: 'Inter_500Medium' },
  defaultSub: { color: C.textSecondary, fontSize: sp(12), fontFamily: 'Inter_400Regular', marginTop: ms(2) },
  footer: { paddingHorizontal: ms(16), paddingTop: ms(12), borderTopWidth: 1, borderColor: C.border, backgroundColor: C.bg },
  saveBtn: { backgroundColor: C.primary, borderRadius: ms(12), paddingVertical: ms(16), alignItems: 'center' },
  saveBtnText: { color: 'white', fontSize: sp(16), fontFamily: 'Inter_600SemiBold' },
});
