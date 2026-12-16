// Navegador: não há armazenamento seguro; o token fica no localStorage deste site.
export const tokenStore = {
  get: async (k: string) => {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: async (k: string, v: string) => {
    window.localStorage.setItem(k, v);
  },
  remove: async (k: string) => {
    window.localStorage.removeItem(k);
  },
};
