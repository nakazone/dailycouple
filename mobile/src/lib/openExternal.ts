// Abre a página de autorização do provedor. Fora do navegador usa o navegador do sistema.
import * as WebBrowser from 'expo-web-browser';

export async function openAuthorize(url: string) {
  await WebBrowser.openBrowserAsync(url);
}
