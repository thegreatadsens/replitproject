import React, { createContext, useContext, useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useGetCart, getGetCartQueryKey } from '@workspace/api-client-react';
import type { Cart } from '@workspace/api-client-react';
import { useAuth } from './AuthContext';

interface CartContextValue {
  cart: Cart | undefined;
  itemCount: number;
  isLoading: boolean;
  refetchCart: () => void;
}

const CartContext = createContext<CartContextValue>({
  cart: undefined,
  itemCount: 0,
  isLoading: false,
  refetchCart: () => {},
});

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const { data: cart, isLoading, refetch } = useGetCart({
    query: { enabled: isAuthenticated },
  });

  const itemCount = useMemo(() => {
    return cart?.itemCount ?? 0;
  }, [cart]);

  return (
    <CartContext.Provider value={{ cart, itemCount, isLoading, refetchCart: refetch }}>
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);
