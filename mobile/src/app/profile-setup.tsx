// S03 - Perfil e fuso. Também usado para editar depois (Conta).
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { Button, Field, Screen, Segmented } from '../components/ui';
import { deviceLocale, setAppLocale } from '../i18n';
import { api, ApiError } from '../lib/api';
import { cleanName, graphemeCount, NAME_MAX } from '../lib/text';
import { deviceTimeZone, isValidIanaZone, type AppLocale, type HourCycle } from '../lib/time';
import { useSession } from '../state/session';
import { type } from '../theme';

export default function ProfileSetup() {
  const { t } = useTranslation();
  const { profile, setProfile, refresh } = useSession();
  const [name, setName] = useState(profile?.display_name ?? '');
  const [locale, setLocale] = useState<AppLocale>(profile?.locale ?? deviceLocale());
  const [zone, setZone] = useState(profile?.time_zone ?? deviceTimeZone());
  const [city, setCity] = useState(profile?.city_label ?? '');
  const [hourCycle, setHourCycle] = useState<HourCycle>(profile?.hour_cycle ?? (locale === 'en-US' ? 'h12' : 'h23'));
  const [errors, setErrors] = useState<{ name?: string; zone?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  async function save() {
    const clean = cleanName(name);
    const next: typeof errors = {};
    if (!clean || graphemeCount(clean) > NAME_MAX) next.name = t('profile.invalidName');
    if (!isValidIanaZone(zone.trim())) next.zone = t('profile.zoneInvalid');
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const p = await api.saveProfile({ name: clean, locale, zone: zone.trim(), hourCycle, city: cleanName(city) || null });
      setProfile(p);
      await refresh();
      if (router.canGoBack() && profile) router.back();
      else router.replace('/');
    } catch (e) {
      setErrors({ form: e instanceof ApiError ? t(`errors.${e.code}`, t('common.genericError')) : t('common.offline') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text accessibilityRole="header" style={type.title}>{t('profile.title')}</Text>
      <Field label={t('profile.nameLabel')} value={name} onChangeText={setName} autoComplete="given-name" error={errors.name} />
      <Segmented
        label={t('profile.languageLabel')}
        value={locale}
        onChange={(l) => {
          setLocale(l);
          setAppLocale(l);
        }}
        options={[
          { value: 'pt-BR', label: 'Português (Brasil)' },
          { value: 'en-US', label: 'English (US)' },
        ]}
      />
      {/* E0: trocar por um seletor pesquisável de fusos IANA com nomes de cidades. */}
      <Field
        label={t('profile.zoneLabel')}
        value={zone}
        onChangeText={setZone}
        autoCapitalize="none"
        hint={t('profile.zoneHint')}
        error={errors.zone}
      />
      <Field label={t('profile.cityLabel')} value={city} onChangeText={setCity} hint={t('profile.cityHint')} />
      <Segmented
        label={t('profile.hourCycleLabel')}
        value={hourCycle}
        onChange={setHourCycle}
        options={[
          { value: 'h23', label: t('profile.h23') },
          { value: 'h12', label: t('profile.h12') },
        ]}
      />
      {errors.form ? <Text style={[type.caption, { color: '#B3261E' }]}>{errors.form}</Text> : null}
      <Button label={t('common.continue')} onPress={save} loading={busy} />
    </Screen>
  );
}
