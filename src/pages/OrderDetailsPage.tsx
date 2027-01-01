import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  KeyRound,
  MapPin,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ApiError,
  DEFAULT_COORDS,
  iqqaApi,
  mapBackendOrder,
  paiseToRupees,
} from '../services/api';
import { DeliveryLocationMap } from '../components/DeliveryLocationMap';
import { loadRazorpayScript } from '../utils/razorpay';
import { formatCurrency, formatFullAddress, formatOrderDate } from '../utils/formatters';
import { statusBadgeMeta } from './OrdersPage';

export const OrderDetailsPage: React.FC = () => {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const {
    user,
    orders,
    reorder,
    generateDeliveryCode,
    upsertBackendOrder,
    showToast,
  } = useApp();
  const order = orders.find((o) => o.id === orderId);

  const [otpLoading, setOtpLoading] = useState(false);
  const [payLoading, setPayLoading] = useState(false);

  if (!order) {
    return (
      <div className="container" style={{ paddingTop: 40 }}>
        <div className="empty-state card">
          <h2>Order not found</h2>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/orders')}>
            Back to Orders
          </button>
        </div>
      </div>
    );
  }

  const badge = statusBadgeMeta(order.status);
  const isRazorpayOrder = order.paymentMethod.toLowerCase().includes('razorpay');
  const canGenerateOtp = Boolean(order.isBackendOrder && order.status === 'outForDelivery');

  const handleGenerateOtp = async () => {
    setOtpLoading(true);
    try {
      await generateDeliveryCode(order.id);
    } finally {
      setOtpLoading(false);
    }
  };

  const handleCheckPayment = async () => {
    if (!order.isBackendOrder) return;
    setPayLoading(true);
    try {
      const res = await iqqaApi.getOrderPayment(order.id);
      const updated = mapBackendOrder(res.data.order, {
        canRetry: res.data.canRetry,
        expiresAt: res.data.expiresAt,
      });
      upsertBackendOrder(updated);
      showToast(`Payment status: ${updated.paymentStatus}`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Unable to check payment status.');
    } finally {
      setPayLoading(false);
    }
  };

  const handleRetryPayment = async () => {
    if (!order.isBackendOrder) return;
    setPayLoading(true);
    try {
      const res = await iqqaApi.retryOrderPayment(order.id);
      const checkout = res.data.checkout;
      if (!checkout) {
        const updated = mapBackendOrder(res.data.order, {
          canRetry: res.data.canRetry,
          expiresAt: res.data.expiresAt,
        });
        upsertBackendOrder(updated);
        showToast('Payment retry is no longer available for this order.');
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        showToast('Could not load Razorpay Checkout.');
        return;
      }

      const rzp = new window.Razorpay({
        key: checkout.keyId,
        order_id: checkout.orderId,
        amount: checkout.amountPaise,
        currency: checkout.currency,
        name: 'IQQA Smart Market',
        description: `Retry payment for Order #${order.orderNumber}`,
        image: '/assets/images/iqqa_logo_2.png',
        prefill: {
          name: order.deliveryAddress.fullName || user.name,
          email: user.email || undefined,
          contact: (order.deliveryAddress.phone || user.phone || '').replace(/\s+/g, '') || undefined,
        },
        theme: { color: '#0a0a0a' },
        handler: async (resp) => {
          try {
            const verifyRes = await iqqaApi.verifyOrderPayment(order.id, {
              razorpayOrderId: resp.razorpay_order_id || checkout.orderId,
              razorpayPaymentId: resp.razorpay_payment_id,
              signature: resp.razorpay_signature || '',
            });
            const verified = mapBackendOrder(verifyRes.data.order, {
              canRetry: verifyRes.data.canRetry,
              expiresAt: verifyRes.data.expiresAt,
            });
            verified.paymentId = resp.razorpay_payment_id;
            upsertBackendOrder(verified);
            showToast('Payment verified!');
          } catch (err) {
            showToast(err instanceof ApiError ? err.message : 'Verification pending.');
          }
        },
        modal: {
          ondismiss: () => showToast('Payment dismissed'),
        },
      });
      rzp.open();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Retry failed.');
    } finally {
      setPayLoading(false);
    }
  };

  return (
    <div className="page-muted" style={{ paddingTop: 20, paddingBottom: 40 }}>
      <div className="container">
        <div className="page-back-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <button type="button" className="icon-circle-btn" onClick={() => navigate(-1)}>
              <ArrowLeft size={18} />
            </button>
            <div>
              <h1 className="page-title">Order #{order.orderNumber}</h1>
              <div style={{ fontSize: 12.5, color: 'var(--secondary-text)' }}>
                {formatOrderDate(order.createdAt)}
              </div>
            </div>
          </div>
          <span className={`status-pill ${badge.cls}`}>{badge.label}</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Delivery OTP Card */}
          {(order.deliveryCode && (order.status === 'placed' || order.status === 'preparing' || order.status === 'outForDelivery')) && (
            <div
              className="card card-padded"
              style={{
                background: 'var(--secondary-bg)',
                borderColor: '#d4d4d8',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <div>
                <div style={{ fontSize: 12.5, color: 'var(--secondary-text)' }}>
                  Share this PIN with your delivery partner
                </div>
                <div style={{ fontSize: 18, fontWeight: 800, color: '#0a0a0a', letterSpacing: 1 }}>
                  Delivery Code: {order.deliveryCode}
                </div>
                {order.deliveryCodeExpiresAt && (
                  <div style={{ fontSize: 11.5, color: 'var(--secondary-text)' }}>
                    Expires {formatOrderDate(order.deliveryCodeExpiresAt)}
                  </div>
                )}
              </div>
              <span className="status-pill status-green">OTP Active</span>
            </div>
          )}

          {canGenerateOtp && (
            <button
              type="button"
              className="btn btn-primary"
              style={{ alignSelf: 'flex-start' }}
              disabled={otpLoading}
              onClick={() => void handleGenerateOtp()}
            >
              <KeyRound size={16} />{' '}
              {otpLoading ? 'Generating OTP...' : order.deliveryCode ? 'Regenerate Delivery OTP' : 'Generate Delivery OTP'}
            </button>
          )}

          {/* Items */}
          <div className="card card-padded">
            <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 800 }}>
              Items ({order.items.length})
            </h3>
            {order.items.map((item, idx) => (
              <div
                key={`${item.productId}-${item.variantId}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '10px 0',
                  borderTop: idx > 0 ? '1px solid var(--divider)' : 'none',
                }}
              >
                <img
                  src={item.image}
                  alt={item.name}
                  className="thumb-studio"
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: 9,
                  }}
                />
                <div style={{ flex: 1, minWidth: 0, wordBreak: 'break-word' }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700 }}>{item.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--secondary-text)' }}>
                    {item.variantLabel} × {item.quantity}
                  </div>
                </div>
                <strong>{formatCurrency(item.price * item.quantity)}</strong>
              </div>
            ))}
          </div>

          {/* Delivery address map */}
          <div className="card card-padded">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 800, marginBottom: 6 }}>
              <MapPin size={16} color="var(--blinkit-green)" /> Delivery Location
            </div>
            <div style={{ fontSize: 13.5, marginBottom: 12 }}>
              <strong>{order.deliveryAddress.label}</strong> • {order.deliveryAddress.fullName}
              <div style={{ color: 'var(--secondary-text)', marginTop: 2 }}>
                {formatFullAddress(order.deliveryAddress)}
              </div>
            </div>
            <DeliveryLocationMap
              height={190}
              lat={order.deliveryAddress.latitude ?? DEFAULT_COORDS.latitude}
              lng={order.deliveryAddress.longitude ?? DEFAULT_COORDS.longitude}
              label="Order Drop Location"
              sublabel={formatFullAddress(order.deliveryAddress)}
            />
          </div>

          {/* Refunds (backend orders) */}
          {order.refunds && order.refunds.length > 0 && (
            <div className="card card-padded">
              <h3 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 800 }}>
                Refunds
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {order.refunds.map((ref) => (
                  <div
                    key={ref.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 13,
                    }}
                  >
                    <span>{formatCurrency(paiseToRupees(ref.amountPaise))}</span>
                    <span className="status-pill status-gray">{ref.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bill */}
          <div className="card card-padded">
            <h3 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 800 }}>
              Payment Summary
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13.5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--secondary-text)' }}>Subtotal</span>
                <span>{formatCurrency(order.subtotal)}</span>
              </div>
              {order.productDiscount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--blinkit-green)' }}>
                  <span>Product savings</span>
                  <span>− {formatCurrency(order.productDiscount)}</span>
                </div>
              )}
              {order.couponDiscount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--blinkit-green)' }}>
                  <span>
                    {order.couponCode ? `Coupon (${order.couponCode})` : 'Coupon discount'}
                  </span>
                  <span>− {formatCurrency(order.couponDiscount)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--secondary-text)' }}>Delivery fee</span>
                <span>{order.deliveryCharge === 0 ? 'FREE' : formatCurrency(order.deliveryCharge)}</span>
              </div>
              <hr className="divider" style={{ marginBlock: 4 }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 16 }}>
                <span>Total</span>
                <span>{formatCurrency(order.finalTotal)}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--secondary-text)', marginTop: 4 }}>
                Method: {order.paymentMethod} ({order.paymentStatus})
              </div>
              {order.paymentId && (
                <div style={{ fontSize: 12, color: 'var(--secondary-text)' }}>
                  Payment ID: <code style={{ fontWeight: 700, color: '#0a0a0a' }}>{order.paymentId}</code>
                </div>
              )}
            </div>

            {order.isBackendOrder && isRazorpayOrder && (
              <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={payLoading}
                  onClick={() => void handleCheckPayment()}
                >
                  <RefreshCw size={13} /> Check Payment Status
                </button>
                {order.paymentStatus !== 'PAID' &&
                  order.paymentStatus !== 'REFUNDED' &&
                  order.paymentStatus !== 'EXPIRED' &&
                  order.canRetryPayment === true && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={payLoading}
                    onClick={() => void handleRetryPayment()}
                  >
                    Retry Razorpay Payment
                  </button>
                )}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ flex: 1 }}
              onClick={() => {
                reorder(order);
                navigate('/cart');
              }}
            >
              <RotateCcw size={16} /> Reorder Items
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
