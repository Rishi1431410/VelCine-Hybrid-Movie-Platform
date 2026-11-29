import React, { createContext, useContext } from 'react';
import { BrandLogoPresetId } from '../components/brand/VelCineLogo';

export interface BrandContextValue {
  logoPreset: BrandLogoPresetId;
  customLogoUrl: string;
}

const BrandContext = createContext<BrandContextValue>({
  logoPreset: 'vanguard-blade',
  customLogoUrl: '',
});

export function BrandProvider({
  logoPreset = 'vanguard-blade',
  customLogoUrl = '',
  children,
}: {
  logoPreset?: BrandLogoPresetId;
  customLogoUrl?: string;
  children: React.ReactNode;
}) {
  return (
    <BrandContext.Provider value={{ logoPreset, customLogoUrl }}>
      {children}
    </BrandContext.Provider>
  );
}

export function useBrandLogo(): BrandContextValue {
  return useContext(BrandContext);
}
