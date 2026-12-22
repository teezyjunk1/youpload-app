import { createContext, useContext, useEffect, useState } from 'react';

/** Colors of Google's own pages. They follow the system theme, so the tutorial does too. */
export interface MockColors {
  page: string;
  panel: string;
  search: string;
  text: string;
  soft: string;
  line: string;
  primary: string;
  onPrimary: string;
  tint: string;
  scrim: string;
  /** Sign-in pages have their own colors. */
  signInPage: string;
  signInCard: string;
  signInText: string;
  signIn: string;
  warning: string;
  alert: string;
  caution: string;
}

const LIGHT: MockColors = {
  page: '#F1F6FC',
  panel: '#FFFFFF',
  search: '#DEE3E9',
  text: '#1B2A5B',
  soft: '#586170',
  line: '#B4BDD3',
  primary: '#4C66BC',
  onPrimary: '#FFFFFF',
  tint: '#DBEBFA',
  scrim: 'rgb(0 0 0 / 0.42)',
  signInPage: '#F1F4F9',
  signInCard: '#FFFFFF',
  signInText: '#1F1F1F',
  signIn: '#1F55C8',
  warning: '#F4DDDC',
  alert: '#8C1D18',
  caution: '#FCEFD0',
};

const DARK: MockColors = {
  page: '#292C31',
  panel: '#363B41',
  search: '#3F454C',
  text: '#E8EAED',
  soft: '#B4BAC4',
  line: '#7F8794',
  primary: '#AECBFA',
  onPrimary: '#1B2A4A',
  tint: '#44505F',
  scrim: 'rgb(0 0 0 / 0.55)',
  signInPage: '#1F1F1F',
  signInCard: '#0E0E0E',
  signInText: '#E3E3E3',
  signIn: '#A8C7FA',
  warning: '#4A2320',
  alert: '#F2B8B5',
  caution: '#463A17',
};

const MockThemeContext = createContext(LIGHT);
export const useMock = () => useContext(MockThemeContext);

export function MockTheme({ children }: { children: React.ReactNode }) {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    void window.electronAPI?.getDesktopInfo().then((info) => setDark(info.systemUsesDarkColors));
  }, []);
  return <MockThemeContext.Provider value={dark ? DARK : LIGHT}>{children}</MockThemeContext.Provider>;
}
