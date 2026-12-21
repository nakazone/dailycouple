// Memórias em papel (referência 08): monta um fotolivro com os momentos de vocês para imprimir
// ou salvar em PDF pelo navegador. Nada é enviado para gráfica: a pessoa decide onde imprimir.
import { CoupleSignature } from '../components/CoupleSignature';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '../components/Icon';
import { BackButton } from '../components/space/kit';
import { Button, Field, Notice } from '../components/ui';
import { currentLocale } from '../i18n';
import { api, type MomentRow } from '../lib/api';
import { usePhotoUrl } from '../lib/usePhotoUrl';
import { useActiveSpace } from '../state/session';
import { colors, font, radius, space, type } from '../theme';

const MAX = 120;

export default function MemoriesPrint() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const [items, setItems] = useState<MomentRow[] | null>(null);
  const [error, setError] = useState(false);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [title, setTitle] = useState(() => t('paper.defaultTitle'));
  const [onlyPhotos, setOnlyPhotos] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const all: MomentRow[] = [];
        let cursor: number | null = null;
        while (all.length < MAX) {
          const page = await api.listMoments(cursor, 40);
          all.push(...page);
          if (page.length < 40) break;
          cursor = page.at(-1)!.published_seq;
        }
        if (alive) setItems(all.reverse()); // do mais antigo para o mais novo, como um álbum
      } catch {
        if (alive) setError(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = document.createElement('style');
    el.textContent = `@media print {
      html, body, #root, #root * { overflow: visible !important; }
      html, body, #root { height: auto !important; }
      [data-noprint] { display: none !important; }
      [data-page] { break-inside: avoid; page-break-inside: avoid; }
      @page { margin: 12mm; }
    }`;
    document.head.appendChild(el);
    return () => el.remove();
  }, []);

  if (!active) return null;
  const picked = (items ?? []).filter((m) => (!onlyPhotos || m.media_path) && !off.has(m.id));
  const shown = (items ?? []).filter((m) => !onlyPhotos || m.media_path);
  const loc = currentLocale();
  const day = (iso: string) => new Date(iso).toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric' });
  const range = picked.length ? `${day(picked[0].published_at)} – ${day(picked.at(-1)!.published_at)}` : '';
  const toggle = (id: string) => setOff((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
  const noPrint = { dataSet: { noprint: '1' } } as object;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, maxWidth: 820, width: '100%', alignSelf: 'center' }}>
        <View {...noPrint} style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <BackButton fallback="/memories" />
            <Text accessibilityRole="header" style={[type.title, { flex: 1 }]}>{t('paper.title')}</Text>
          </View>
          <Text style={type.caption}>{t('paper.subtitle')}</Text>
          <Field label={t('paper.bookTitle')} value={title} onChangeText={setTitle} maxLength={60} />
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Check on={onlyPhotos} label={t('paper.onlyPhotos')} onPress={() => setOnlyPhotos(!onlyPhotos)} />
          </View>
          <Notice tone="blush">{t('paper.howTo', { count: picked.length })}</Notice>
          {error ? <Notice tone="danger">{t('common.offline')}</Notice> : null}
          {Platform.OS === 'web' ? (
            <Button label={t('paper.print')} icon={<Icon name="image" size={22} color={colors.onPrimary} />} disabled={!picked.length} onPress={() => window.print()} />
          ) : (
            <Notice>{t('paper.webOnly')}</Notice>
          )}
        </View>

        {/* Capa */}
        <View {...({ dataSet: { page: '1' } } as object)} style={{ alignItems: 'center', justifyContent: 'center', gap: space.md, paddingVertical: 80, borderRadius: radius.lg, backgroundColor: colors.cream }}>
          <Text style={{ fontFamily: font.semibold, fontSize: 40, lineHeight: 48, color: colors.text, textAlign: 'center' }}>{title}</Text>
          <CoupleSignature a={active.me.display_name} b={active.partner.display_name} maxWidth={360} size={24} />
          {range ? <Text style={type.caption}>{range}</Text> : null}
        </View>

        {items === null && !error ? <Text style={type.caption}>{t('paper.loading')}</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
          {shown.map((m) => (
            <Page
              key={m.id}
              m={m}
              off={off.has(m.id)}
              onToggle={() => toggle(m.id)}
              author={m.author_id === active.me.id ? active.me.display_name : active.partner.display_name}
              date={day(m.published_at)}
            />
          ))}
        </View>
        <Text style={[type.caption, { textAlign: 'center' }]}>{t('paper.footer')}</Text>
        <View {...noPrint}>
          <Button label={t('common.back')} variant="text" onPress={() => router.back()} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Check({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 }}>
      <Icon name={on ? 'boxChecked' : 'box'} size={24} color={on ? colors.primary : colors.text} />
      <Text style={type.body}>{label}</Text>
    </Pressable>
  );
}

function Page({ m, off, onToggle, author, date }: { m: MomentRow; off: boolean; onToggle: () => void; author: string; date: string }) {
  const { t } = useTranslation();
  const photo = usePhotoUrl(m.media_path);
  return (
    <View {...({ dataSet: off ? { noprint: '1' } : { page: '1' } } as object)} style={{ width: '48%', minWidth: 240, flexGrow: 1, gap: space.sm, opacity: off ? 0.35 : 1 }}>
      {m.media_path ? (
        photo.url ? (
          <Image source={{ uri: photo.url }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.sm }} resizeMode="cover" accessibilityRole="image" accessibilityLabel={t('moment.photoAlt', { name: author })} />
        ) : (
          <View style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.sm, backgroundColor: colors.beige }} />
        )
      ) : null}
      {m.body ? <Text style={[type.body, { fontStyle: 'italic' }]}>{`“${m.body}”`}</Text> : null}
      <Text style={type.caption}>{`${author} · ${date}`}</Text>
      <Pressable {...({ dataSet: { noprint: '1' } } as object)} accessibilityRole="checkbox" accessibilityState={{ checked: !off }} aria-checked={!off} onPress={onToggle} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 }}>
        <Icon name={off ? 'box' : 'boxChecked'} size={20} color={off ? colors.textMuted : colors.primary} />
        <Text style={type.caption}>{off ? t('paper.excluded') : t('paper.included')}</Text>
      </Pressable>
    </View>
  );
}
