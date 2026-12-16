// Navegador: baixa direto pela URL assinada.
export async function openDownload(url: string) {
  window.location.assign(url);
}
