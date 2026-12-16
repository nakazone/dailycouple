// Cópia dos dados (RF09): pedido assíncrono, arquivo pronto por 24 h.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { currentLocale } from '../i18n';
import { api, type ExportJob } from '../lib/api';
import { openDownload } from '../lib/download';
import { errorText } from '../lib/errorText';
import { space, type } from '../theme';
import { Button, Notice } from './ui';

export function ExportSection() {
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

  return (
    <View style={{ gap: space.sm }}>
      <Text style={type.label}>{t('account.exportTitle')}</Text>
      <Text style={type.caption}>{t('account.exportInfo')}</Text>
      {working ? <Notice>{t('account.exportPreparing')}</Notice> : null}
      {job?.state === 'ready' && job.expires_at ? (
        <>
          <Notice tone="blush">{t('account.exportReady', { when: when(job.expires_at) })}</Notice>
          <Button label={t('account.exportDownload')} onPress={download} loading={busy} />
        </>
      ) : null}
      {job?.state === 'failed' ? <Notice tone="danger">{t('account.exportFailed')}</Notice> : null}
      {!working && job?.state !== 'ready' ? (
        <Button label={t('account.exportRequest')} variant="secondary" onPress={request} loading={busy} />
      ) : null}
      {msg ? <Notice tone="danger">{msg}</Notice> : null}
    </View>
  );
}
