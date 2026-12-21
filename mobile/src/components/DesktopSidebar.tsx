// Menu lateral da versão para computador (20/12/2026): substitui as abas de baixo a
// partir de 1024 px e fica visível em todas as telas do espaço ativo.
import { router, usePathname } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, Text, View } from 'react-native';
import { SIDEBAR_W } from '../lib/layout';
import { useSession } from '../state/session';
import { colors, font, radius, space, type } from '../theme';
import { Avatar } from './Avatar';
import { CoupleSignature } from './CoupleSignature';
import { Icon, type IconName } from './Icon';

const RATIO = 1200 / 5677;

type Item = { href: string; icon: IconName; label: string; match: (p: string) => boolean };

export function DesktopSidebar() {
  const { t } = useTranslation();
  const { profile, space: sp } = useSession();
  const path = usePathname();
  if (!profile || sp?.status !== 'active') return null;
  const partner = sp.partner;
  // Mesma ordem da barra de baixo do celular (21/12/2026); a Conta fica no rodapé.
  const main: Item[] = [
    { href: '/', icon: 'home', label: t('tabs.today'), match: (p) => p === '/' },
    { href: '/memories', icon: 'image', label: t('tabs.memories'), match: (p) => p.startsWith('/memories') || p.startsWith('/moment') },
    { href: '/map', icon: 'pin', label: t('tabs.map'), match: (p) => p === '/map' || p === '/space/location' },
    { href: '/space', icon: 'users', label: t('tabs.space'), match: (p) => (p.startsWith('/space') && p !== '/space/location') || p.startsWith('/agenda') || p.startsWith('/plan') },
  ];
  const extra: Item[] = [
    { href: '/question', icon: 'question', label: t('desktop.question'), match: (p) => p.startsWith('/question') },
    { href: '/doodle', icon: 'pencil', label: t('desktop.doodle', { name: partner.display_name }), match: (p) => p.startsWith('/doodle') },
    { href: '/space/letters', icon: 'mail', label: t('desktop.letters'), match: () => false },
  ];
  return (
    <View
      accessibilityRole="navigation"
      accessibilityLabel={t('desktop.nav')}
      style={{ width: SIDEBAR_W, borderRightWidth: 1, borderRightColor: colors.divider, backgroundColor: colors.surface, paddingHorizontal: space.md, paddingTop: space.lg, paddingBottom: space.md, gap: space.lg }}
    >
      <Pressable accessibilityRole="link" accessibilityLabel="DailyCouple" onPress={() => router.navigate('/')} style={{ paddingHorizontal: space.sm }}>
        <Image source={require('../../assets/brand/brand-logo.png')} style={{ width: 196, height: 196 * RATIO }} resizeMode="contain" />
      </Pressable>

      <View style={{ alignItems: 'center', gap: space.sm, backgroundColor: colors.blush, borderRadius: radius.md, padding: space.sm + 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }} accessible={false}>
          <Avatar name={profile.display_name} path={profile.avatar_path} size={32} />
          <Avatar name={partner.display_name} path={partner.avatar_path} size={32} />
        </View>
        <CoupleSignature a={profile.display_name} b={partner.display_name} maxWidth={208} size={18} />
      </View>

      <View style={{ gap: 2 }}>
        {main.map((i) => <NavRow key={i.href} item={i} active={i.match(path)} />)}
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/moment/new')}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, minHeight: 48, borderRadius: radius.pill, backgroundColor: pressed || hovered ? colors.primaryPressed : colors.primary })}
      >
        <Icon name="camera" size={20} color={colors.onPrimary} />
        <Text style={{ fontFamily: font.semibold, fontSize: 15, color: colors.onPrimary }}>{t('desktop.newMoment')}</Text>
      </Pressable>

      <View style={{ gap: 2 }}>
        <Text style={[type.overline, { paddingHorizontal: space.sm + 4, marginBottom: 4 }]}>{t('desktop.shortcuts')}</Text>
        {extra.map((i) => <NavRow key={i.href} item={i} active={i.match(path)} small />)}
      </View>

      <View style={{ flex: 1 }} />
      <NavRow item={{ href: '/me', icon: 'user', label: t('tabs.account'), match: (p) => p === '/me' || p.startsWith('/account') }} active={path === '/me' || path.startsWith('/account')} small />
    </View>
  );
}

function NavRow({ item, active, small }: { item: Item; active: boolean; small?: boolean }) {
  return (
    <Pressable
      accessibilityRole="link"
      aria-current={active ? 'page' : undefined}
      onPress={() => router.navigate(item.href as never)}
      style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({
        flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: small ? 40 : 46, paddingHorizontal: space.sm + 4,
        borderRadius: radius.sm, backgroundColor: active ? colors.blush : hovered ? colors.cream : 'transparent',
      })}
    >
      <Icon name={item.icon} size={small ? 18 : 22} color={active ? colors.primaryText : colors.textMuted} strokeWidth={active ? 2.3 : 1.8} />
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: active ? font.semibold : font.regular, fontSize: small ? 14 : 16, color: active ? colors.primaryText : colors.text }}>{item.label}</Text>
    </Pressable>
  );
}
