import { createContext, useContext, useEffect, type ReactNode } from 'react';
import { useSettings } from './data';
import { winterEnabled } from './season';
import { WinterAtmosphere } from '@/components/exg/WinterAtmosphere';

const SeasonContext = createContext(true);
export const useWinter = () => useContext(SeasonContext);

export function SeasonProvider({ children }: { children: ReactNode }) {
  const { data } = useSettings();
  const winter = winterEnabled(data);
  useEffect(() => {
    document.body.classList.toggle('winter-app', winter);
    return () => { document.body.classList.remove('winter-app'); };
  }, [winter]);
  return <SeasonContext.Provider value={winter}>{winter && <WinterAtmosphere />}{children}</SeasonContext.Provider>;
}