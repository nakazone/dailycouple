// Aparência: automático (segue o sistema), claro ou escuro. Na web a escolha fica neste
// navegador e o app recarrega para aplicar; no app nativo, segue o sistema.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';
import { APPEARANCE_KEY, storedAppearance, type AppearancePref } from '../theme';
import { AccountGroup, AccountRow } from './account/AccountRow';
import { Segmented } from './ui';

export function AppearanceSection() {
  const { t } = useTranslation();
  const [value, setValue] = useState<AppearancePref>(() => storedAppearance());
  if (Platform.OS !== 'web') return null;
  function choose(v: AppearancePref) {
    setValue(v);
    if (v === 'system') localStorage.removeItem(APPEARANCE_KEY);
    else localStorage.setItem(APPEARANCE_KEY, v);
    window.location.reload();
  }
  return (
    <AccountGroup>
      <AccountRow first icon="moon" tint="lilac" title={t('account.appearance.title')}>
        <Segmented<AppearancePref>
          hideLabel
          label={t('account.appearance.title')}
          value={value}
          onChange={choose}
          options={[
            { value: 'system', label: t('account.appearance.system') },
            { value: 'light', label: t('account.appearance.light') },
            { value: 'dark', label: t('account.appearance.dark') },
          ]}
        />
      </AccountRow>
    </AccountGroup>
  );
}
