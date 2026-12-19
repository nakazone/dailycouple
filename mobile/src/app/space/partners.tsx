// Presentear e se encontrar (referência 07): atalhos para lojas, hospedagem e delivery.
// Sem integração e sem venda: o app só abre a busca no site do parceiro, com cidade e datas
// preenchidas quando dá. Preço, pagamento e entrega acontecem no parceiro. Nada é afiliado.
import { router } from 'expo-router';
import { DateTime } from 'luxon';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, Text, View } from 'react-native';
import { Icon, type IconName } from '../../components/Icon';
import { Chips, Header, useLoader } from '../../components/space/kit';
import { Button, Field, Screen, Segmented } from '../../components/ui';
import { api } from '../../lib/api';
import { bothSides, sectionOf } from '../../lib/plans';
import { currentLocale } from '../../i18n';
import { useActiveSpace } from '../../state/session';
import { colors, radius, space, type } from '../../theme';

type Tab = 'gift' | 'stay' | 'dinner';
type Market = 'br' | 'us';
type Link = { name: string; url: string; hint?: string };

const isBrazil = (zone: string) => /^America\/(Sao_Paulo|Bahia|Fortaleza|Recife|Belem|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Rio_Branco|Maceio|Araguaina|Santarem|Noronha)$/.test(zone);
const q = encodeURIComponent;

const GIFTS: Record<Market, Record<'flowers' | 'chocolates' | 'other', Link[]>> = {
  us: {
    flowers: [{ name: '1-800-Flowers', url: 'https://www.1800flowers.com/' }, { name: 'ProFlowers', url: 'https://www.proflowers.com/' }],
    chocolates: [{ name: 'Godiva', url: 'https://www.godiva.com/' }, { name: 'Amazon', url: 'https://www.amazon.com/s?k=chocolate+gift+box' }],
    other: [{ name: 'Amazon', url: 'https://www.amazon.com/s?k=gift+for+partner' }, { name: 'Etsy', url: 'https://www.etsy.com/search?q=personalized+couple+gift' }],
  },
  br: {
    flowers: [{ name: 'Giuliana Flores', url: 'https://www.giulianaflores.com.br/' }, { name: 'Isabela Flores', url: 'https://www.isabelaflores.com/' }],
    chocolates: [{ name: 'Cacau Show', url: 'https://www.cacaushow.com.br/' }, { name: 'Kopenhagen', url: 'https://www.kopenhagen.com.br/' }],
    other: [{ name: 'Amazon Brasil', url: 'https://www.amazon.com.br/s?k=presente+para+namorada' }, { name: 'Mercado Livre', url: 'https://lista.mercadolivre.com.br/presente-casal' }],
  },
};

