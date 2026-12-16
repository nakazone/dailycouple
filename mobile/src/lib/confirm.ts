// Pergunta de confirmação (ex.: excluir, cancelar). No navegador usa window.confirm.
import { Alert, Platform } from 'react-native';

export function confirmAction(opts: { title: string; message: string; confirm: string; cancel: string; onConfirm: () => void }) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${opts.title}\n\n${opts.message}`)) opts.onConfirm();
    return;
  }
  Alert.alert(opts.title, opts.message, [
    { text: opts.cancel, style: 'cancel' },
    { text: opts.confirm, style: 'destructive', onPress: opts.onConfirm },
  ]);
}
