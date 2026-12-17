// Nossas conquistas (seção 10.1; referência 04): XP só reconhece constância. Limite diário,
// sem ranking, sem moeda, sem perda por atraso. Quem preferir esconde a linguagem de jogo.
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { Icon } from '../../components/Icon';
import { ErrorNotice, Header, Toggle, useLoader } from '../../components/space/kit';
import { Button, Screen } from '../../components/ui';
import { spaceApi } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { colors, font, radius, space, type } from '../../theme';

export default function Progress() {
  const { t, i18n } = useTranslation();
  const active = useActiveSpace();
  const data = useLoader(async () => ({ p: await spaceApi.myProgress(), rewards: await spaceApi.listRewards() }));
  if (!active) return null;
  const p = data.data?.p;
  const game = p?.show_game ?? true;
  const rewards = (data.data?.rewards ?? []).filter((r) => r.state === 'available' || r.state === 'proposed');

  return (
    <Screen>
      <Header title={game ? t('space.progress.title') : t('space.progress.titlePlain')} />
      <ErrorNotice msg={data.msg} />
      {p ? (
        <>
          {game ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.blush, borderRadius: radius.lg, padding: space.lg, gap: space.md }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={type.body}>{t('space.progress.xpLabel')}</Text>
                <Text style={{ fontFamily: font.semibold, fontSize: 40, lineHeight: 46, color: colors.text }}>{p.xp_couple} XP</Text>
                <Text style={type.caption}>{t('space.progress.split', { me: p.xp_me, partner: p.xp_partner, name: active.partner.display_name })}</Text>
              </View>
              <Text style={{ fontSize: 56 }} accessibilityElementsHidden importantForAccessibility="no">🏅</Text>
            </View>
          ) : null}

          <View style={{ gap: 0 }}>
            <Text accessibilityRole="header" style={[type.heading, { marginBottom: space.sm }]}>{game ? t('space.progress.achievements') : t('space.progress.milestones')}</Text>
            {p.achievements.length === 0 ? <Text style={type.caption}>{t('space.progress.none')}</Text> : null}
            {p.achievements.map((a, i) => (
              <View key={a.key} style={{ flexDirection: 'row', gap: space.md }}>
                <View style={{ alignItems: 'center', width: 32 }}>
                  <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="check" size={20} color={colors.onPrimary} />
                  </View>
                  {i < p.achievements.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: colors.pink, minHeight: 24 }} /> : null}
                </View>
                <View style={{ flex: 1, paddingBottom: space.md }}>
                  <Text style={type.label}>{t(`space.progress.keys.${a.key}`, { defaultValue: a.key })}</Text>
                  <Text style={type.caption}>{new Date(a.achieved_at).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short' })}</Text>
                </View>
              </View>
            ))}
          </View>

          {rewards.map((r) => (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.blush, borderRadius: radius.md, padding: space.md }}>
              <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="gift" size={22} color={colors.primary} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={type.label}>{r.title}</Text>
                <Text style={type.caption}>{r.state === 'available' ? t('space.progress.agreedByBoth') : t('space.progress.waitingAccept')}</Text>
                {r.state === 'available' && r.condition_met ? (
                  <View style={{ alignSelf: 'flex-start', backgroundColor: colors.tint.mint.bg, borderRadius: radius.pill, paddingHorizontal: space.sm + 4, paddingVertical: 4 }}>
                    <Text style={[type.caption, { color: colors.tint.mint.fg, fontSize: 13, lineHeight: 16 }]}>{t('space.progress.available')}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          ))}

          <Button label={t('space.progress.chooseReward')} icon={<Icon name="gift" size={22} color={colors.onPrimary} />} onPress={() => router.push('/space/challenges')} />

          {game ? <Text style={type.caption}>{t('space.progress.rule', { xp: p.policy.xp_per_occurrence, cap: p.policy.daily_cap, today: p.slots_today })}</Text> : null}
          <Toggle
            label={t('space.progress.showGame')}
            hint={t('space.progress.showGameHint')}
            value={game}
            onChange={(v) => data.run(() => spaceApi.setShowGame(v).then(() => undefined))}
          />
          <Text style={type.caption}>{t('space.progress.footer')}</Text>
        </>
      ) : null}
    </Screen>
  );
}
