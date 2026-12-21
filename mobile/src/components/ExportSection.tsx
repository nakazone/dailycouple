// Cópia dos dados (RF09): pedido assíncrono, arquivo pronto por 24 h.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text } from 'react-native';
import { currentLocale } from '../i18n';
import { api, type ExportJob } from '../lib/api';
import { openDownload } from '../lib/download';
import { errorText } from '../lib/errorText';
import { colors, type } from '../theme';
import { AccountRow } from './account/AccountRow';
import { SmallButton } from './space/kit';

export function ExportSection({ first }: { first?: boolean }) {
  const { t } = useTranslation();
  const [job, setJob] = useState<ExportJob | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await api.myExports();
      setJob(list[0] ?? null);
      return list[0] ?? null;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    void load();
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [load]);

  useEffect(() => {
    const working = job && (job.state === 'requested' || job.state === 'processing');
    if (working && !timer.current) timer.current = setInterval(() => void load(), 4000);
    if (!working && timer.current) {
      clearInterval(timer.current);
      timer.current = null;
    }
  }, [job, load]);

  async function request() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.requestExport();
      if (r.status === 'too_many') setMsg(t('account.exportTooMany'));
      else if (r.job) setJob(r.job);
    } catch (e) {
      setMsg(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    if (!job) return;
    setBusy(true);
    try {
      await openDownload(await api.exportUrl(job.id));
    } catch (e) {
      setMsg(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  const when = (iso: string) =>
    new Intl.DateTimeFormat(currentLocale(), { weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  const working = job && (job.state === 'requested' || job.state === 'processing');

  const detail = working ? t('account.exportPreparing')
    : job?.state === 'ready' && job.expires_at ? t('account.exportReady', { when: when(job.expires_at) })
    : job?.state === 'failed' ? t('account.exportFailed')
    : t('account.exportShort');
  const right = working ? <ActivityIndicator color={colors.primary} />
    : job?.state === 'ready' ? <SmallButton label={t('account.exportDownloadShort')} disabled={busy} onPress={download} />
    : <SmallButton label={t('account.exportRequestShort')} disabled={busy} onPress={request} />;

  return (
    <AccountRow first={first} icon="download" tint="sky" title={t('account.exportTitle')} detail={detail} right={right}>
      {msg ? <Text accessibilityLiveRegion="polite" style={[type.caption, { color: colors.danger }]}>{msg}</Text> : null}
    </AccountRow>
  );
}
