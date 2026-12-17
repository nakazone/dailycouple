// Aba Cartas em Momentos (referência 02 · 06): cartas recebidas, as suas agendadas
// (só você vê até a entrega) e o atalho para escrever. A edição fica em /space/letters.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { currentLocale } from '../i18n';
import { spaceApi, type Letters } from '../lib/space';
import { useActiveSpace } from '../state/session';
import { colors, radius, space, type } from '../theme';
import { Icon, type IconName } from './Icon';
import { EmptyState } from './space/kit';
import { Button, Notice } from './ui';

export function LettersPane({ header }: { header: ReactElement }) {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const [data, setData] = useState<Letters | null>(null);
  const [error, setError] = useState(false);
  useFocusEffect(
    useCallback(() => {
      spaceApi.listLetters().then((d) => { setData(d); setError(false); }, () => setError(true));
    }, []),
  );
  if (!active) return null;
  const partner = active.partner.display_name;
  const day = (iso: string) => new Intl.DateTimeFormat(currentLocale(), { day: 'numeric', month: 'short' }).format(new Date(iso));
  const open = () => router.push('/space/letters');
  const empty = data && !data.received.length && !data.written.length;

  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, paddingTop: space.md, gap: space.md }}>
      {header}
      <Button label={t('memories.writeLetter')} icon={<Icon name="pencil" size={20} color={colors.onPrimary} />} onPress={open} />
      {error ? <Notice>{t('common.offline')}</Notice> : null}
      {data?.incoming ? <Notice tone="blush">{t('memories.incoming', { count: data.incoming, name: partner })}</Notice> : null}
      {empty ? <EmptyState icon="mail" text={t('memories.lettersEmpty', { name: partner })} /> : null}

      {data?.received.length ? (
        <View style={{ gap: space.sm }}>
          <Text style={type.overline}>{t('memories.received')}</Text>
          {data.received.map((l) => (
            <Row key={l.id} icon="mail" tone="blush" title={l.title} sub={l.delivered_at ? t('memories.deliveredOn', { date: day(l.delivered_at) }) : l.occasion ?? ''} onPress={open} />
          ))}
        </View>
      ) : null}

      {data?.written.length ? (
        <View style={{ gap: space.sm }}>
          <Text style={type.overline}>{t('memories.mine')}</Text>
          {data.written.map((l) => (
            <Row
              key={l.id}
              icon={l.state === 'delivered' ? 'mail' : 'lock'}
              tone={l.state === 'scheduled' ? 'blush' : 'white'}
              title={l.state === 'scheduled' && l.deliver_at ? `${l.title} · ${t('memories.scheduledFor', { date: day(l.deliver_at) })}` : l.title}
              sub={l.state === 'delivered' && l.delivered_at ? t('memories.deliveredOn', { date: day(l.delivered_at) }) : l.state === 'draft' ? t('memories.draft') : t('memories.onlyYou')}
              onPress={open}
            />
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

function Row({ icon, tone, title, sub, onPress }: { icon: IconName; tone: 'blush' | 'white'; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md,
        backgroundColor: tone === 'blush' ? colors.blush : colors.surface, borderWidth: tone === 'blush' ? 0 : 1, borderColor: colors.divider,
      }}
    >
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: tone === 'blush' ? colors.surface : colors.blush, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={20} color={colors.text} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={type.label} numberOfLines={2}>{title}</Text>
        {sub ? <Text style={type.caption}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}
