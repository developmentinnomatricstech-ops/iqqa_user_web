import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { DEFAULT_ADDRESSES, FREE_DELIVERY_CONFIG } from '../data/catalog';
import {
  Address,
  AppliedCoupon,
  AvailableCoupon,
  CartItem,
  CategoryModel,
  CategorySectionModel,
  DynamicBanner,
  OrderModel,
  Product,
  ProductVariant,
  UserProfile,
} from '../types';
import {
  ApiError,
  DEFAULT_COORDS,
  iqqaApi,
  isUuid,
  mapBackendOrder,
  mapBanner,
  mapCoupon,
  mapListingToProduct,
  mapTaxonomy,
  setAccessToken,
} from '../services/api';
import {
  consumeGoogleRedirectResult,
  signInWithGooglePopup,
  signOutFirebase,
} from '../services/firebase';

const STORAGE_KEYS = {
  cart: 'iqqa_web_cart',
  addresses: 'iqqa_web_addresses',
  selectedAddress: 'iqqa_web_selected_address',
  favorites: 'iqqa_web_favorites',
  recentSearches: 'iqqa_web_recent_searches',
  user: 'iqqa_web_user',
  checkoutIntent: 'iqqa_continue_to_checkout',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode restriction errors
  }
}

function readSessionFlag(key: string): boolean {
  try {
    return sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeSessionFlag(key: string, enabled: boolean): void {
  try {
    if (enabled) sessionStorage.setItem(key, '1');
    else sessionStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

interface RegisterInput {
  name: string;
  email?: string;
  phone?: string;
  password: string;
  verificationToken?: string;
}

interface AppContextValue {
  // Backend / Auth state
  isBackendAuth: boolean;
  authReady: boolean;
  catalogLoading: boolean;
  catalogError: string | null;
  catalogRequiresAuth: boolean;
  catalogServiceable: boolean | null;
  categories: CategoryModel[];
  categorySections: CategorySectionModel[];
  products: Product[];
  banners: DynamicBanner[];
  bannersLoading: boolean;
  coupons: AvailableCoupon[];
  couponsLoading: boolean;
  refreshCoupons: () => Promise<void>;
  refreshCatalog: () => Promise<void>;
  refreshOrders: () => Promise<void>;

  // User
  user: UserProfile;
  updateUser: (updates: Partial<UserProfile>) => Promise<{ ok: boolean; message: string }>;
  loginWithPassword: (
    identifier: string,
    password: string,
  ) => Promise<{ ok: boolean; message: string }>;
  loginWithGoogle: (opts?: {
    idToken?: string;
    password?: string;
  }) => Promise<{
    ok: boolean;
    message: string;
    cancelled?: boolean;
    linkRequired?: boolean;
    idToken?: string;
    email?: string;
  }>;
  registerAccount: (input: RegisterInput) => Promise<{ ok: boolean; message: string; code?: string }>;
  logoutDemo: (opts?: { clearCart?: boolean }) => Promise<void>;

  // Cart (persisted in browser localStorage, live UUID items only)
  cart: CartItem[];
  totalItemCount: number;
  subtotal: number;
  mrpTotal: number;
  productDiscount: number;
  deliveryFee: number;
  finalTotal: number;
  freeDeliveryRemaining: number;
  freeDeliveryUnlocked: boolean;
  addToCart: (product: Product, variant?: ProductVariant) => void;
  incrementItem: (productId: string, variantId: string) => void;
  decrementItem: (productId: string, variantId?: string) => void;
  removeItem: (productId: string, variantId: string) => void;
  clearCart: () => void;
  getProductQuantity: (productId: string, variantId?: string) => number;

  // Coupons (in-memory only, validated strictly by backend)
  appliedCoupon: AppliedCoupon | null;
  couponLoading: boolean;
  couponError: string | null;
  applyCoupon: (code: string) => Promise<{ ok: boolean; message: string }>;
  removeCoupon: () => void;

  // Addresses
  addresses: Address[];
  selectedAddress: Address | null;
  selectAddress: (id: string) => void;
  addAddress: (addr: Omit<Address, 'id'>) => Address;
  updateAddress: (addr: Address) => void;
  deleteAddress: (id: string) => void;

  // Orders (live backend only)
  orders: OrderModel[];
  ordersLoading: boolean;
  upsertBackendOrder: (order: OrderModel) => void;
  reorder: (order: OrderModel) => void;
  generateDeliveryCode: (
    orderId: string,
  ) => Promise<{ ok: boolean; code?: string; expiresAt?: string; message?: string }>;

  // Favorites & Searches
  favorites: string[];
  toggleFavorite: (productId: string) => void;
  recentSearches: string[];
  addRecentSearch: (term: string) => void;
  clearRecentSearches: () => void;

  // UI
  toastMessage: string | null;
  showToast: (message: string) => void;
  addressModalOpen: boolean;
  addressModalStartAdding: boolean;
  setAddressModalOpen: (open: boolean) => void;
  openAddressModal: (startAdding?: boolean) => void;
  authModalOpen: boolean;
  authModalTab: 'login' | 'register';
  openAuthModal: (tab?: 'login' | 'register', opts?: { continueToCheckout?: boolean }) => void;
  closeAuthModal: () => void;
  logoutModalOpen: boolean;
  openLogoutModal: () => void;
  closeLogoutModal: () => void;
  consumeCheckoutRedirect: () => boolean;
}

const DEFAULT_USER: UserProfile = {
  id: 'usr-guest',
  name: 'IQQA Shopper',
  email: '',
  phone: '',
  isGuest: true,
};

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile>(() => readJson(STORAGE_KEYS.user, DEFAULT_USER));
  const [isBackendAuth, setIsBackendAuth] = useState(false);
  const [authReady, setAuthReady] = useState(false);

  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogRequiresAuth, setCatalogRequiresAuth] = useState(false);
  const [catalogServiceable, setCatalogServiceable] = useState<boolean | null>(null);
  const [categories, setCategories] = useState<CategoryModel[]>([]);
  const [categorySections, setCategorySections] = useState<CategorySectionModel[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [banners, setBanners] = useState<DynamicBanner[]>([]);
  const [bannersLoading, setBannersLoading] = useState(true);
  const [coupons, setCoupons] = useState<AvailableCoupon[]>([]);
  const [couponsLoading, setCouponsLoading] = useState(true);
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const couponReqSeqRef = useRef(0);

  // Guards prevent slow mount refresh()/catalog calls from overwriting a newer login/logout
  const authEpochRef = useRef(0);
  const catalogReqSeqRef = useRef(0);
  const redirectExchangeDoneRef = useRef(false);
  const prevCoordsRef = useRef<string | null>(null);

  // Purge any old non-UUID demo/preview items from localStorage so live checkout never breaks
  const [cart, setCart] = useState<CartItem[]>(() => {
    const saved = readJson<CartItem[]>(STORAGE_KEYS.cart, []);
    return saved.filter(
      (i) => isUuid(i.productId) && isUuid(i.storeId) && isUuid(i.variantId),
    );
  });
  const [addresses, setAddresses] = useState<Address[]>(() =>
    readJson(STORAGE_KEYS.addresses, DEFAULT_ADDRESSES),
  );
  const [selectedAddressId, setSelectedAddressId] = useState<string>(() =>
    readJson(STORAGE_KEYS.selectedAddress, DEFAULT_ADDRESSES[0].id),
  );
  const [orders, setOrders] = useState<OrderModel[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const [favorites, setFavorites] = useState<string[]>(() => {
    const saved = readJson<string[]>(STORAGE_KEYS.favorites, []);
    return saved.filter((id) => isUuid(id));
  });
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    readJson(STORAGE_KEYS.recentSearches, []),
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [addressModalOpen, setAddressModalOpenState] = useState(false);
  const [addressModalStartAdding, setAddressModalStartAdding] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register'>('login');
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [continueToCheckoutAfterAuth, setContinueToCheckoutAfterAuth] = useState<boolean>(() =>
    readSessionFlag(STORAGE_KEYS.checkoutIntent),
  );

  const setAddressModalOpen = useCallback((open: boolean) => {
    setAddressModalOpenState(open);
    if (!open) setAddressModalStartAdding(false);
  }, []);

  const openAddressModal = useCallback((startAdding = false) => {
    setAddressModalStartAdding(startAdding);
    setAddressModalOpenState(true);
  }, []);

  useEffect(() => writeJson(STORAGE_KEYS.user, user), [user]);
  useEffect(() => writeJson(STORAGE_KEYS.cart, cart), [cart]);
  useEffect(() => writeJson(STORAGE_KEYS.addresses, addresses), [addresses]);
  useEffect(() => writeJson(STORAGE_KEYS.selectedAddress, selectedAddressId), [selectedAddressId]);
  useEffect(() => writeJson(STORAGE_KEYS.favorites, favorites), [favorites]);
  useEffect(() => writeJson(STORAGE_KEYS.recentSearches, recentSearches), [recentSearches]);
  useEffect(
    () => writeSessionFlag(STORAGE_KEYS.checkoutIntent, continueToCheckoutAfterAuth),
    [continueToCheckoutAfterAuth],
  );

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const selectedAddress = useMemo(() => {
    return (
      addresses.find((a) => a.id === selectedAddressId) ??
      addresses.find((a) => a.isDefault) ??
      addresses[0] ??
      null
    );
  }, [addresses, selectedAddressId]);

  const activeCoords = useMemo(() => {
    return {
      latitude: selectedAddress?.latitude ?? DEFAULT_COORDS.latitude,
      longitude: selectedAddress?.longitude ?? DEFAULT_COORDS.longitude,
    };
  }, [selectedAddress?.latitude, selectedAddress?.longitude]);

  const loadLiveCatalog = useCallback(
    async (coords?: { latitude: number; longitude: number }, useAuth = isBackendAuth) => {
      const loc = coords ?? activeCoords;
      const reqId = ++catalogReqSeqRef.current;
      const startAuthEpoch = authEpochRef.current;
      setCatalogLoading(true);
      setCatalogError(null);
      try {
        const [taxRes, firstPage] = await Promise.all([
          iqqaApi.getTaxonomy(useAuth),
          iqqaApi.discover(
            {
              latitude: loc.latitude,
              longitude: loc.longitude,
              page: 1,
              stock: 'all',
            },
            useAuth,
          ),
        ]);
        // Discard stale response if another request or auth change happened meanwhile
        if (reqId !== catalogReqSeqRef.current || startAuthEpoch !== authEpochRef.current) {
          return;
        }
        const mappedTax = mapTaxonomy(taxRes.data);
        const listings = Array.isArray(firstPage.data) ? [...firstPage.data] : [];

        const totalPages = Math.min(
          4,
          Math.ceil((firstPage.meta?.total ?? listings.length) / (firstPage.meta?.pageSize || 20)),
        );
        if (totalPages > 1) {
          const extra = await Promise.all(
            Array.from({ length: totalPages - 1 }, (_, i) =>
              iqqaApi.discover(
                {
                  latitude: loc.latitude,
                  longitude: loc.longitude,
                  page: i + 2,
                  stock: 'all',
                },
                useAuth,
              ),
            ),
          );
          if (reqId !== catalogReqSeqRef.current || startAuthEpoch !== authEpochRef.current) {
            return;
          }
          for (const pageRes of extra) {
            if (Array.isArray(pageRes.data)) listings.push(...pageRes.data);
          }
        }

        setCategorySections(mappedTax.sections);
        setCategories(mappedTax.categories);
        setProducts(listings.map(mapListingToProduct));
        setCatalogServiceable(firstPage.meta?.serviceable ?? null);
        setCatalogRequiresAuth(false);
        setCatalogError(null);
      } catch (err) {
        if (reqId !== catalogReqSeqRef.current || startAuthEpoch !== authEpochRef.current) {
          return;
        }
        if (err instanceof ApiError && err.status === 401) {
          setCatalogRequiresAuth(true);
          if (useAuth) {
            setIsBackendAuth(false);
            setAccessToken(null);
            setUser(DEFAULT_USER);
            setOrders([]);
            showToast('Your session expired. Please sign in again.');
          }
          setCategories([]);
          setCategorySections([]);
          setProducts([]);
        } else {
          const msg =
            err instanceof Error && err.message
              ? err.message
              : 'Could not load store catalog. Please try again.';
          setCatalogError(msg);
          if (useAuth) {
            showToast(msg);
          }
        }
      } finally {
        if (reqId === catalogReqSeqRef.current) {
          setCatalogLoading(false);
        }
      }
    },
    [activeCoords, isBackendAuth, showToast],
  );

  const refreshOrders = useCallback(async () => {
    if (!isBackendAuth) return;
    setOrdersLoading(true);
    try {
      const res = await iqqaApi.getOrders();
      setOrders(res.data.map((o) => mapBackendOrder(o)));
    } catch (err) {
      if (err instanceof ApiError && err.status !== 401) {
        showToast(err.message);
      }
    } finally {
      setOrdersLoading(false);
    }
  }, [isBackendAuth, showToast]);

  const bootstrapBackendData = useCallback(
    async (coords?: { latitude: number; longitude: number }) => {
      await loadLiveCatalog(coords, true);
      setOrdersLoading(true);
      try {
        const res = await iqqaApi.getOrders();
        setOrders(res.data.map((o) => mapBackendOrder(o)));
      } catch {
        // Keep existing orders on transient error
      } finally {
        setOrdersLoading(false);
      }
    },
    [loadLiveCatalog],
  );

  // Restore web session via HttpOnly refresh cookie on initial load,
  // and complete any pending Google redirect sign-in first.
  // Guard with authEpochRef so a slow mount refresh never wipes out a fresh login.
  useEffect(() => {
    let cancelled = false;
    const mountEpoch = authEpochRef.current;
    (async () => {
      try {
        try {
          const redirectRes = await consumeGoogleRedirectResult();
          if (redirectRes && redirectRes.idToken && !redirectExchangeDoneRef.current) {
            redirectExchangeDoneRef.current = true;
            const session = await iqqaApi.googleSignIn(redirectRes.idToken);
            if (authEpochRef.current !== mountEpoch) return;
            authEpochRef.current += 1;
            const u = session.user;
            setUser({
              id: u.id,
              name: u.name,
              email: u.email ?? redirectRes.email,
              phone: u.phone ?? '',
              isGuest: false,
            });
            setIsBackendAuth(true);
            setCatalogRequiresAuth(false);
            setAuthModalOpen(false);
            openAddressModal(true);
            const firstName = u.name.split(' ')[0] || 'there';
            showToast(`Welcome, ${firstName}! Please mark your delivery location.`);
            await bootstrapBackendData();
            return;
          }
        } catch (redirectErr) {
          if (!cancelled && authEpochRef.current === mountEpoch) {
            if (
              redirectErr instanceof ApiError &&
              redirectErr.status === 409 &&
              redirectErr.code === 'GOOGLE_LINK_REQUIRED'
            ) {
              setAuthModalTab('login');
              setAuthModalOpen(true);
              showToast('Account already exists. Please sign in with your password to continue.');
            } else if (redirectErr instanceof ApiError) {
              showToast(redirectErr.message);
            } else {
              showToast('Google Sign-In redirect failed. Open in Chrome, Edge, or Safari and try again.');
            }
          }
        }

        const refreshed = await iqqaApi.refresh();
        if (cancelled || authEpochRef.current !== mountEpoch) return;
        if (!refreshed) {
          setIsBackendAuth(false);
          setUser(DEFAULT_USER);
          await loadLiveCatalog(activeCoords, false);
          return;
        }
        const profileRes = await iqqaApi.me();
        if (cancelled || authEpochRef.current !== mountEpoch) return;
        const p = profileRes.data;
        authEpochRef.current += 1;
        setUser({
          id: p.id,
          name: p.name,
          email: p.email ?? '',
          phone: p.phone ?? '',
          isGuest: false,
        });
        setIsBackendAuth(true);
        setCatalogRequiresAuth(false);
        await bootstrapBackendData();
      } catch {
        if (!cancelled && authEpochRef.current === mountEpoch) {
          setAccessToken(null);
          setIsBackendAuth(false);
          setUser(DEFAULT_USER);
          await loadLiveCatalog(activeCoords, false);
        }
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-fetch live catalog only when delivery coordinates actually change
  // (avoids duplicate startup requests against the 120 req/min/IP public rate limit)
  useEffect(() => {
    const coordsKey = `${activeCoords.latitude.toFixed(6)},${activeCoords.longitude.toFixed(6)}`;
    if (!authReady) {
      prevCoordsRef.current = coordsKey;
      return;
    }
    if (prevCoordsRef.current === coordsKey) return;
    prevCoordsRef.current = coordsKey;
    if (!isBackendAuth && catalogRequiresAuth) return;
    void loadLiveCatalog(activeCoords, isBackendAuth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCoords.latitude, activeCoords.longitude, authReady]);

  const loadBanners = useCallback(async () => {
    setBannersLoading(true);
    try {
      const res = await iqqaApi.getBanners();
      const raw = Array.isArray(res.data) ? res.data : [];
      // Preserve exact backend order; only include active banners
      setBanners(raw.map(mapBanner).filter((b) => b.isActive));
    } catch {
      setBanners([]);
    } finally {
      setBannersLoading(false);
    }
  }, []);

  const refreshCoupons = useCallback(async () => {
    setCouponsLoading(true);
    try {
      const res = await iqqaApi.getCoupons();
      const raw = Array.isArray(res.data) ? res.data : [];
      setCoupons(raw.map(mapCoupon).filter((c) => Boolean(c.code)));
    } catch {
      setCoupons([]);
    } finally {
      setCouponsLoading(false);
    }
  }, []);

  // Load dynamic homepage banners and available coupons on mount (public, guest + auth)
  useEffect(() => {
    void loadBanners();
    void refreshCoupons();
  }, [loadBanners, refreshCoupons]);

  const removeCoupon = useCallback(() => {
    couponReqSeqRef.current += 1;
    setAppliedCoupon(null);
    setCouponError(null);
  }, []);

  const applyCoupon = useCallback(
    async (rawCode: string): Promise<{ ok: boolean; message: string }> => {
      const code = rawCode.trim().toUpperCase();
      if (!code) {
        const msg = 'Please enter a coupon code.';
        setCouponError(msg);
        return { ok: false, message: msg };
      }
      if (!isBackendAuth || user.isGuest) {
        const msg = 'Please log in to apply a coupon.';
        setCouponError(msg);
        openAuthModal('login');
        return { ok: false, message: msg };
      }
      if (cart.length === 0) {
        const msg = 'Add items to your cart before applying a coupon.';
        setCouponError(msg);
        return { ok: false, message: msg };
      }

      const reqSeq = ++couponReqSeqRef.current;
      setCouponLoading(true);
      setCouponError(null);
      try {
        const items = cart.map((item) => ({
          productId: item.productId,
          storeId: item.storeId,
          variantId: item.variantId,
          quantity: item.quantity,
        }));
        const address =
          selectedAddress && selectedAddress.pincode.replace(/\D/g, '').length === 6
            ? {
                latitude: selectedAddress.latitude ?? DEFAULT_COORDS.latitude,
                longitude: selectedAddress.longitude ?? DEFAULT_COORDS.longitude,
                pinCode: selectedAddress.pincode.replace(/\D/g, '').slice(0, 6),
              }
            : null;
        const res = await iqqaApi.validateCoupon({
          couponCode: code,
          items,
          address,
        });
        if (reqSeq !== couponReqSeqRef.current) {
          return { ok: false, message: '' };
        }
        const d = res.data;
        setAppliedCoupon({
          code: d.coupon.code,
          name: d.coupon.name,
          discountType: d.coupon.discountType,
          amount: d.coupon.amount,
          subtotalPaise: d.subtotalPaise,
          couponDiscountPaise: d.couponDiscountPaise,
          discountedSubtotalPaise: d.discountedSubtotalPaise,
        });
        setCouponError(null);
        showToast(`Coupon ${d.coupon.code} applied!`);
        return { ok: true, message: `Coupon ${d.coupon.code} applied.` };
      } catch (err) {
        if (reqSeq !== couponReqSeqRef.current) {
          return { ok: false, message: '' };
        }
        setAppliedCoupon(null);
        const msg =
          err instanceof ApiError
            ? err.message
            : 'Could not validate coupon. Please try again.';
        setCouponError(msg);
        return { ok: false, message: msg };
      } finally {
        if (reqSeq === couponReqSeqRef.current) {
          setCouponLoading(false);
        }
      }
    },
    [cart, isBackendAuth, selectedAddress, showToast, user.isGuest],
  );

  // Clear applied coupon if cart empties or user logs out; re-validate when cart lines change
  const cartSignature = useMemo(
    () =>
      cart
        .map((i) => `${i.storeId}:${i.variantId}:${i.quantity}`)
        .sort()
        .join('|'),
    [cart],
  );
  const lastValidatedCartSigRef = useRef<string>('');
  useEffect(() => {
    if (!appliedCoupon) {
      lastValidatedCartSigRef.current = cartSignature;
      return;
    }
    if (cart.length === 0 || !isBackendAuth || user.isGuest) {
      setAppliedCoupon(null);
      setCouponError(null);
      lastValidatedCartSigRef.current = cartSignature;
      return;
    }
    if (lastValidatedCartSigRef.current === cartSignature) return;
    lastValidatedCartSigRef.current = cartSignature;

    const reqSeq = ++couponReqSeqRef.current;
    const code = appliedCoupon.code;
    setCouponLoading(true);
    const items = cart.map((item) => ({
      productId: item.productId,
      storeId: item.storeId,
      variantId: item.variantId,
      quantity: item.quantity,
    }));
    const address =
      selectedAddress && selectedAddress.pincode.replace(/\D/g, '').length === 6
        ? {
            latitude: selectedAddress.latitude ?? DEFAULT_COORDS.latitude,
            longitude: selectedAddress.longitude ?? DEFAULT_COORDS.longitude,
            pinCode: selectedAddress.pincode.replace(/\D/g, '').slice(0, 6),
          }
        : null;
    iqqaApi
      .validateCoupon({ couponCode: code, items, address })
      .then((res) => {
        if (reqSeq !== couponReqSeqRef.current) return;
        const d = res.data;
        setAppliedCoupon({
          code: d.coupon.code,
          name: d.coupon.name,
          discountType: d.coupon.discountType,
          amount: d.coupon.amount,
          subtotalPaise: d.subtotalPaise,
          couponDiscountPaise: d.couponDiscountPaise,
          discountedSubtotalPaise: d.discountedSubtotalPaise,
        });
        setCouponError(null);
      })
      .catch((err) => {
        if (reqSeq !== couponReqSeqRef.current) return;
        setAppliedCoupon(null);
        const msg =
          err instanceof ApiError
            ? err.message
            : `Coupon ${code} is no longer eligible for this cart.`;
        setCouponError(msg);
      })
      .finally(() => {
        if (reqSeq === couponReqSeqRef.current) {
          setCouponLoading(false);
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartSignature, isBackendAuth, user.isGuest]);

  const totalItemCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart],
  );

  const mrpTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.mrp * item.quantity, 0),
    [cart],
  );

  const productDiscount = Math.max(0, mrpTotal - subtotal);

  const freeDeliveryUnlocked =
    FREE_DELIVERY_CONFIG.enabled && subtotal >= FREE_DELIVERY_CONFIG.minOrderAmount;

  const freeDeliveryRemaining = Math.max(
    0,
    FREE_DELIVERY_CONFIG.minOrderAmount - subtotal,
  );

  const deliveryFee = 0;

  // Delivery charge is fetched from the backend only on Checkout (/checkout/quote),
  // so Cart, Header, and floating bar always show the exact product subtotal.
  const finalTotal = subtotal;

  const addToCart = (product: Product, variant?: ProductVariant) => {
    if (!isUuid(product.id) || !isUuid(product.storeId)) return;
    const v = variant ?? product.variants[0];
    if (!isUuid(v.id)) return;
    if (!product.inStock || !v.inStock) {
      showToast('This item is currently out of stock');
      return;
    }
    const existing = cart.find(
      (item) => item.productId === product.id && item.variantId === v.id,
    );
    if (existing && existing.quantity >= v.quantity) {
      showToast(`Only ${v.quantity} available in stock`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex(
        (item) => item.productId === product.id && item.variantId === v.id,
      );
      if (idx >= 0) {
        if (prev[idx].quantity >= v.quantity) return prev;
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          productId: product.id,
          storeId: product.storeId,
          storeName: product.storeName,
          variantId: v.id,
          variantLabel: v.label,
          name: product.name,
          image: product.image,
          price: v.price,
          mrp: v.mrp,
          quantity: 1,
          maxStock: v.quantity,
        },
      ];
    });
  };

  const incrementItem = (productId: string, variantId: string) => {
    const existing = cart.find(
      (item) => item.productId === productId && item.variantId === variantId,
    );
    if (existing && existing.quantity >= existing.maxStock) {
      showToast(`Only ${existing.maxStock} available in stock`);
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.productId !== productId || item.variantId !== variantId) return item;
        if (item.quantity >= item.maxStock) return item;
        return { ...item, quantity: item.quantity + 1 };
      }),
    );
  };

  const decrementItem = (productId: string, variantId?: string) => {
    setCart((prev) => {
      const idx = variantId
        ? prev.findIndex((i) => i.productId === productId && i.variantId === variantId)
        : prev.findIndex((i) => i.productId === productId);
      if (idx < 0) return prev;
      const target = prev[idx];
      if (target.quantity <= 1) {
        return prev.filter((_, i) => i !== idx);
      }
      return prev.map((item, i) =>
        i === idx ? { ...item, quantity: item.quantity - 1 } : item,
      );
    });
  };

  const removeItem = (productId: string, variantId: string) => {
    setCart((prev) =>
      prev.filter((item) => !(item.productId === productId && item.variantId === variantId)),
    );
  };

  const clearCart = () => setCart([]);

  const getProductQuantity = (productId: string, variantId?: string) => {
    return cart
      .filter((i) => i.productId === productId && (!variantId || i.variantId === variantId))
      .reduce((sum, i) => sum + i.quantity, 0);
  };

  const selectAddress = (id: string) => {
    setSelectedAddressId(id);
    showToast('Delivery location updated');
  };

  const addAddress = (addr: Omit<Address, 'id'>): Address => {
    const created: Address = {
      ...addr,
      latitude: addr.latitude ?? DEFAULT_COORDS.latitude,
      longitude: addr.longitude ?? DEFAULT_COORDS.longitude,
      id: `addr-${Date.now()}`,
    };
    setAddresses((prev) => {
      const updated = addr.isDefault ? prev.map((a) => ({ ...a, isDefault: false })) : prev;
      return [...updated, created];
    });
    setSelectedAddressId(created.id);
    showToast('Address saved');
    return created;
  };

  const updateAddress = (addr: Address) => {
    setAddresses((prev) =>
      prev.map((a) => {
        if (a.id === addr.id) return addr;
        return addr.isDefault ? { ...a, isDefault: false } : a;
      }),
    );
    showToast('Address updated');
  };

  const deleteAddress = (id: string) => {
    const next = addresses.filter((a) => a.id !== id);
    setAddresses(next);
    if (selectedAddressId === id) {
      setSelectedAddressId(next[0]?.id ?? '');
    }
    showToast('Address removed');
  };

  const upsertBackendOrder = (order: OrderModel) => {
    setOrders((prev) => {
      const idx = prev.findIndex((o) => o.id === order.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], ...order };
        return next;
      }
      return [order, ...prev];
    });
  };

  const reorder = (order: OrderModel) => {
    const nextCart = [...cart];
    let added = 0;

    for (const item of order.items) {
      const product = products.find((p) => p.id === item.productId);
      if (!product || !product.inStock) continue;
      const variant = product.variants.find((v) => v.id === item.variantId) ?? product.variants[0];
      if (!variant.inStock || variant.quantity <= 0) continue;

      const idx = nextCart.findIndex(
        (c) => c.productId === product.id && c.variantId === variant.id,
      );
      if (idx >= 0) {
        const space = Math.max(0, variant.quantity - nextCart[idx].quantity);
        const qtyToAdd = Math.min(space, item.quantity);
        if (qtyToAdd > 0) {
          nextCart[idx] = { ...nextCart[idx], quantity: nextCart[idx].quantity + qtyToAdd };
          added += qtyToAdd;
        }
      } else {
        const qtyToAdd = Math.min(variant.quantity, item.quantity);
        nextCart.push({
          productId: product.id,
          storeId: product.storeId,
          storeName: product.storeName,
          variantId: variant.id,
          variantLabel: variant.label,
          name: product.name,
          image: product.image,
          price: variant.price,
          mrp: variant.mrp,
          quantity: qtyToAdd,
          maxStock: variant.quantity,
        });
        added += qtyToAdd;
      }
    }

    if (added > 0) {
      setCart(nextCart);
      showToast(`Added ${added} item(s) to cart`);
    } else {
      showToast('No additional items available to reorder');
    }
  };

  const generateDeliveryCode = async (orderId: string) => {
    try {
      const res = await iqqaApi.generateDeliveryCode(orderId);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                deliveryCode: res.data.code,
                deliveryCodeExpiresAt: res.data.expiresAt,
              }
            : o,
        ),
      );
      showToast('Delivery OTP generated');
      return {
        ok: true,
        code: res.data.code,
        expiresAt: res.data.expiresAt,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate delivery OTP.';
      showToast(msg);
      return { ok: false, message: msg };
    }
  };

  const toggleFavorite = (productId: string) => {
    const exists = favorites.includes(productId);
    setFavorites((prev) =>
      exists ? prev.filter((id) => id !== productId) : [...prev, productId],
    );
    showToast(exists ? 'Removed from favorites' : 'Saved to favorites');
  };

  const addRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) =>
      [clean, ...prev.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, 8),
    );
  };

  const clearRecentSearches = () => setRecentSearches([]);

  const updateUser = async (updates: Partial<UserProfile>) => {
    if (!isBackendAuth) {
      return { ok: false, message: 'Please login first.' };
    }
    try {
      const res = await iqqaApi.updateMe({
        name: updates.name,
        email: updates.email || undefined,
        phone: updates.phone || undefined,
      });
      const p = res.data;
      setUser({
        id: p.id,
        name: p.name,
        email: p.email ?? '',
        phone: p.phone ?? '',
        isGuest: false,
      });
      showToast('Profile updated');
      return { ok: true, message: 'Profile updated.' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not update profile.';
      showToast(msg);
      return { ok: false, message: msg };
    }
  };

  const loginWithPassword = async (identifier: string, password: string) => {
    if (!identifier.trim() || !password) {
      return { ok: false, message: 'Please enter your email/phone and password.' };
    }
    try {
      const session = await iqqaApi.login(identifier, password);
      authEpochRef.current += 1;
      const u = session.user;
      const savedCount = cart.reduce((sum, item) => sum + item.quantity, 0);
      setUser({
        id: u.id,
        name: u.name,
        email: u.email ?? '',
        phone: u.phone ?? '',
        isGuest: false,
      });
      setIsBackendAuth(true);
      setCatalogRequiresAuth(false);
      setAuthModalOpen(false);
      openAddressModal(true);
      showToast(
        savedCount > 0
          ? `Welcome back, ${u.name.split(' ')[0]}! ${savedCount} cart item(s) saved — mark your delivery location.`
          : `Welcome back, ${u.name.split(' ')[0]}! Please mark your delivery location.`,
      );
      void bootstrapBackendData();
      return { ok: true, message: 'Signed in successfully.' };
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Login failed. Please check your credentials and try again.';
      return { ok: false, message: msg };
    }
  };

  const registerAccount = async (input: RegisterInput) => {
    const name = input.name.trim();
    const email = input.email?.trim() || '';
    const phone = input.phone?.trim() || '';
    const password = input.password;

    if (name.length < 2) {
      return { ok: false, message: 'Please enter your full name.' };
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, message: 'Please enter a valid email address.' };
    }
    if (!input.verificationToken) {
      return { ok: false, message: 'Please verify your email with the 6-digit OTP first.' };
    }
    if (phone && phone.replace(/\D/g, '').length < 10) {
      return { ok: false, message: 'Please enter a valid 10-digit phone number.' };
    }
    if (password.length < 12) {
      return { ok: false, message: 'Password must be at least 12 characters.' };
    }
    if (new TextEncoder().encode(password).length > 72) {
      return { ok: false, message: 'Password must be 72 bytes or fewer.' };
    }

    try {
      const session = await iqqaApi.register({
        name,
        email: email || undefined,
        phone: phone || undefined,
        password,
        verificationToken: input.verificationToken,
      });
      authEpochRef.current += 1;
      const u = session.user;
      setUser({
        id: u.id,
        name: u.name,
        email: u.email ?? '',
        phone: u.phone ?? '',
        isGuest: false,
      });
      setIsBackendAuth(true);
      setCatalogRequiresAuth(false);
      setAuthModalOpen(false);
      openAddressModal(true);
      showToast(`Account created! Please mark your delivery location.`);
      void bootstrapBackendData();
      return { ok: true, message: 'Account created successfully.' };
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Registration failed. Please check your details and try again.';
      return {
        ok: false,
        message: msg,
        code: err instanceof ApiError ? err.code : undefined,
      };
    }
  };

  const loginWithGoogle = async (opts?: { idToken?: string; password?: string }) => {
    let idToken = opts?.idToken || '';
    let googleEmail = '';

    try {
      if (!idToken) {
        const googleRes = await signInWithGooglePopup();
        if (googleRes.redirected) {
          return { ok: false, cancelled: true, message: '' };
        }
        idToken = googleRes.idToken;
        googleEmail = googleRes.email;
      }

      const session = await iqqaApi.googleSignIn(idToken, opts?.password);
      authEpochRef.current += 1;
      const u = session.user;
      const savedCount = cart.reduce((sum, item) => sum + item.quantity, 0);
      setUser({
        id: u.id,
        name: u.name,
        email: u.email ?? googleEmail,
        phone: u.phone ?? '',
        isGuest: false,
      });
      setIsBackendAuth(true);
      setCatalogRequiresAuth(false);
      setAuthModalOpen(false);
      openAddressModal(true);

      const firstName = u.name.split(' ')[0] || 'there';
      if (savedCount > 0) {
        showToast(
          `Welcome, ${firstName}! ${savedCount} cart item(s) saved — mark your delivery location.`,
        );
      } else if (!u.phone) {
        showToast(
          `Welcome, ${firstName}! Mark your delivery location & add your phone in Profile.`,
        );
      } else {
        showToast(`Welcome, ${firstName}! Please mark your delivery location.`);
      }

      void bootstrapBackendData();
      return { ok: true, message: 'Signed in with Google.' };
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409 && err.code === 'GOOGLE_LINK_REQUIRED') {
          return {
            ok: false,
            linkRequired: true,
            idToken,
            email: googleEmail,
            message:
              err.message ||
              'An account with this email already exists. Enter your existing password to link Google.',
          };
        }
        return { ok: false, message: err.message };
      }

      const fbErr = err as { code?: string; message?: string } | null;
      const fbCode = fbErr?.code;
      if (
        fbCode === 'auth/popup-closed-by-user' ||
        fbCode === 'auth/cancelled-popup-request'
      ) {
        return { ok: false, cancelled: true, message: '' };
      }
      if (fbCode === 'auth/popup-blocked') {
        return {
          ok: false,
          message: 'Popup was blocked by your browser. Please allow popups and try again.',
        };
      }
      if (
        fbCode === 'auth/environment-unsupported' ||
        fbCode === 'auth/operation-not-supported-in-this-environment' ||
        /window\.open\s+is\s+not\s+a\s+function/i.test(fbErr?.message ?? '')
      ) {
        return {
          ok: false,
          message:
            'Google Sign-In cannot open a popup in this browser or preview pane. Please open this site in Chrome, Edge, or Safari and try again.',
        };
      }
      if (fbCode === 'auth/unauthorized-domain') {
        return {
          ok: false,
          message:
            'This domain is not authorized in Firebase Authentication. Add it under Firebase Console → Authentication → Settings → Authorized domains.',
        };
      }
      if (fbCode === 'auth/operation-not-allowed') {
        return {
          ok: false,
          message:
            'Google sign-in provider is disabled in Firebase Console. Enable Google under Authentication → Sign-in method.',
        };
      }
      if (fbCode === 'auth/configuration-not-found') {
        return {
          ok: false,
          message:
            'Firebase Authentication is not set up for this project yet. Open Firebase Console → Authentication → Get started.',
        };
      }
      if (fbCode === 'auth/missing-config') {
        return {
          ok: false,
          message:
            'Google Sign-In configuration is missing. Add VITE_FIREBASE_* environment variables in Vercel (or local .env) and redeploy.',
        };
      }
      if (fbCode === 'auth/invalid-api-key') {
        return {
          ok: false,
          message: 'Invalid Firebase API key configuration.',
        };
      }
      if (fbCode === 'auth/network-request-failed') {
        return {
          ok: false,
          message: 'Network error while connecting to Google Sign-In. Check your connection and try again.',
        };
      }
      const detail = fbCode ? ` (${fbCode})` : fbErr?.message ? ` (${fbErr.message})` : '';
      return {
        ok: false,
        message: `Google Sign-In failed${detail}. Please try again.`,
      };
    }
  };

  const logoutDemo = async (opts?: { clearCart?: boolean }) => {
    if (isBackendAuth) {
      try {
        await iqqaApi.logout();
      } catch {
        // Proceed with local sign-out even if server logout fails
      }
    }
    authEpochRef.current += 1;
    await signOutFirebase();
    setAccessToken(null);
    setIsBackendAuth(false);
    setOrders([]);
    setContinueToCheckoutAfterAuth(false);
    setCatalogServiceable(null);
    setCatalogError(null);
    removeCoupon();
    if (opts?.clearCart) {
      setCart([]);
    }
    setUser(DEFAULT_USER);
    void loadLiveCatalog(activeCoords, false);
    showToast(opts?.clearCart ? 'Signed out & cart cleared' : 'Signed out');
  };

  const openAuthModal = (
    tab: 'login' | 'register' = 'login',
    opts?: { continueToCheckout?: boolean },
  ) => {
    if (opts?.continueToCheckout) {
      setContinueToCheckoutAfterAuth(true);
    }
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  };

  const closeAuthModal = () => setAuthModalOpen(false);
  const openLogoutModal = () => setLogoutModalOpen(true);
  const closeLogoutModal = () => setLogoutModalOpen(false);

  const consumeCheckoutRedirect = useCallback(() => {
    if (!continueToCheckoutAfterAuth) return false;
    setContinueToCheckoutAfterAuth(false);
    return true;
  }, [continueToCheckoutAfterAuth]);

  return (
    <AppContext.Provider
      value={{
        isBackendAuth,
        authReady,
        catalogLoading,
        catalogError,
        catalogRequiresAuth,
        catalogServiceable,
        categories,
        categorySections,
        products,
        banners,
        bannersLoading,
        coupons,
        couponsLoading,
        refreshCoupons,
        refreshCatalog: () => loadLiveCatalog(activeCoords),
        refreshOrders,
        user,
        updateUser,
        loginWithPassword,
        loginWithGoogle,
        registerAccount,
        logoutDemo,
        cart,
        totalItemCount,
        subtotal,
        mrpTotal,
        productDiscount,
        deliveryFee,
        finalTotal,
        freeDeliveryRemaining,
        freeDeliveryUnlocked,
        addToCart,
        incrementItem,
        decrementItem,
        removeItem,
        clearCart,
        getProductQuantity,
        appliedCoupon,
        couponLoading,
        couponError,
        applyCoupon,
        removeCoupon,
        addresses,
        selectedAddress,
        selectAddress,
        addAddress,
        updateAddress,
        deleteAddress,
        orders,
        ordersLoading,
        upsertBackendOrder,
        reorder,
        generateDeliveryCode,
        favorites,
        toggleFavorite,
        recentSearches,
        addRecentSearch,
        clearRecentSearches,
        toastMessage,
        showToast,
        addressModalOpen,
        addressModalStartAdding,
        setAddressModalOpen,
        openAddressModal,
        authModalOpen,
        authModalTab,
        openAuthModal,
        closeAuthModal,
        logoutModalOpen,
        openLogoutModal,
        closeLogoutModal,
        consumeCheckoutRedirect,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
