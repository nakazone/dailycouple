// Progresso (seção 10.1): XP só reconhece constância. Limite diário, sem ranking, sem moeda,
// sem perda por atraso. Quem preferir pode esconder a linguagem de jogo.
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { Card, ErrorNotice, Header, Section, Toggle, useLoader } from '../../components/space/kit';
import { Screen } from '../../components/ui';
import { spaceApi } from '../../lib/space';
import { useActiveSpace } from '../../state/session';
import { type } from '../../theme';

export default function Progress() {
  const { t } = useTranslation();
  const active = useActiveSpace();
  const data = useLoader(() => spaceApi.myProgress());
  if (!active) return null;
  const p = data.data;
  const game = p?.show_game ?? true;

  return (
    <Screen>
      <Header title={game ? t('space.progress.title') : t('space.progress.titlePlain')} />
      <Toggle
        label={t('space.progress.showGame')}
        hint={t('space.progress.showGameHint')}
        value={game}
        onChange={(v) => data.run(() => spaceApi.setShowGame(v))}
      />
      <ErrorNotice msg={data.msg} />
      {p ? (
        <>
          {game ? (
            <Card tone="blush">
              <Text style={type.title}>{t('space.progress.couple', { xp: p.xp_couple })}</Text>
              <Text style={type.body}>{t('space.progress.split', { me: p.xp_me, partner: p.xp_partner, name: active.partner.display_name })}</Text>
              <Text style={type.caption}>
                {t('space.progress.rule', { xp: p.policy.xp_per_occurrence, cap: p.policy.daily_cap, today: p.slots_today })}
              </Text>
            </Card>
          ) : null}
          <Section title={game ? t('space.progress.achievements') : t('space.progress.milestones')}>
            {p.achievements.length === 0 ? <Text style={type.caption}>{t('space.progress.none')}</Text> : null}
            {p.achievements.map((a) => (
              <Card key={a.key}>
                <Text style={type.label}>{t(`space.progress.keys.${a.key}`, { defaultValue: a.key })}</Text>
                <Text style={type.caption}>{new Date(a.achieved_at).toLocaleDateString()}</Text>
              </Card>
            ))}
          </Section>
          <Text style={type.caption}>{t('space.progress.footer')}</Text>
        </>
      ) : null}
    </Screen>
  );
}
