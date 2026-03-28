import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

const en = {
  common: {
    search: 'Search',
    cancel: 'Cancel',
    confirm: 'Confirm',
    close: 'Close',
    loading: 'Loading...',
    error: 'Something went wrong',
    retry: 'Retry',
    save: 'Save',
    edit: 'Edit',
    delete: 'Delete',
    back: 'Back',
    next: 'Next',
    done: 'Done',
    seeAll: 'See All',
    noResults: 'No results found',
  },
  home: {
    tagline: 'Phones & Accessories',
  },
  product: {
    addToCart: 'Add to Cart',
    buyNow: 'Buy Now',
    addToWishlist: 'Add to Wishlist',
    inStock: 'In Stock',
    outOfStock: 'Out of Stock',
    reviews: 'Reviews',
    specifications: 'Specifications',
    relatedProducts: 'Related Products',
    selectVariant: 'Select Option',
    quantity: 'Quantity',
  },
  cart: {
    title: 'Cart',
    empty: 'Your cart is empty',
    checkout: 'Checkout',
    total: 'Total',
    subtotal: 'Subtotal',
    shipping: 'Shipping',
    discount: 'Discount',
    coupon: 'Coupon Code',
    applyCoupon: 'Apply',
    free: 'Free',
    remove: 'Remove',
  },
  checkout: {
    title: 'Checkout',
    selectAddress: 'Select Address',
    addAddress: 'Add Address',
    paymentMethod: 'Payment Method',
    placeOrder: 'Place Order',
    orderConfirmed: 'Order Confirmed!',
    orderPlacedMessage: 'Your order has been placed successfully.',
    viewOrders: 'View Orders',
  },
  orders: {
    title: 'Orders',
    empty: 'No orders yet',
    orderNumber: 'Order #{{id}}',
    trackOrder: 'Track Order',
    cancelOrder: 'Cancel Order',
    status: {
      placed: 'Order Placed',
      confirmed: 'Confirmed',
      processing: 'Processing',
      packed: 'Packed',
      shipped: 'Shipped',
      delivered: 'Delivered',
      cancelled: 'Cancelled',
    },
  },
  auth: {
    signIn: 'Sign In',
    signUp: 'Sign Up',
    signOut: 'Sign Out',
    email: 'Email',
    password: 'Password',
    fullName: 'Full Name',
    phone: 'Phone Number',
    forgotPassword: 'Forgot Password?',
    alreadyHaveAccount: 'Already have an account?',
    dontHaveAccount: "Don't have an account?",
    guestCheckout: 'Continue as Guest',
  },
  profile: {
    title: 'Profile',
    orders: 'My Orders',
    wishlist: 'Wishlist',
    addresses: 'Addresses',
    settings: 'Settings',
    language: 'Language',
    currency: 'Currency',
    notifications: 'Notifications',
    privacyPolicy: 'Privacy Policy',
    termsOfService: 'Terms of Service',
    version: 'Version {{version}}',
  },
  categories: {
    title: 'Categories',
    all: 'All',
  },
};

export type TranslationKeys = typeof en;

i18n
  .use(initReactI18next)
  .init({
    resources: { en: { translation: en } },
    lng: 'en',
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    compatibilityJSON: 'v4',
  });

export default i18n;
