import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Check,
  Lock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCurrency, formatFullAddress } from '../utils/formatters';
import { loadRazorpayScript } from '../utils/razorpay';
import { CouponSection } from '../components/CouponSection';
import { DeliveryLocationMap } from '../components/DeliveryLocationMap';
import {
  ApiError,
  BackendQuoteResponse,
  buildAddressSnapshot,
  DEFAULT_COORDS,
  generateUuid,
  iqqaApi,
  isUuid,
  mapBackendOrder,
  paiseToRupees,
} from '../services/api';

const PENDING_REQ_KEY = 'iqqa_pending_checkout_request_id';

export const CheckoutPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    isBackendAuth,
    user,
    cart,
    subtotal,
    productDiscount,
    deliveryFee,
    finalTotal,
    appliedCoupon,
    removeCoupon,
    selectedAddress,
    setAddressModalOpen,
    openAuthModal,
    upsertBackendOrder,
    clearCart,
    showToast,
  } = useApp();

  const needsLogin = !isBackendAuth || Boolean(user.isGuest);

  const [paymentId, setPaymentId] = useState<'razorpay' | 'cod'>('razorpay');
  const [placing, setPlacing] = useState(false);

  const [codEnabled, setCodEnabled] = useState(true);
  const [onlineEnabled, setOnlineEnabled] = useState(true);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [liveQuote, setLiveQuote] = useState<BackendQuoteResponse['data'] | null>(null);
  const [validationBlocked, setValidationBlocked] = useState<string[]>([]);
  const [recoveryInfo, setRecoveryInfo] = useState<string | null>(null);

  const requestIdRef = useRef<string>(generateUuid());

  const addressSnapshot = useMemo(
    () => (selectedAddress ? buildAddressSnapshot(selectedAddress) : null),
    [selectedAddress],
  );

  const cartLines = useMemo(
    () =>
      cart.map((item) => ({
        productId: item.productId,
        storeId: item.storeId,
        variantId: item.variantId,
        quantity: item.quantity,
      })),
    [cart],
  );

  const loadLiveQuote = useCallback(async () => {
    if (needsLogin || cart.length === 0 || !addressSnapshot) {
      setLiveQuote(null);
      setQuoteError(null);
      setValidationBlocked([]);
      return;
    }
    setQuoteLoading(true);
    setQuoteError(null);
    setValidationBlocked([]);

    try {
      const settingsRes = await iqqaApi.getCheckoutSettings();
      setCodEnabled(settingsRes.data.codEnabled);
      setOnlineEnabled(settingsRes.data.onlineEnabled);
      if (!settingsRes.data.onlineEnabled && settingsRes.data.codEnabled) {
        setPaymentId('cod');
      } else if (!settingsRes.data.codEnabled && settingsRes.data.onlineEnabled) {
        setPaymentId('razorpay');
      }

      const valRes = await iqqaApi.validateCart(
        {
          latitude: addressSnapshot.latitude,
          longitude: addressSnapshot.longitude,
          pinCode: addressSnapshot.pinCode,
        },
        cartLines,
      );

      const issues: string[] = [];
      if (valRes.data.deliveryStatus === 'BLOCKED' || valRes.data.pinServiceable === false) {
        issues.push('Delivery is not available for the selected PIN code.');
      } else if (valRes.data.deliveryStatus === 'UNCONFIGURED') {
        issues.push('Delivery pricing is not configured for this area.');
      }

      for (const line of valRes.data.items) {
        const cartItem = cart.find(
          (c) => c.storeId === line.storeId && c.variantId === line.variantId,
        );
        const label = cartItem ? `${cartItem.name} (${cartItem.variantLabel})` : 'An item';
        if (line.status !== 'AVAILABLE') {
          issues.push(`${label}: ${line.status.replace(/_/g, ' ').toLowerCase()}`);
        } else if (
          cartItem &&
          typeof line.stock === 'number' &&
          line.stock < cartItem.quantity
        ) {
          issues.push(`${label}: only ${line.stock} left in stock`);
        }
      }

      if (issues.length > 0) {
        setValidationBlocked(issues);
        setLiveQuote(null);
        return;
      }

      const quoteRes = await iqqaApi.getCheckoutQuote(
        addressSnapshot,
        cartLines,
        appliedCoupon?.code,
      );
      setLiveQuote(quoteRes.data);
      setCodEnabled(quoteRes.data.codEnabled);
      setOnlineEnabled(quoteRes.data.onlineEnabled);
    } catch (err) {
      setLiveQuote(null);
      setQuoteError(
        err instanceof ApiError ? err.message : 'Could not calculate live checkout total.',
      );
    } finally {
      setQuoteLoading(false);
    }
  }, [needsLogin, addressSnapshot, cartLines, cart, appliedCoupon?.code]);

  useEffect(() => {
    void loadLiveQuote();
  }, [loadLiveQuote]);

  useEffect(() => {
    if (!isBackendAuth) return;
    const savedReq = sessionStorage.getItem(PENDING_REQ_KEY);
    if (!savedReq || !isUuid(savedReq)) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await iqqaApi.recoverRazorpayPayment(savedReq);
        if (cancelled) return;
        const mapped = mapBackendOrder(res.data.order, {
          canRetry: res.data.canRetry,
          expiresAt: res.data.expiresAt,
        });
        upsertBackendOrder(mapped);
        if (mapped.paymentStatus === 'PAID') {
          sessionStorage.removeItem(PENDING_REQ_KEY);
          clearCart();
          navigate(`/order-success/${mapped.id}`, { replace: true });
        } else if (res.data.canRetry) {
          setRecoveryInfo(
            `You have a pending Razorpay order #${mapped.orderNumber}. Open Orders to retry or check status.`,
          );
        }
      } catch {
        sessionStorage.removeItem(PENDING_REQ_KEY);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBackendAuth]);

  useEffect(() => {
    requestIdRef.current = generateUuid();
  }, [cartLines, addressSnapshot?.line, addressSnapshot?.pinCode, paymentId, appliedCoupon?.code]);

  if (cart.length === 0) {
    return (
      <div className="container" style={{ paddingTop: 40 }}>
        <div className="empty-state card">
          <h2>Your cart is empty</h2>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
            Browse Products
          </button>
        </div>
      </div>
    );
  }

  const displaySubtotal = liveQuote ? paiseToRupees(liveQuote.subtotalPaise) : subtotal;
  const displayDiscount = liveQuote ? paiseToRupees(liveQuote.discountPaise) : productDiscount;
  const displayCouponDiscount = liveQuote
    ? paiseToRupees(liveQuote.couponDiscountPaise ?? 0)
    : appliedCoupon
      ? paiseToRupees(appliedCoupon.couponDiscountPaise)
      : 0;
  const displayCouponCode = liveQuote?.couponCode ?? appliedCoupon?.code ?? null;
  const displayDelivery = liveQuote ? paiseToRupees(liveQuote.deliveryFeePaise) : deliveryFee;
  const displayTotal = liveQuote ? paiseToRupees(liveQuote.totalPaise) : finalTotal;

  const selectedMethodEnabled = paymentId === 'cod' ? codEnabled : onlineEnabled;
  const canSubmit =
    !needsLogin &&
    !quoteLoading &&
    !quoteError &&
    validationBlocked.length === 0 &&
    Boolean(liveQuote) &&
    selectedMethodEnabled;

  const handlePlaceOrder = async () => {
    if (needsLogin) {
      showToast('Please login to place your order.');
      openAuthModal('login', { continueToCheckout: true });
      return;
    }

    if (!selectedAddress || !addressSnapshot) {
      setAddressModalOpen(true);
      return;
    }

    if (validationBlocked.length > 0 || !liveQuote) {
      showToast('Please resolve cart or address issues before placing your order.');
      return;
    }

    setPlacing(true);
    const quotedItems = liveQuote.stores.flatMap((s) =>
      s.items.map((it) => ({
        storeId: s.storeId,
        variantId: it.variantId,
        pricePaise: it.pricePaise,
        mrpPaise: it.mrpPaise,
      })),
    );
    const reqId = requestIdRef.current;

    try {
      if (paymentId === 'cod') {
        const res = await iqqaApi.placeCodOrder({
          requestId: reqId,
          address: addressSnapshot,
          items: cartLines,
          expectedTotalPaise: liveQuote.totalPaise,
          quotedItems,
          couponCode: appliedCoupon?.code,
        });
        const mapped = mapBackendOrder(res.data);
        upsertBackendOrder(mapped);
        removeCoupon();
        clearCart();
        setPlacing(false);
        navigate(`/order-success/${mapped.id}`, { replace: true });
        return;
      }

      const payView = await iqqaApi.initiateRazorpayPayment({
        requestId: reqId,
        address: addressSnapshot,
        items: cartLines,
        expectedTotalPaise: liveQuote.totalPaise,
        quotedItems,
        couponCode: appliedCoupon?.code,
      });
      sessionStorage.setItem(PENDING_REQ_KEY, reqId);

      const backendOrder = payView.data.order;
      const mapped = mapBackendOrder(backendOrder, {
        canRetry: payView.data.canRetry,
        expiresAt: payView.data.expiresAt,
      });
      upsertBackendOrder(mapped);

      const checkout = payView.data.checkout;
      if (!checkout) {
        setPlacing(false);
        if (mapped.paymentStatus === 'PAID') {
          sessionStorage.removeItem(PENDING_REQ_KEY);
          clearCart();
          navigate(`/order-success/${mapped.id}`, { replace: true });
        } else {
          navigate(`/orders/${mapped.id}`, { replace: true });
        }
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        setPlacing(false);
        showToast('Could not load Razorpay Checkout script.');
        return;
      }

      const rzp = new window.Razorpay({
        key: checkout.keyId,
        order_id: checkout.orderId,
        amount: checkout.amountPaise,
        currency: checkout.currency,
        name: 'IQQA Smart Market',
        description: `Order of ${cart.length} item${cart.length === 1 ? '' : 's'}`,
        image: '/assets/images/iqqa_logo_2.png',
        prefill: {
          name: selectedAddress.fullName || user.name,
          email: user.email || undefined,
          contact: (selectedAddress.phone || user.phone || '').replace(/\s+/g, '') || undefined,
        },
        method: {
          upi: true,
          card: true,
          netbanking: true,
          wallet: true,
        },
        theme: { color: '#0a0a0a' },
        handler: async (response) => {
          try {
            const verifyRes = await iqqaApi.verifyOrderPayment(backendOrder.id, {
              razorpayOrderId: response.razorpay_order_id || checkout.orderId,
              razorpayPaymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature || '',
            });
            const verifiedOrder = mapBackendOrder(verifyRes.data.order, {
              canRetry: verifyRes.data.canRetry,
              expiresAt: verifyRes.data.expiresAt,
            });
            verifiedOrder.paymentId = response.razorpay_payment_id;
            upsertBackendOrder(verifiedOrder);
            sessionStorage.removeItem(PENDING_REQ_KEY);
            removeCoupon();
            clearCart();
            setPlacing(false);
            navigate(`/order-success/${verifiedOrder.id}`, { replace: true });
          } catch (err) {
            setPlacing(false);
            showToast(
              err instanceof ApiError
                ? err.message
                : 'Payment verification pending. Check your order status.',
            );
            navigate(`/orders/${backendOrder.id}`, { replace: true });
          }
        },
        modal: {
          ondismiss: () => {
            setPlacing(false);
            showToast('Payment dismissed. You can retry from Orders.');
            setRecoveryInfo(
              `Order #${mapped.orderNumber} is awaiting payment. Check Orders to retry.`,
            );
          },
        },
      });
      rzp.open();
    } catch (err) {
      setPlacing(false);
      if (paymentId === 'razorpay') {
        sessionStorage.removeItem(PENDING_REQ_KEY);
      }
      if (err instanceof ApiError && (err.code === 'PRICE_CHANGED' || err.code === 'CART_CHANGED')) {
        showToast(`${err.message} Refreshing quote...`);
        await loadLiveQuote();
      } else {
        showToast(err instanceof ApiError ? err.message : 'Checkout failed. Please try again.');
      }
    }
  };

  const paymentOptions = [
    {
      id: 'razorpay' as const,
      label: 'UPI / Online Pay (Razorpay)',
      sub: 'Pay instantly via GPay, PhonePe, Paytm, Cards or Netbanking',
      icon: Smartphone,
      enabled: onlineEnabled,
    },
    {
      id: 'cod' as const,
      label: 'Cash on Delivery',
      sub: 'Pay by cash or UPI when your order arrives',
      icon: Banknote,
      enabled: codEnabled,
    },
  ];

  return (
    <div className="page-muted" style={{ paddingTop: 18, paddingBottom: 40 }}>
      <div className="container">
        <div className="page-back-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <button
              type="button"
              className="icon-circle-btn"
              onClick={() => navigate(-1)}
            >
              <ArrowLeft size={18} />
            </button>
            <h1 className="page-title">Checkout</h1>
          </div>
          {!needsLogin && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => void loadLiveQuote()}
              disabled={quoteLoading}
            >
              <RefreshCw size={14} /> {quoteLoading ? 'Refreshing...' : 'Refresh Quote'}
            </button>
          )}
        </div>

        {recoveryInfo && (
          <div
            className="card card-padded"
            style={{
              marginBottom: 14,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              borderColor: '#0a0a0a',
              background: '#f4f4f5',
            }}
          >
            <span style={{ fontSize: 13, fontWeight: 600 }}>{recoveryInfo}</span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => navigate('/orders')}
            >
              View Orders
            </button>
          </div>
        )}

        <div className="two-col-layout">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
            {needsLogin && (
              <div
                className="card card-padded"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                  background: '#0a0a0a',
                  color: '#fff',
                  borderColor: '#0a0a0a',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <Lock size={19} style={{ flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700 }}>
                      Login required to place an order
                    </div>
                    <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.72)' }}>
                      Please sign in or register before completing checkout.
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ background: '#fff', color: '#0a0a0a' }}
                    onClick={() => openAuthModal('login', { continueToCheckout: true })}
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{
                      background: 'transparent',
                      color: '#fff',
                      borderColor: 'rgba(255,255,255,0.4)',
                    }}
                    onClick={() => openAuthModal('register', { continueToCheckout: true })}
                  >
                    Register
                  </button>
                </div>
              </div>
            )}

            {(validationBlocked.length > 0 || quoteError) && (
              <div className="form-error" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                  <span>{quoteError || 'Some items cannot be checked out right now:'}</span>
                </div>
                {validationBlocked.map((msg) => (
                  <div key={msg} style={{ fontSize: 12, fontWeight: 500, paddingLeft: 22 }}>
                    • {msg}
                  </div>
                ))}
              </div>
            )}

            <div className="card card-padded">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 800 }}>
                  <MapPin size={18} color="#0a0a0a" /> Delivery Address
                </div>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setAddressModalOpen(true)}
                >
                  Change
                </button>
              </div>
              {selectedAddress ? (
                <>
                  <div style={{ fontSize: 13.5, lineHeight: 1.5, marginBottom: 12, wordBreak: 'break-word' }}>
                    <strong>{selectedAddress.label}</strong> • {selectedAddress.fullName} ({selectedAddress.phone})
                    <div style={{ color: 'var(--secondary-text)' }}>
                      {formatFullAddress(selectedAddress)}
                    </div>
                  </div>
                  <DeliveryLocationMap
                    height={190}
                    lat={selectedAddress.latitude ?? DEFAULT_COORDS.latitude}
                    lng={selectedAddress.longitude ?? DEFAULT_COORDS.longitude}
                    label={`Delivering to ${selectedAddress.label}`}
                    sublabel={formatFullAddress(selectedAddress)}
                  />
                </>
              ) : (
                <div style={{ fontSize: 13.5, color: 'var(--accent-red)' }}>
                  Please select a delivery address to place your order.
                </div>
              )}
            </div>

            <CouponSection mode="cart" />

            <div className="card card-padded">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8,
                  marginBottom: 12,
                }}
              >
                <div style={{ fontSize: 15, fontWeight: 800 }}>Payment Method</div>
                <span className="status-pill status-gray" style={{ fontSize: 11 }}>
                  <ShieldCheck size={12} /> Razorpay Secured
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {paymentOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = paymentId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!opt.enabled}
                      onClick={() => opt.enabled && setPaymentId(opt.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        padding: 13,
                        borderRadius: 12,
                        border: active
                          ? '2px solid #0a0a0a'
                          : '1px solid var(--card-border)',
                        background: active ? 'var(--secondary-bg)' : 'var(--white)',
                        textAlign: 'left',
                        cursor: opt.enabled ? 'pointer' : 'not-allowed',
                        opacity: opt.enabled ? 1 : 0.5,
                        minWidth: 0,
                      }}
                    >
                      <div
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 10,
                          background: active ? '#0a0a0a' : 'var(--secondary-bg)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Icon size={19} color={active ? '#ffffff' : '#111111'} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {opt.label}
                          {!opt.enabled && (
                            <span className="status-pill status-gray" style={{ fontSize: 10 }}>
                              UNAVAILABLE
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--secondary-text)', marginTop: 2 }}>
                          {opt.sub}
                        </div>
                      </div>
                      {active && opt.enabled && <Check size={18} color="#0a0a0a" style={{ flexShrink: 0 }} />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="card card-padded" style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 12 }}>
              Order Summary ({cart.length} item{cart.length === 1 ? '' : 's'})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 240, overflowY: 'auto', marginBottom: 12 }}>
              {cart.map((item) => (
                <div
                  key={`${item.productId}-${item.variantId}`}
                  style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, gap: 10 }}
                >
                  <span style={{ color: 'var(--secondary-text)', minWidth: 0, wordBreak: 'break-word' }}>
                    {item.name} ({item.variantLabel}) × {item.quantity}
                  </span>
                  <strong style={{ whiteSpace: 'nowrap' }}>
                    {formatCurrency(item.price * item.quantity)}
                  </strong>
                </div>
              ))}
            </div>

            <hr className="divider" style={{ marginBlock: 10 }} />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 13.5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--secondary-text)' }}>Subtotal</span>
                <span>{formatCurrency(displaySubtotal)}</span>
              </div>
              {displayDiscount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#0a0a0a' }}>
                  <span>You saved (MRP discount)</span>
                  <span>− {formatCurrency(displayDiscount)}</span>
                </div>
              )}
              {displayCouponDiscount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#0a0a0a', fontWeight: 700 }}>
                  <span>
                    {displayCouponCode ? `Coupon (${displayCouponCode})` : 'Coupon discount'}
                  </span>
                  <span>− {formatCurrency(displayCouponDiscount)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--secondary-text)' }}>Delivery fee</span>
                <span style={{ color: displayDelivery === 0 ? '#0a0a0a' : undefined, fontWeight: displayDelivery === 0 ? 700 : 400 }}>
                  {displayDelivery === 0 ? 'FREE' : formatCurrency(displayDelivery)}
                </span>
              </div>
              <hr className="divider" style={{ marginBlock: 6 }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 17, fontWeight: 800 }}>
                <span>Total Payable</span>
                <span>{quoteLoading ? '...' : formatCurrency(displayTotal)}</span>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-full"
              style={{ marginTop: 16, minHeight: 50, fontSize: 15 }}
              disabled={placing || (!needsLogin && !canSubmit)}
              onClick={() => void handlePlaceOrder()}
            >
              {needsLogin ? (
                <>
                  <Lock size={16} /> Login to Place Order
                </>
              ) : placing ? (
                paymentId === 'razorpay' ? (
                  'Opening Razorpay...'
                ) : (
                  'Placing order...'
                )
              ) : quoteLoading ? (
                'Validating cart...'
              ) : paymentId === 'razorpay' ? (
                `Pay ${formatCurrency(displayTotal)} via Razorpay`
              ) : (
                `Place Order (COD) • ${formatCurrency(displayTotal)}`
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
