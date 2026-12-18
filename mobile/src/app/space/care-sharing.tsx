// Compartilhar cuidados (referência 08 · Compartilhar por escolha): você decide o que o par vê e
// até quando. Pedido de apoio é o recado de contexto (some sozinho); ciclo só por escolha.
import { router } from 'expo-router';
import { DateTime } from 'luxon';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { Icon } from '../../components/Icon';
import { Chips, ErrorNotice, Header, LinkRow, Toggle, useLoader } from '../../components/space/kit';
import { Button, Screen } from '../../components/ui';
import { currentLocale } from '../../i18n';
import { spaceApi } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { colors, radius, space, type } from '../../theme';

type Until = 'off' | 'today' | 'week';

export default function CareSharing() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const data = useLoader(async () => ({ cycle: await spaceApi.myCycle(), ctx: await spaceApi.coupleContext() }));
  const [share, setShare] = useState<boolean | null>(null);
  const [until, setUntil] = useState<Until>('off');
  if (!active) return null;
  const partner = active.partner.display_name;
  const current = data.data?.cycle.sharing;
  const on = share ?? !!current?.share_cycle;
  const mine = data.data?.ctx.mine;
  const untilIso = () => {
    const now = DateTime.now();
    if (until === 'today') return now.endOf('day').toISO();
    if (until === 'week') return now.plus({ days: 7 }).toISO();
    return null;
  };
  const fmt = (iso: string) => new Date(iso).toLocaleString(currentLocale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <Screen>
      <Header title={t('space.careShare.title')} subtitle={t('space.careShare.subtitle', { name: partner })} />
      <ErrorNotice msg={data.msg} />

      <View style={{ backgroundColor: colors.blush, borderRadius: radius.md, padding: space.md, gap: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Icon name="lock" size={20} color={colors.text} />
          <Text style={type.heading}>{t('space.careShare.myData')}</Text>
        </View>
        <Toggle label={t('space.careShare.cycle')} hint={t('space.careShare.cycleHint')} value={on} onChange={setShare} />
        {on ? (
          <Chips
            label={t('space.careShare.until')}
            value={until}
            onChange={setUntil}
            options={(['off', 'today', 'week'] as const).map((u) => ({ value: u, label: t(`space.careShare.untilOpts.${u}`) }))}
          />
        ) : null}
        {current?.share_cycle && current.share_until ? <Text style={type.caption}>{t('space.careShare.currentUntil', { when: fmt(current.share_until) })}</Text> : null}
      </View>

      <LinkRow
        icon="care"
        title={t('space.careShare.support')}
        hint={mine ? t('space.careShare.supportOn', { body: mine.body, when: fmt(mine.expires_at) }) : t('space.careShare.supportOff')}
        onPress={() => router.push('/space')}
      />

      <View style={{ backgroundColor: colors.blush, borderRadius: radius.md, padding: space.md, gap: space.sm }}>
        <Text style={type.heading}>{t('space.careShare.partnerSees', { name: partner })}</Text>
        <Text style={type.body}>• {mine ? mine.body : t('space.careShare.noSupport')}</Text>
        <Text style={type.body}>• {on ? t('space.careShare.cycleShared') : t('space.careShare.cycleNotShared')}</Text>
      </View>

      <Button
        label={t('space.careShare.save')}
        loading={data.busy}
        onPress={() => data.run(() => spaceApi.setCareSharing(on, on ? untilIso() : null), () => setShare(null))}
      />

      <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.divider, padding: space.md, gap: space.sm }}>
        <Text style={type.heading}>{t('space.careShare.sources')}</Text>
        <Text style={type.body}>{t('space.careShare.manual')}</Text>
        <Text style={type.caption}>{t('space.careShare.apps')}</Text>
      </View>
    </Screen>
  );
}
