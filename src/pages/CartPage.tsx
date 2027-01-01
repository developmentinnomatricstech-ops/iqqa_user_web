import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, ShoppingBag, Trash2, Truck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCurrency, formatShortAddress } from '../utils/formatters';
import { CouponSection } from '../components/CouponSection';
import { QuantitySelector } from '../components/QuantitySelector';

export const CartPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    isBackendAuth,
    user,
    cart,
    totalItemCount,
    subtotal,
    productDiscount,
    appliedCoupon,
    incrementItem,
    decrementItem,
    removeItem,
    clearCart,
    selectedAddress,
    openAddressModal,
    openAuthModal,
  } = useApp();

  const needsLogin = !isBackendAuth || Boolean(user.isGuest);

  if (cart.length === 0) {
    return (
      <div className="page-muted" style={{ paddingTop: 28, paddingBottom: 40 }}>
        <div className="container">
          <div className="empty-state card" style={{ paddingBlock: 60 }}>
            <div className="empty-state-icon">
              <ShoppingBag size={30} />
            </div>
            <h2 style={{ margin: 0, fontSize: 20 }}>Your cart is empty</h2>
            <p style={{ margin: 0, color: 'var(--secondary-text)', fontSize: 14 }}>
              {needsLogin
                ? 'Login to browse live store products and add them to your cart.'
                : 'Browse fresh groceries and add items to your cart.'}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: 10 }}
              onClick={() => (needsLogin ? openAuthModal('login') : navigate('/'))}
            >
              {needsLogin ? 'Login / Register' : 'Start Shopping'}
            </button>
          </div>
        </div>
      </div>
    );
  }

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
            <h1 className="page-title">Your Cart ({totalItemCount})</h1>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={clearCart}
          >
            Clear Cart
          </button>
        </div>

        <div className="two-col-layout">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
            <div className="free-delivery-card">
              <div className="free-delivery-text">
                <Truck size={16} />
                Delivery fee &amp; stock will be validated at checkout for your PIN code
              </div>
            </div>

            <div className="card">
              {cart.map((item, idx) => (
                <div
                  key={`${item.productId}-${item.variantId}`}
                  className="cart-item-row"
                  style={{ borderTop: idx > 0 ? '1px solid var(--divider)' : 'none' }}
                >
                  <img
                    src={item.image}
                    alt={item.name}
                    className="thumb-studio"
                    style={{ width: 62, height: 62, borderRadius: 10, cursor: 'pointer' }}
                    onClick={() => navigate(`/product/${item.productId}`)}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{ fontSize: 14, fontWeight: 700, cursor: 'pointer', wordBreak: 'break-word' }}
                      onClick={() => navigate(`/product/${item.productId}`)}
                    >
                      {item.name}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--secondary-text)', marginTop: 2 }}>
                      {item.variantLabel} • {item.storeName}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
                      <strong style={{ fontSize: 14 }}>
                        {formatCurrency(item.price * item.quantity)}
                      </strong>
                      {item.mrp > item.price && (
                        <span
                          style={{
                            fontSize: 11.5,
                            color: 'var(--muted-text)',
                            textDecoration: 'line-through',
                          }}
                        >
                          {formatCurrency(item.mrp * item.quantity)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="cart-item-actions">
                    <QuantitySelector
                      quantity={item.quantity}
                      onIncrement={() => incrementItem(item.productId, item.variantId)}
                      onDecrement={() => decrementItem(item.productId, item.variantId)}
                      disabledIncrement={item.quantity >= item.maxStock}
                    />
                    <button
                      type="button"
                      className="icon-circle-btn"
                      style={{ width: 32, height: 32 }}
                      onClick={() => removeItem(item.productId, item.variantId)}
                      aria-label="Remove item"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
            <div className="card card-padded">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <div style={{ fontSize: 14, fontWeight: 800 }}>Delivery Address</div>
                <button
                  type="button"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#0a0a0a',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontSize: 13,
                  }}
                  onClick={() => openAddressModal(true)}
                >
                  Change
                </button>
              </div>
              <div style={{ fontSize: 13, color: 'var(--secondary-text)', marginTop: 6, wordBreak: 'break-word' }}>
                {selectedAddress ? (
                  <>
                    <strong style={{ color: 'var(--primary-text)' }}>
                      {selectedAddress.label}
                    </strong>{' '}
                    — {formatShortAddress(selectedAddress)}
                  </>
                ) : (
                  'Please choose a delivery address'
                )}
              </div>
            </div>

            <CouponSection mode="cart" />

            <div className="card card-padded">
              <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 12 }}>
                Bill Details
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--secondary-text)' }}>Item total</span>
                  <span>{formatCurrency(subtotal)}</span>
                </div>
                {productDiscount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#0a0a0a' }}>
                    <span>Product discount</span>
                    <span>− {formatCurrency(productDiscount)}</span>
                  </div>
                )}
                {appliedCoupon && appliedCoupon.couponDiscountPaise > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#0a0a0a', fontWeight: 700 }}>
                    <span>Coupon ({appliedCoupon.code})</span>
                    <span>− {formatCurrency(appliedCoupon.couponDiscountPaise / 100)}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--secondary-text)' }}>Delivery fee</span>
                  <span style={{ color: 'var(--secondary-text)', fontSize: 12.5 }}>
                    Calculated at checkout
                  </span>
                </div>
                <hr className="divider" style={{ marginBlock: 6 }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 17, fontWeight: 800 }}>
                  <span>Subtotal</span>
                  <span>
                    {formatCurrency(
                      appliedCoupon
                        ? appliedCoupon.discountedSubtotalPaise / 100
                        : subtotal,
                    )}
                  </span>
                </div>
              </div>

              <button
                type="button"
                className="blinkit-checkout-bar"
                style={{ marginTop: 16 }}
                onClick={() => {
                  if (needsLogin) {
                    openAuthModal('login', { continueToCheckout: true });
                  } else {
                    navigate('/checkout');
                  }
                }}
              >
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontSize: 15, fontWeight: 800 }}>
                    {formatCurrency(
                      appliedCoupon
                        ? appliedCoupon.discountedSubtotalPaise / 100
                        : subtotal,
                    )}
                  </div>
                  <div style={{ fontSize: 10, opacity: 0.88 }}>+ DELIVERY AT CHECKOUT</div>
                </div>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 15, fontWeight: 700 }}>
                  {needsLogin ? 'Login to Checkout' : 'Checkout'} <ChevronRight size={18} />
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
