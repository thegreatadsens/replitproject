export const C = {
  bg: '#0A0A0A',
  bgCard: '#141414',
  bgElevated: '#1E1E1E',
  primary: '#FF6B35',
  primaryLight: '#FF8C4E',
  primaryDark: '#E55A25',
  text: '#FFFFFF',
  textSecondary: '#9CA3AF',
  textMuted: '#6B7280',
  border: '#2A2A2A',
  borderLight: '#3A3A3A',
  success: '#22C55E',
  error: '#EF4444',
  warning: '#F59E0B',
  info: '#3B82F6',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0,0,0,0.6)',
  overlayLight: 'rgba(0,0,0,0.3)',
} as const;

export function formatPrice(amount: number, currency: string = 'PKR'): string {
  if (currency === 'PKR') return `Rs. ${Math.round(amount).toLocaleString()}`;
  if (currency === 'USD') return `$${amount.toFixed(2)}`;
  if (currency === 'EUR') return `€${amount.toFixed(2)}`;
  if (currency === 'GBP') return `£${amount.toFixed(2)}`;
  return `${currency} ${amount.toFixed(2)}`;
}

export const TAB_BAR_HEIGHT = 84;
export const WEB_TOP_INSET = 67;
