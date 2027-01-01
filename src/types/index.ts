export type FoodType = 'veg' | 'nonVeg' | 'egg';

export interface ProductVariant {
  id: string;
  label: string;
  quantity: number;
  price: number;
  mrp: number;
  inStock: boolean;
}

export interface Product {
  id: string;
  storeId: string;
  storeName: string;
  name: string;
  description: string;
  categoryId: string;
  subcategory: string;
  subcategoryId: string;
  image: string;
  gallery: string[];
  unit: string;
  price: number;
  mrp: number;
  inStock: boolean;
  isFeatured?: boolean;
  isBestseller?: boolean;
  isDailyEssential?: boolean;
  isSpecialOffer?: boolean;
  popularity: number;
  variants: ProductVariant[];
  foodType?: FoodType;
  tags?: string[];
}

export interface SubcategoryModel {
  id: string;
  categoryId: string;
  name: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
}

export interface CategoryModel {
  id: string;
  name: string;
  imageUrl: string;
  sectionId: string;
  sortOrder: number;
  isActive: boolean;
  subcategories: SubcategoryModel[];
  subtitle?: string;
}

export interface CategorySectionModel {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  isPromotional?: boolean;
}

export interface PromoBanner {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  categoryId?: string;
  accentColor?: string;
  badgeText?: string;
}

export interface CartItem {
  productId: string;
  storeId: string;
  storeName: string;
  variantId: string;
  variantLabel: string;
  name: string;
  image: string;
  price: number;
  mrp: number;
  quantity: number;
  maxStock: number;
}

export interface Address {
  id: string;
  label: 'Home' | 'Work' | 'Other' | string;
  fullName: string;
  phone: string;
  houseLine: string;
  street: string;
  building?: string;
  locality?: string;
  landmark?: string;
  city: string;
  pincode: string;
  isDefault: boolean;
  latitude?: number;
  longitude?: number;
}

export type OrderStatus =
  | 'placed'
  | 'preparing'
  | 'packed'
  | 'outForDelivery'
  | 'delivered'
  | 'cancelled';

export interface OrderItem {
  productId: string;
  storeId: string;
  variantId: string;
  variantLabel: string;
  name: string;
  image: string;
  price: number;
  mrp: number;
  quantity: number;
}

export interface OrderRefund {
  id: string;
  amountPaise: number;
  status: 'QUEUED' | 'PENDING' | 'PROCESSED' | 'FAILED';
  createdAt: string;
  updatedAt: string;
}

export interface OrderStoreSummary {
  id: string;
  storeId: string;
  storeName: string;
  pickupAddress?: string;
  status: string;
}

export interface OrderModel {
  id: string;
  orderNumber: string;
  createdAt: string;
  items: OrderItem[];
  subtotal: number;
  productDiscount: number;
  couponDiscount: number;
  deliveryCharge: number;
  finalTotal: number;
  paymentMethod: string;
  paymentStatus: 'PAID' | 'PENDING' | 'COD' | 'REFUNDED' | 'FAILED' | 'AUTHORIZED' | 'EXPIRED';
  paymentId?: string;
  couponCode?: string;
  deliveryAddress: Address;
  status: OrderStatus;
  rawStatus?: string;
  deliveryCode?: string;
  deliveryCodeExpiresAt?: string;
  isBackendOrder?: boolean;
  refunds?: OrderRefund[];
  stores?: OrderStoreSummary[];
  canRetryPayment?: boolean;
  paymentExpiresAt?: string;
}

export interface Coupon {
  code: string;
  title: string;
  description: string;
  discountType: 'flat' | 'percent';
  discountValue: number;
  minOrder: number;
  maxDiscount?: number;
}

export interface AppliedCoupon {
  code: string;
  name: string;
  discountType: string;
  amount: number;
  subtotalPaise: number;
  couponDiscountPaise: number;
  discountedSubtotalPaise: number;
}

export interface DynamicBanner {
  id: string;
  name: string;
  subtitle: string;
  imageUrl: string;
  target: string;
  sortOrder: number;
  isActive: boolean;
}

export interface AvailableCoupon {
  id?: string;
  code: string;
  name: string;
  description?: string;
  discountType: string;
  amount: number;
  minOrderAmount?: number;
  maxDiscountAmount?: number;
  expiresAt?: string;
  usageLimit?: number;
  perUserLimit?: number;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  isGuest?: boolean;
}

export interface FreeDeliveryConfig {
  enabled: boolean;
  minOrderAmount: number;
  deliveryFee: number;
}

export type ProductSortOption =
  | 'popularity'
  | 'priceLowToHigh'
  | 'priceHighToLow'
  | 'discount';