export default function Partners() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const plans = useLoader(() => api.listPlans());
  const [tab, setTab] = useState<Tab>('gift');
  const partnerZone = active?.partner.time_zone ?? 'UTC';
  // O fuso do par chega depois do primeiro desenho da tela: a escolha padrão acompanha até alguém mudar.
  const [picked, setMarket] = useState<Market | null>(null);
  const market: Market = picked ?? (isBrazil(partnerZone) ? 'br' : 'us');
  const [cat, setCat] = useState<'flowers' | 'chocolates' | 'other'>('flowers');
  const visit = (plans.data ?? []).find((p) => p.confirmed?.kind === 'in_person' && sectionOf(p) === 'upcoming');
  const [city, setCity] = useState(active?.partner.city_label ?? '');
  const [kind, setKind] = useState<'hotel' | 'hostel' | 'home'>('hotel');
  if (!active) return null;
  const { me, partner } = active;

  const vr = visit?.confirmed;
  const checkin = vr ? (vr.local_date ?? DateTime.fromISO(vr.starts_at!).setZone(me.time_zone).toISODate()!) : null;
  const checkout = checkin ? DateTime.fromISO(checkin).plus({ days: 3 }).toISODate()! : null;
  const dates = checkin ? `&checkin=${checkin}&checkout=${checkout}` : '';
  const stay: Link[] = [
    { name: 'Booking.com', url: `https://www.booking.com/searchresults.html?ss=${q(city)}${dates}&group_adults=2&no_rooms=1` },
    { name: 'Hotels.com', url: `https://www.hotels.com/Hotel-Search?destination=${q(city)}${checkin ? `&startDate=${checkin}&endDate=${checkout}` : ''}&adults=2` },
    { name: 'Airbnb', url: `https://www.airbnb.com/s/${q(city || 'anywhere')}/homes?adults=2${checkin ? `&checkin=${checkin}&checkout=${checkout}` : ''}` },
  ];

  const today = DateTime.now().setZone(me.time_zone).toISODate();
  const dinnerPlan = (plans.data ?? []).find((p) => p.confirmed?.starts_at && sectionOf(p) === 'upcoming' && DateTime.fromISO(p.confirmed.starts_at).setZone(me.time_zone).toISODate() === today);
  const dinnerTimes = dinnerPlan ? bothSides(dinnerPlan.confirmed!, me.time_zone, partner.time_zone, currentLocale(), me.hour_cycle) : null;
  const delivery = (zone: string): Link[] =>
    isBrazil(zone)
      ? [{ name: 'iFood', url: 'https://www.ifood.com.br/' }, { name: 'Rappi', url: 'https://www.rappi.com.br/' }]
      : [{ name: 'Uber Eats', url: 'https://www.ubereats.com/' }, { name: 'DoorDash', url: 'https://www.doordash.com/' }];

  return (
    <Screen>
      <Header title={t(`space.partners.titles.${tab}`)} subtitle={t('space.partners.subtitle')} />
      <Segmented
        hideLabel
        label={t('space.partners.title')}
        value={tab}
        onChange={setTab}
        options={(['gift', 'stay', 'dinner'] as const).map((v) => ({ value: v, label: t(`space.partners.tabs.${v}`) }))}
      />

      {tab === 'gift' ? (
        <>
          <InfoPill icon="pin" text={t('space.partners.deliverTo', { name: partner.display_name, place: partner.city_label ?? t(`space.partners.markets.${market}`) })} />
          <Chips label={t('space.partners.market')} value={market} onChange={setMarket} options={(['br', 'us'] as const).map((m) => ({ value: m, label: t(`space.partners.markets.${m}`) }))} />
          <Chips value={cat} onChange={setCat} options={(['flowers', 'chocolates', 'other'] as const).map((c) => ({ value: c, label: t(`space.partners.cats.${c}`) }))} />
          {GIFTS[market][cat].map((l) => <PartnerRow key={l.name} link={l} icon={cat === 'flowers' ? 'sparkles' : 'gift'} />)}
          <Button label={t('space.partners.surprise')} variant="secondary" onPress={() => router.push('/space/gifts')} />
        </>
      ) : null}

      {tab === 'stay' ? (
        <>
          <Field label={t('space.partners.city')} value={city} onChangeText={setCity} maxLength={80} />
          <InfoPill icon="calendar" text={checkin ? t('space.partners.dates', { from: checkin, to: checkout }) : t('space.partners.noVisit')} />
          <InfoPill icon="users" text={t('space.partners.guests')} />
          <Chips value={kind} onChange={setKind} options={(['hotel', 'hostel', 'home'] as const).map((k) => ({ value: k, label: t(`space.partners.kinds.${k}`) }))} />
          {(kind === 'home' ? stay.slice(2) : stay.slice(0, 2)).map((l) => <PartnerRow key={l.name} link={l} icon="luggage" />)}
          {visit ? <Button label={t('space.partners.saveInVisit')} variant="secondary" onPress={() => router.push({ pathname: '/plan/[id]', params: { id: visit.id } })} /> : null}
        </>
      ) : null}

      {tab === 'dinner' ? (
        <>
          <InfoPill
            icon="calendar"
            text={dinnerTimes && dinnerPlan ? `${dinnerPlan.confirmed!.activity} · ${me.display_name} ${dinnerTimes.me.time} / ${partner.display_name} ${dinnerTimes.partner.time}` : t('space.partners.noDinner')}
          />
          <Text style={type.heading}>{t('space.partners.twoOrders')}</Text>
          <Text style={type.overline}>{`${me.display_name}${me.city_label ? ` · ${me.city_label}` : ''}`}</Text>
          {delivery(me.time_zone).map((l) => <PartnerRow key={`me-${l.name}`} link={l} icon="note" />)}
          <Text style={type.overline}>{`${partner.display_name}${partner.city_label ? ` · ${partner.city_label}` : ''}`}</Text>
          {delivery(partner.time_zone).map((l) => <PartnerRow key={`p-${l.name}`} link={l} icon="note" />)}
          {!dinnerPlan ? <Button label={t('space.partners.planDinner')} onPress={() => router.push({ pathname: '/plan/new', params: { activity: t('space.partners.dinnerActivity') } })} /> : null}
        </>
      ) : null}

      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
        <Icon name="question" size={18} color={colors.textMuted} />
        <Text style={[type.caption, { flex: 1 }]}>{t('space.partners.footer')}</Text>
      </View>
      <Button label={t('space.partners.logPurchase')} variant="text" onPress={() => router.push('/space/purchases')} />
    </Screen>
  );
}

function InfoPill({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, borderWidth: 1, borderColor: colors.divider, borderRadius: radius.md, padding: space.md, backgroundColor: colors.surface }}>
      <Icon name={icon} size={20} color={colors.text} />
      <Text style={[type.body, { flex: 1 }]}>{text}</Text>
    </View>
  );
}

function PartnerRow({ link, icon }: { link: Link; icon: IconName }) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint={t('space.partners.opensSite')}
      onPress={() => void Linking.openURL(link.url)}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: pressed ? colors.blushStrong : colors.blush, borderRadius: radius.md, padding: space.md })}
    >
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={20} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={type.label}>{link.name}</Text>
        <Text style={type.caption}>{t('space.partners.openPartner')}</Text>
      </View>
      <Icon name="chevron" size={20} color={colors.text} />
    </Pressable>
  );
}
