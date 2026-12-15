// Volta do login com Google quando o sistema abre o app pelo link (alguns Androids),
// em vez de entregar o endereço ao navegador do login.
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { setToken } from '../lib/http';
import { useSession } from '../state/session';

export default function OAuthReturn() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const { refresh } = useSession();
  const [done, setDone] = useState(!token);
  useEffect(() => {
    if (!token) return;
    void setToken(String(token))
      .then(refresh)
      .finally(() => setDone(true));
  }, [token, refresh]);
  return done ? <Redirect href="/" /> : null;
}
