// Navegador: vai para o provedor na mesma aba; ele devolve para /space/integrations.
export async function openAuthorize(url: string) {
  window.location.assign(url);
}
