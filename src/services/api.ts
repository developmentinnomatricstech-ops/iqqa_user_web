import {
  Address,
  AvailableCoupon,
  CategoryModel,
  CategorySectionModel,
  DynamicBanner,
  OrderModel,
  OrderRefund,
  OrderStatus,
  Product,
} from '../types';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL?.trim() || '/api/v1'
).replace(/\/+$/, '');

export const DEFAULT_COORDS = {
  latitude: 12.9716,
  longitude: 77.5946,
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | undefined | null): boolean {
  return Boolean(value && UUID_REGEX.test(value));
}

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function normalizePhoneForApi(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return phone.trim();
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export class ApiError extends Error {
  status: number;
  code: string;
  details: ApiErrorDetail[];
  retryAfterSeconds?: number;

  constructor(
    status: number,
    code: string,
    message: string,
    details: ApiErrorDetail[] = [],
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function parseRetryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const trimmed = header.trim();
  const numeric = Number(trimmed);
  if (Number.isFinite(numeric) && numeric > 0) {
    return Math.ceil(numeric);
  }
  const dateMs = Date.parse(trimmed);
  if (!Number.isNaN(dateMs)) {
    const diff = Math.ceil((dateMs - Date.now()) / 1000);
    return diff > 0 ? diff : undefined;
  }
  return undefined;
}

// In-memory JWT storage (per security guidance in API audit)
let accessToken: string | null = null;
let tokenEpoch = 0;
let refreshInFlight: Promise<boolean> | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
  tokenEpoch += 1;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getTokenEpoch(): number {
  return tokenEpoch;
}

async function parseJsonSafe(res: Response): Promise<unknown> {
  if (res.status === 204) return null;
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  auth?: boolean;
  credentials?: RequestCredentials;
  retryOn401?: boolean;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') {
      params.set(k, String(v));
    }
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

async function doRefresh(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  const startEpoch = tokenEpoch;
  refreshInFlight = (async () => {
    try {
      const res = await fetch(buildUrl('/auth/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ role: 'CUSTOMER', client: 'web' }),
      });
      if (!res.ok) {
        // Never wipe a newer token acquired via login/register while refresh was in flight
        if (tokenEpoch === startEpoch) {
          accessToken = null;
        }
        return false;
      }
      const payload = (await parseJsonSafe(res)) as {
        data?: { accessToken?: string };
      } | null;
      const nextToken = payload?.data?.accessToken ?? null;
      // Only apply refreshed token if no newer login/logout happened mid-flight
      if (tokenEpoch === startEpoch) {
        accessToken = nextToken;
        return Boolean(nextToken);
      }
      return Boolean(accessToken);
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const {
    method = 'GET',
    body,
    query,
    auth = false,
    credentials = 'include',
    retryOn401 = true,
  } = options;

  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth && accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

  let res: Response;
  try {
    res = await fetch(buildUrl(path, query), {
      method,
      headers,
      credentials,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the IQQA server. Check your connection.');
  }

  if (res.status === 401 && auth && retryOn401) {
    const startEpoch = tokenEpoch;
    const refreshed = await doRefresh();
    if (refreshed || tokenEpoch !== startEpoch) {
      if (accessToken) {
        return apiRequest<T>(path, { ...options, retryOn401: false });
      }
    }
  }

  const payload = (await parseJsonSafe(res)) as {
    data?: unknown;
    error?: { code?: string; message?: string; details?: ApiErrorDetail[] };
  } | null;

  if (!res.ok) {
    const err = payload?.error;
    const detailMsg = err?.details?.[0]?.message;
    throw new ApiError(
      res.status,
      err?.code || `HTTP_${res.status}`,
      detailMsg || err?.message || `Request failed (${res.status})`,
      err?.details || [],
      parseRetryAfter(res.headers.get('Retry-After')),
    );
  }

  return payload as T;
}

/* ==================== Backend DTO Types ==================== */

export interface BackendUser {
  id: string;
  role: string;
  name: string;
  email: string | null;
  phone: string | null;
}

export interface BackendSessionResponse {
  data: {
    user: BackendUser;
    accessToken: string;
  };
}

export interface BackendProfileResponse {
  data: BackendUser;
}

export interface BackendTaxonomyResponse {
  data: {
    groups: { id: string; name: string; sortOrder: number }[];
    categories: {
      id: string;
      name: string;
      parentId: string;
      sortOrder: number;
      imageUrl: string | null;
    }[];
    subcategories: {
      id: string;
      name: string;
      parentId: string;
      sortOrder: number;
      imageUrl: string | null;
    }[];
  };
}

export interface BackendListing {
  id: string;
  name: string;
  description?: string;
  categoryId: string;
  subcategoryId: string;
  subcategory: string;
  storeId: string;
  storeName: string;
  images: { url: string }[];
  variants: {
    id: string;
    label: string;
    pricePaise: number;
    mrpPaise: number;
    quantity: number;
  }[];
}

export interface BackendDiscoverResponse {
  data: BackendListing[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    serviceable: boolean;
  };
}

export interface BackendCartLine {
  productId: string;
  storeId: string;
  variantId: string;
  quantity: number;
}

export interface BackendAddressSnapshot {
  fullName: string;
  phone: string;
  line: string;
  pinCode: string;
  latitude: number;
  longitude: number;
}

export interface BackendCartValidationResponse {
  data: {
    items: {
      productId: string;
      storeId: string;
      variantId: string;
      status: 'AVAILABLE' | 'UNAVAILABLE' | 'OUT_OF_STOCK' | 'UNSERVICEABLE';
      stock?: number;
      pricePaise?: number;
      mrpPaise?: number;
    }[];
    deliveryPricing: {
      feePaise: number;
      freeThresholdPaise: number | null;
    } | null;
    deliveryStatus: 'AVAILABLE' | 'BLOCKED' | 'UNCONFIGURED' | 'ADDRESS_REQUIRED';
    pinServiceable: boolean | null;
  };
}

export interface BackendCheckoutSettings {
  codEnabled: boolean;
  onlineEnabled: boolean;
}

export interface BackendBanner {
  id: string;
  name: string;
  subtitle: string;
  imageUrl: string;
  target: string;
  sortOrder: number;
  isActive: boolean;
}

export interface BackendCouponRaw {
  id?: string;
  code: string;
  name?: string;
  title?: string;
  description?: string | null;
  discountType?: string;
  amount?: number;
  discountValue?: number;
  minOrderAmount?: number | null;
  minOrder?: number | null;
  minCartValue?: number | null;
  minSubtotal?: number | null;
  maxDiscount?: number | null;
  maxDiscountAmount?: number | null;
  expiresAt?: string | null;
  validUntil?: string | null;
  endDate?: string | null;
  usageLimit?: number | null;
  perUserLimit?: number | null;
}

export interface BackendCouponValidationResponse {
  data: {
    coupon: {
      code: string;
      name: string;
      discountType: string;
      amount: number;
    };
    subtotalPaise: number;
    couponDiscountPaise: number;
    discountedSubtotalPaise: number;
  };
}

export interface BackendQuoteResponse {
  data: {
    subtotalPaise: number;
    discountPaise: number;
    couponCode?: string | null;
    couponDiscountPaise?: number;
    deliveryFeePaise: number;
    totalPaise: number;
    totalSavingsPaise: number;
    codEnabled: boolean;
    onlineEnabled: boolean;
    stores: {
      storeId: string;
      storeName: string;
      items: {
        productId: string;
        variantId: string;
        name: string;
        label: string;
        image: string | null;
        quantity: number;
        pricePaise: number;
        mrpPaise: number;
      }[];
    }[];
  };
}

export interface BackendOrder {
  id: string;
  orderNumber: string;
  createdAt: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  subtotalPaise: number;
  discountPaise: number;
  couponCode?: string | null;
  couponDiscountPaise?: number;
  deliveryFeePaise: number;
  totalPaise: number;
  address: BackendAddressSnapshot;
  stores: {
    id: string;
    orderId: string;
    storeId: string;
    storeName: string;
    pickupAddress?: string;
    status: string;
    items: {
      productId: string;
      storeId: string;
      variantId: string;
      name: string;
      label: string;
      quantity: number;
      pricePaise: number;
      mrpPaise: number;
      image: string | null;
    }[];
  }[];
  refunds?: OrderRefund[];
}

export interface BackendPaymentViewResponse {
  data: {
    order: BackendOrder;
    expiresAt: string | null;
    canRetry: boolean;
    checkout: {
      keyId: string;
      orderId: string;
      amountPaise: number;
      currency: 'INR';
    } | null;
  };
}

export interface BackendDeliveryCodeResponse {
  data: {
    code: string;
    expiresAt: string;
  };
}

export interface DiscoverParams {
  latitude: number;
  longitude: number;
  query?: string;
  page?: number;
  categoryId?: string;
  subcategoryId?: string;
  storeId?: string;
  stock?: 'all' | 'available';
  offers?: boolean;
  minPaise?: number;
  maxPaise?: number;
  sort?: 'nearby' | 'price_asc' | 'price_desc' | 'discount';
  view?: 'home';
}

export interface BackendSellerServiceabilityResponse {
  data: {
    id: string;
    storeName: string;
    location: { latitude: number; longitude: number };
    radiusKm: number;
    isOpen: boolean;
    distanceKm: number;
    serviceable: boolean;
  };
}

/* ==================== API Endpoints ==================== */

export const iqqaApi = {
  health: () => apiRequest<{ data: { status: string } }>('/health'),

  // Auth & Profile
  requestOtp: (email: string, purpose: 'SIGNUP' | 'PASSWORD_RESET') =>
    apiRequest<{ data: { accepted: boolean } }>('/auth/otp/request', {
      method: 'POST',
      body: {
        email: email.trim().toLowerCase(),
        role: 'CUSTOMER',
        purpose,
      },
      credentials: 'include',
    }),

  verifySignupOtp: (email: string, otp: string) =>
    apiRequest<{ data: { verificationToken: string; expiresIn: number } }>(
      '/auth/otp/verify',
      {
        method: 'POST',
        body: {
          email: email.trim().toLowerCase(),
          role: 'CUSTOMER',
          purpose: 'SIGNUP',
          otp: otp.trim(),
        },
        credentials: 'include',
      },
    ),

  verifyPasswordResetOtp: (email: string, otp: string) =>
    apiRequest<{ data: { resetToken: string; expiresIn: number } }>(
      '/auth/otp/verify',
      {
        method: 'POST',
        body: {
          email: email.trim().toLowerCase(),
          role: 'CUSTOMER',
          purpose: 'PASSWORD_RESET',
          otp: otp.trim(),
        },
        credentials: 'include',
      },
    ),

  resetPasswordWithOtp: (input: {
    email: string;
    resetToken: string;
    newPassword: string;
  }) =>
    apiRequest<null>('/auth/password/reset', {
      method: 'POST',
      body: {
        email: input.email.trim().toLowerCase(),
        role: 'CUSTOMER',
        resetToken: input.resetToken,
        newPassword: input.newPassword,
      },
      credentials: 'include',
    }),

  register: async (input: {
    name: string;
    email?: string;
    phone?: string;
    password: string;
    verificationToken?: string;
  }) => {
    const body: Record<string, string> = {
      name: input.name.trim(),
      password: input.password,
      client: 'web',
    };
    if (input.email?.trim()) body.email = input.email.trim().toLowerCase();
    if (input.phone?.trim()) body.phone = normalizePhoneForApi(input.phone);
    if (input.verificationToken) body.verificationToken = input.verificationToken;

    const res = await apiRequest<BackendSessionResponse>('/auth/register', {
      method: 'POST',
      body,
      credentials: 'include',
    });
    setAccessToken(res.data.accessToken);
    return res.data;
  },

  login: async (identifier: string, password: string) => {
    const trimmed = identifier.trim();
    const idValue = trimmed.includes('@')
      ? trimmed.toLowerCase()
      : normalizePhoneForApi(trimmed);
    const res = await apiRequest<BackendSessionResponse>('/auth/login', {
      method: 'POST',
      body: {
        identifier: idValue,
        password,
        role: 'CUSTOMER',
        client: 'web',
      },
      credentials: 'include',
    });
    setAccessToken(res.data.accessToken);
    return res.data;
  },

  googleSignIn: async (idToken: string, password?: string) => {
    const body: { idToken: string; client: 'web'; password?: string } = {
      idToken,
      client: 'web',
    };
    if (password) {
      body.password = password;
    }
    const res = await apiRequest<BackendSessionResponse>('/auth/google', {
      method: 'POST',
      body,
      credentials: 'include',
    });
    setAccessToken(res.data.accessToken);
    return res.data;
  },

  refresh: async () => {
    const ok = await doRefresh();
    return ok;
  },

  logout: async () => {
    try {
      await apiRequest<null>('/auth/logout', {
        method: 'POST',
        body: { role: 'CUSTOMER', client: 'web' },
        credentials: 'include',
      });
    } finally {
      setAccessToken(null);
    }
  },

  forgotPassword: (identifier: string) => {
    const trimmed = identifier.trim();
    const idValue = trimmed.includes('@')
      ? trimmed.toLowerCase()
      : normalizePhoneForApi(trimmed);
    return apiRequest<{ data?: { message?: string } } | null>('/auth/forgot-password', {
      method: 'POST',
      body: {
        identifier: idValue,
        role: 'CUSTOMER',
        client: 'web',
      },
      credentials: 'include',
    });
  },

  me: () => apiRequest<BackendProfileResponse>('/auth/me', { auth: true }),

  updateMe: (updates: { name?: string; email?: string; phone?: string }) => {
    const body: Record<string, string> = {};
    if (updates.name?.trim()) body.name = updates.name.trim();
    if (updates.email?.trim()) body.email = updates.email.trim().toLowerCase();
    if (updates.phone?.trim()) body.phone = normalizePhoneForApi(updates.phone);
    return apiRequest<BackendProfileResponse>('/auth/me', {
      method: 'PATCH',
      body,
      auth: true,
    });
  },

  // Catalog (sends bearer token when signed in; allows public browsing if backend permits)
  getTaxonomy: (auth = true) =>
    apiRequest<BackendTaxonomyResponse>('/catalog/taxonomy', {
      auth,
      retryOn401: auth,
    }),

  discover: (params: DiscoverParams, auth = true) =>
    apiRequest<BackendDiscoverResponse>('/catalog/discover', {
      auth,
      retryOn401: auth,
      query: { ...params },
    }),

  discoverById: (productId: string, params: DiscoverParams, auth = true) =>
    apiRequest<{ data: BackendListing }>(`/catalog/discover/${productId}`, {
      auth,
      retryOn401: auth,
      query: { ...params },
    }),

  getBanners: () =>
    apiRequest<{ data: BackendBanner[] }>('/catalog/banners', {
      auth: false,
      retryOn401: false,
    }),

  getCoupons: () =>
    apiRequest<{ data: BackendCouponRaw[] }>('/catalog/coupons', {
      auth: false,
      retryOn401: false,
    }),

  validateCoupon: (input: {
    couponCode: string;
    items: BackendCartLine[];
    address?: { latitude: number; longitude: number; pinCode: string } | null;
  }) => {
    const body: Record<string, unknown> = {
      couponCode: input.couponCode.trim().toUpperCase(),
      items: input.items,
    };
    if (input.address) {
      body.address = input.address;
    }
    return apiRequest<BackendCouponValidationResponse>('/cart/coupon/validate', {
      method: 'POST',
      auth: true,
      body,
    });
  },

  getSellerServiceability: (sellerId: string, latitude: number, longitude: number) =>
    apiRequest<BackendSellerServiceabilityResponse>(
      `/sellers/${sellerId}/serviceability`,
      {
        auth: true,
        query: { latitude, longitude },
      },
    ),

  // Cart & Checkout
  validateCart: (
    address: { latitude: number; longitude: number; pinCode: string } | null,
    items: BackendCartLine[],
  ) =>
    apiRequest<BackendCartValidationResponse>('/cart/validate', {
      method: 'POST',
      auth: true,
      body: { address, items },
    }),

  getCheckoutSettings: () =>
    apiRequest<{ data: BackendCheckoutSettings }>('/checkout/settings', {
      auth: true,
    }),

  getCheckoutQuote: (
    address: BackendAddressSnapshot,
    items: BackendCartLine[],
    couponCode?: string,
  ) => {
    const body: Record<string, unknown> = { address, items };
    const cleanCode = couponCode?.trim().toUpperCase();
    if (cleanCode) body.couponCode = cleanCode;
    return apiRequest<BackendQuoteResponse>('/checkout/quote', {
      method: 'POST',
      auth: true,
      body,
    });
  },

  placeCodOrder: (input: {
    requestId: string;
    address: BackendAddressSnapshot;
    items: BackendCartLine[];
    expectedTotalPaise: number;
    quotedItems: {
      storeId: string;
      variantId: string;
      pricePaise: number;
      mrpPaise?: number;
    }[];
    couponCode?: string;
  }) => {
    const { couponCode, ...rest } = input;
    const body: Record<string, unknown> = {
      ...rest,
      paymentMethod: 'COD',
    };
    const cleanCode = couponCode?.trim().toUpperCase();
    if (cleanCode) body.couponCode = cleanCode;
    return apiRequest<{ data: BackendOrder }>('/orders', {
      method: 'POST',
      auth: true,
      body,
    });
  },

  // Razorpay Payments
  initiateRazorpayPayment: (input: {
    requestId: string;
    address: BackendAddressSnapshot;
    items: BackendCartLine[];
    expectedTotalPaise: number;
    quotedItems: {
      storeId: string;
      variantId: string;
      pricePaise: number;
      mrpPaise?: number;
    }[];
    couponCode?: string;
  }) => {
    const { couponCode, ...rest } = input;
    const body: Record<string, unknown> = {
      ...rest,
      paymentMethod: 'RAZORPAY',
    };
    const cleanCode = couponCode?.trim().toUpperCase();
    if (cleanCode) body.couponCode = cleanCode;
    return apiRequest<BackendPaymentViewResponse>('/checkout/payment', {
      method: 'POST',
      auth: true,
      body,
    });
  },

  recoverRazorpayPayment: (requestId: string) =>
    apiRequest<BackendPaymentViewResponse>('/checkout/payment', {
      auth: true,
      query: { requestId },
    }),

  getOrderPayment: (orderId: string) =>
    apiRequest<BackendPaymentViewResponse>(`/orders/${orderId}/payment`, {
      auth: true,
    }),

  retryOrderPayment: (orderId: string) =>
    apiRequest<BackendPaymentViewResponse>(`/orders/${orderId}/payment/retry`, {
      method: 'POST',
      auth: true,
    }),

  verifyOrderPayment: (
    orderId: string,
    payload: {
      razorpayOrderId: string;
      razorpayPaymentId: string;
      signature: string;
    },
  ) =>
    apiRequest<BackendPaymentViewResponse>(`/orders/${orderId}/payment/verify`, {
      method: 'POST',
      auth: true,
      body: payload,
    }),

  // Orders
  getOrders: () =>
    apiRequest<{ data: BackendOrder[] }>('/orders', { auth: true }),

  generateDeliveryCode: (orderId: string) =>
    apiRequest<BackendDeliveryCodeResponse>(`/orders/${orderId}/delivery-code`, {
      method: 'POST',
      auth: true,
    }),
};

/* ==================== DTO Mappers ==================== */

const FALLBACK_IMAGE = '/assets/images/iqqa_logo_2.png';

export function mapTaxonomy(raw: BackendTaxonomyResponse['data']): {
  sections: CategorySectionModel[];
  categories: CategoryModel[];
} {
  const groups = Array.isArray(raw?.groups) ? raw.groups : [];
  const rawCategories = Array.isArray(raw?.categories) ? raw.categories : [];
  const rawSubcategories = Array.isArray(raw?.subcategories) ? raw.subcategories : [];

  const sections: CategorySectionModel[] = [...groups]
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .map((g) => ({
      id: g.id,
      name: g.name,
      sortOrder: g.sortOrder ?? 0,
      isActive: true,
    }));

  const categories: CategoryModel[] = [...rawCategories]
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .map((c) => {
      const subs = rawSubcategories
        .filter((s) => s.parentId === c.id)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        .map((s) => ({
          id: s.id,
          categoryId: c.id,
          name: s.name,
          imageUrl: s.imageUrl || FALLBACK_IMAGE,
          sortOrder: s.sortOrder ?? 0,
          isActive: true,
        }));
      return {
        id: c.id,
        name: c.name,
        imageUrl: c.imageUrl || FALLBACK_IMAGE,
        sectionId: c.parentId,
        sortOrder: c.sortOrder ?? 0,
        isActive: true,
        subcategories: subs,
      };
    });

  return { sections, categories };
}

export function mapListingToProduct(item: BackendListing): Product {
  const rawVariants = Array.isArray(item.variants) ? item.variants : [];
  const variants = rawVariants.map((v) => ({
    id: v.id,
    label: v.label,
    quantity: v.quantity ?? 0,
    price: paiseToRupees(v.pricePaise ?? 0),
    mrp: paiseToRupees(v.mrpPaise ?? 0),
    inStock: (v.quantity ?? 0) > 0,
  }));
  const first = variants[0] ?? {
    id: item.id,
    label: '1 unit',
    quantity: 0,
    price: 0,
    mrp: 0,
    inStock: false,
  };
  const gallery =
    item.images && item.images.length > 0
      ? item.images.map((img) => img.url)
      : [FALLBACK_IMAGE];

  return {
    id: item.id,
    storeId: item.storeId,
    storeName: item.storeName,
    name: item.name,
    description: item.description || '',
    categoryId: item.categoryId,
    subcategory: item.subcategory,
    subcategoryId: item.subcategoryId,
    image: gallery[0],
    gallery,
    unit: first.label,
    price: first.price,
    mrp: first.mrp,
    inStock: variants.some((v) => v.inStock),
    isSpecialOffer: first.mrp > first.price,
    popularity: 50,
    variants,
  };
}

function mapOrderStatus(raw: string): OrderStatus {
  const s = raw.toUpperCase();
  switch (s) {
    case 'PLACED':
    case 'PENDING':
    case 'CONFIRMED':
      return 'placed';
    case 'PREPARING':
    case 'ACCEPTED':
      return 'preparing';
    case 'PACKED':
    case 'READY_FOR_PICKUP':
      return 'packed';
    case 'OUT_FOR_DELIVERY':
    case 'PICKED_UP':
      return 'outForDelivery';
    case 'DELIVERED':
    case 'COMPLETED':
      return 'delivered';
    case 'CANCELLED':
    case 'FAILED':
    case 'EXPIRED':
      return 'cancelled';
    default:
      return 'placed';
  }
}

function mapPaymentStatus(raw: string): OrderModel['paymentStatus'] {
  const s = raw.toUpperCase();
  if (
    s === 'PAID' ||
    s === 'CAPTURED' ||
    s === 'SUCCEEDED'
  ) {
    return 'PAID';
  }
  if (s === 'REFUNDED' || s === 'PARTIALLY_REFUNDED') return 'REFUNDED';
  if (s === 'FAILED') return 'FAILED';
  if (s === 'EXPIRED') return 'EXPIRED';
  if (s === 'AUTHORIZED') return 'AUTHORIZED';
  if (s === 'COD') return 'COD';
  return 'PENDING';
}

export function mapBanner(raw: BackendBanner): DynamicBanner {
  return {
    id: raw.id,
    name: raw.name ?? '',
    subtitle: raw.subtitle ?? '',
    imageUrl: raw.imageUrl ?? '',
    target: (raw.target ?? '').trim(),
    sortOrder: raw.sortOrder ?? 0,
    isActive: raw.isActive !== false,
  };
}

export function mapCoupon(raw: BackendCouponRaw): AvailableCoupon {
  const minRaw =
    raw.minOrderAmount ?? raw.minOrder ?? raw.minCartValue ?? raw.minSubtotal ?? undefined;
  const maxRaw = raw.maxDiscountAmount ?? raw.maxDiscount ?? undefined;
  const expRaw = raw.expiresAt ?? raw.validUntil ?? raw.endDate ?? undefined;
  return {
    id: raw.id,
    code: String(raw.code || '').trim().toUpperCase(),
    name: raw.name || raw.title || raw.code,
    description: raw.description ?? undefined,
    discountType: String(raw.discountType || 'Fixed'),
    amount: Number(raw.amount ?? raw.discountValue ?? 0),
    minOrderAmount: typeof minRaw === 'number' && minRaw > 0 ? minRaw : undefined,
    maxDiscountAmount: typeof maxRaw === 'number' && maxRaw > 0 ? maxRaw : undefined,
    expiresAt: expRaw || undefined,
    usageLimit: typeof raw.usageLimit === 'number' ? raw.usageLimit : undefined,
    perUserLimit: typeof raw.perUserLimit === 'number' ? raw.perUserLimit : undefined,
  };
}

export function mapBackendOrder(
  o: BackendOrder,
  extra?: { canRetry?: boolean; expiresAt?: string | null },
): OrderModel {
  const items = o.stores.flatMap((store) =>
    store.items.map((it) => ({
      productId: it.productId,
      storeId: it.storeId || store.storeId,
      variantId: it.variantId,
      variantLabel: it.label,
      name: it.name,
      image: it.image || FALLBACK_IMAGE,
      price: paiseToRupees(it.pricePaise),
      mrp: paiseToRupees(it.mrpPaise),
      quantity: it.quantity,
    })),
  );

  const address: Address = {
    id: `addr-${o.id}`,
    label: 'Delivery',
    fullName: o.address.fullName,
    phone: o.address.phone,
    houseLine: o.address.line,
    street: '',
    city: '',
    pincode: o.address.pinCode,
    isDefault: false,
    latitude: o.address.latitude,
    longitude: o.address.longitude,
  };

  return {
    id: o.id,
    orderNumber: o.orderNumber,
    createdAt: o.createdAt,
    items,
    subtotal: paiseToRupees(o.subtotalPaise),
    productDiscount: paiseToRupees(o.discountPaise),
    couponCode: o.couponCode ?? undefined,
    couponDiscount: paiseToRupees(o.couponDiscountPaise ?? 0),
    deliveryCharge: paiseToRupees(o.deliveryFeePaise),
    finalTotal: paiseToRupees(o.totalPaise),
    paymentMethod:
      o.paymentMethod.toUpperCase() === 'RAZORPAY'
        ? 'UPI / Online Pay (Razorpay)'
        : 'Cash on Delivery',
    paymentStatus: mapPaymentStatus(o.paymentStatus),
    deliveryAddress: address,
    status: mapOrderStatus(o.status),
    rawStatus: o.status,
    isBackendOrder: true,
    refunds: o.refunds ?? [],
    stores: o.stores.map((s) => ({
      id: s.id,
      storeId: s.storeId,
      storeName: s.storeName,
      pickupAddress: s.pickupAddress,
      status: s.status,
    })),
    canRetryPayment: extra?.canRetry,
    paymentExpiresAt: extra?.expiresAt ?? undefined,
  };
}

export function buildAddressSnapshot(address: Address): BackendAddressSnapshot {
  const line = [address.houseLine, address.building, address.street, address.locality, address.city]
    .map((p) => p?.trim())
    .filter(Boolean)
    .join(', ');
  const pinDigits = address.pincode.replace(/\D/g, '').slice(0, 6);
  return {
    fullName: address.fullName.trim() || 'IQQA Customer',
    phone: normalizePhoneForApi(address.phone || '+919876543210'),
    line: line || address.houseLine || 'Address',
    pinCode: pinDigits.length === 6 && pinDigits[0] !== '0' ? pinDigits : '560001',
    latitude: address.latitude ?? DEFAULT_COORDS.latitude,
    longitude: address.longitude ?? DEFAULT_COORDS.longitude,
  };
}
