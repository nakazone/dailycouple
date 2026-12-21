// Espaço livre no fim das telas das abas: a barra de baixo flutua sobre o conteúdo (vidro).
import { createContext, useContext } from 'react';
export const TabInset = createContext(0);
export const useTabInset = () => useContext(TabInset);
