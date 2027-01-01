import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Clock, ShoppingBag, Truck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCurrency } from '../utils/formatters';
import { CouponSection } from './CouponSection';
import { QuantitySelector } from './QuantitySelector';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({ open, onClose }) => {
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
    selectedAddress,
    openAddressModal,
    openAuthModal,
  } = useApp();

  if (!open) return null;

  const needsLogin = !isBackendAuth || Boolean(user.isGuest);

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="cart-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <h3>My Cart {totalItemCount > 0 ? `(${totalItemCount})` : ''}</h3>
          <button
            type="button"
            className="icon-circle-btn"
            onClick={onClose}
            aria-label="Close cart"
          >
            <X size={18} />
          </button>
        </div>

        <div className="drawer-body">
          {cart.length === 0 ? (
            <div className="empty-state" style={{ marginTop: 40 }}>
              <div className="empty-state-icon">
                <ShoppingBag size={28} />
              </div>
              <h4 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                Your cart is empty
              </h4>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--secondary-text)' }}>
                {needsLogin
                  ? 'Login to browse live store products and add them to your cart.'
                  : 'Add fresh groceries, snacks & essentials to get started.'}
              </p>
              <button
                type="button"
                className="btn btn-primary"
                style={{ marginTop: 8 }}
                onClick={() => {
                  onClose();
                  if (needsLogin) openAuthModal('login');
                  else navigate('/');
                }}
              >
                {needsLogin ? 'Login / Register' : 'Start Shopping'}
              </button>
            </div>
          ) : (
            <>
              <div className="free-delivery-card">
                <div className="free-delivery-text">
                  <Truck size={15} />
                  Delivery fee &amp; stock verified at checkout for your PIN code
                </div>
              </div>

              <div className="card">
                <div
                  style={{
                    padding: '12px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    borderBottom: '1px solid var(--divider)',
                  }}
                >
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      background: 'var(--secondary-bg)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#0a0a0a',
                    }}
                  >
                    <Clock size={18} />
                  </div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800 }}>
                      Delivery in 10 minutes
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--secondary-text)' }}>
                      Shipment of {totalItemCount} {totalItemCount === 1 ? 'item' : 'items'}
                    </div>
                  </div>
                </div>

                {cart.map((item, idx) => (
                  <div
                    key={`${item.productId}-${item.variantId}`}
                    style={{
                      padding: '12px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      borderTop: idx > 0 ? '1px solid var(--divider)' : 'none',
                    }}
                  >
                    <img
                      src={item.image}
                      alt={item.name}
                      className="thumb-studio"
                      style={{
                        width: 52,
                        height: 52,
                        borderRadius: 10,
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          lineHeight: 1.25,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.name}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--secondary-text)', marginTop: 2 }}>
                        {item.variantLabel}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 3 }}>
                        <span style={{ fontSize: 13, fontWeight: 700 }}>
                          {formatCurrency(item.price * item.quantity)}
                        </span>
                        {item.mrp > item.price && (
                          <span
                            style={{
                              fontSize: 11,
                              color: 'var(--muted-text)',
                              textDecoration: 'line-through',
                            }}
                          >
                            {formatCurrency(item.mrp * item.quantity)}
                          </span>
                        )}
                      </div>
                    </div>
                    <QuantitySelector
                      quantity={item.quantity}
                      onIncrement={() => incrementItem(item.productId, item.variantId)}
                      onDecrement={() => decrementItem(item.productId, item.variantId)}
                      disabledIncrement={item.quantity >= item.maxStock}
                    />
                  </div>
                ))}
              </div>

              <CouponSection mode="cart" />

              <div className="card card-padded">
                <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 10 }}>
                  Bill details
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 13 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--secondary-text)' }}>Items total</span>
                    <span>{formatCurrency(subtotal)}</span>
                  </div>
                  {productDiscount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#0a0a0a' }}>
                      <span>Product savings</span>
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
                    <span style={{ color: 'var(--secondary-text)' }}>Delivery charge</span>
                    <span style={{ color: 'var(--secondary-text)', fontSize: 12 }}>
                      At checkout
                    </span>
                  </div>
                  <hr className="divider" style={{ marginBlock: 4 }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15, fontWeight: 800 }}>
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
              </div>

              <div
                className="card card-padded"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 700 }}>
                    Delivering to {selectedAddress?.label ?? 'Address'}
                  </div>
                  <div
                    style={{
                      fontSize: 11.5,
                      color: 'var(--secondary-text)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {selectedAddress
                      ? `${selectedAddress.houseLine}, ${selectedAddress.city}`
                      : 'Choose delivery address'}
                  </div>
                </div>
                <button
                  type="button"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#0a0a0a',
                    fontWeight: 700,
                    fontSize: 12.5,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                  onClick={() => {
                    onClose();
                    openAddressModal(true);
                  }}
                >
                  Change
                </button>
              </div>
            </>
          )}
        </div>

        {cart.length > 0 && (
          <div className="drawer-footer">
            <button
              type="button"
              className="blinkit-checkout-bar"
              onClick={() => {
                onClose();
                if (needsLogin) {
                  openAuthModal('login', { continueToCheckout: true });
                } else {
                  navigate('/checkout');
                }
              }}
            >
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontSize: 15, fontWeight: 800 }}>
                  {formatCurrency(subtotal)}
                </div>
                <div style={{ fontSize: 10, opacity: 0.88, letterSpacing: 0.25 }}>
                  + DELIVERY AT CHECKOUT
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 14.5, fontWeight: 700 }}>
                {needsLogin ? 'Login to Checkout' : 'Proceed to Checkout'} <ChevronRight size={18} />
              </div>
            </button>
            <button
              type="button"
              className="btn btn-outline btn-full btn-sm"
              style={{ marginTop: 8 }}
              onClick={() => {
                onClose();
                navigate('/cart');
              }}
            >
              Open Full Cart Page
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
