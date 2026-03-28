import React, { createContext, useContext } from 'react';
import { useDetectGeo } from '@workspace/api-client-react';
import type { GeoInfo, ShippingZone } from '@workspace/api-client-react';

interface GeoContextValue {
  currency: string;
  countryCode: string;
  exchangeRate: number;
  paymentMethods: string[];
  shippingZone: ShippingZone | undefined;
  isLoading: boolean;
}

const GeoContext = createContext<GeoContextValue>({
  currency: 'PKR',
  countryCode: 'PK',
  exchangeRate: 1,
  paymentMethods: ['jazzcash'],
  shippingZone: undefined,
  isLoading: false,
});

export function GeoProvider({ children }: { children: React.ReactNode }) {
  const { data, isLoading } = useDetectGeo({
    query: { staleTime: 60 * 60 * 1000 },
  });

  const value: GeoContextValue = {
    currency: data?.currency ?? 'PKR',
    countryCode: data?.countryCode ?? 'PK',
    exchangeRate: data?.exchangeRate ?? 1,
    paymentMethods: data?.paymentMethods ?? ['jazzcash'],
    shippingZone: data?.shippingZone,
    isLoading,
  };

  return <GeoContext.Provider value={value}>{children}</GeoContext.Provider>;
}

export const useGeo = () => useContext(GeoContext);
