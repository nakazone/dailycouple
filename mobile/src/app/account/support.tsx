import { useCallback, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Header } from '../../components/space/kit';
import { SupportContent, type SupportStatus } from '../../components/support/SupportContent';
import { Screen } from '../../components/ui';
import { getSupportAvailability } from '../../lib/support';
import { useSession } from '../../state/session';

export default function Support() {
  const { t } = useTranslation();
  const { profile } = useSession();
  const accountId = profile?.id ?? null;
  const [status, setStatus] = useState<SupportStatus>('unavailable');
  const request = useRef(0);

  const load = useCallback(async () => {
    const current = ++request.current;
    // The informational page can be opened without a session. It never offers a payment.
    if (!accountId) {
      setStatus('unavailable');
      return;
    }
    setStatus('loading');
    try {
      await getSupportAvailability();
      if (request.current === current) setStatus('unavailable');
    } catch {
      if (request.current === current) setStatus('error');
    }
  }, [accountId]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { request.current += 1; };
  }, [load]));

  return (
    <Screen>
      <Header title={t('support.title')} back="/account" noBack={!accountId} />
      <SupportContent
        status={status}
        onRetry={() => void load()}
        onReturn={() => router.replace(accountId ? '/' : '/welcome')}
      />
    </Screen>
  );
}
