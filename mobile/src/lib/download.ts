// Abre o arquivo da exportação (URL assinada curta) no navegador do sistema.
import * as WebBrowser from 'expo-web-browser';

export async function openDownload(url: string) {
  await WebBrowser.openBrowserAsync(url);
}
