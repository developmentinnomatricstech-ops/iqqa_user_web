import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, Lock, Tag, Ticket, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AvailableCoupon } from '../types';
import { paiseToRupees } from '../services/api';
import { formatCurrency } from '../utils/formatters';

interface CouponSectionProps {
  mode?: 'cart' | 'offers';
}

function formatCouponDiscountLabel(coupon: AvailableCoupon): string {
  const isPercent = /percent/i.test(coupon.discountType);
  if (isPercent) return `${coupon.amount}% OFF`;
  return `${formatCurrency(coupon.amount)} OFF`;
}

function formatExpiry(dateStr?: string): string | null {
  if (!dateStr) return null;
  const dt = new Date(dateStr);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const CouponSection: React.FC<CouponSectionProps> = ({ mode = 'cart' }) => {
  const {
    isBackendAuth,
    user,
    cart,
    coupons,
    couponsLoading,
    appliedCoupon,
    couponLoading,
    couponError,
    applyCoupon,
    removeCoupon,
    openAuthModal,
    showToast,
  } = useApp();

  const [codeInput, setCodeInput] = useState('');
  const [showList, setShowList] = useState(mode === 'offers');
  const needsLogin = !isBackendAuth || Boolean(user.isGuest);

  const handleManualApply = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await applyCoupon(codeInput);
    if (res.ok) setCodeInput('');
  };

  const handlePickCoupon = async (coupon: AvailableCoupon) => {
    if (mode === 'offers' && (needsLogin || cart.length === 0)) {
      try {
        await navigator.clipboard.writeText(coupon.code);
        showToast(`Copied ${coupon.code}! Apply it in your cart.`);
      } catch {
        showToast(`Use code ${coupon.code} in your cart.`);
      }
      if (needsLogin) {
        openAuthModal('login');
      }
      return;
    }
    const res = await applyCoupon(coupon.code);
    if (res.ok) setCodeInput('');
  };

  const renderCouponCard = (coupon: AvailableCoupon) => {
    const isApplied = appliedCoupon?.code === coupon.code;
    const expiry = formatExpiry(coupon.expiresAt);
    const terms: string[] = [];
    if (coupon.minOrderAmount) {
      terms.push(`Min order ${formatCurrency(coupon.minOrderAmount)}`);
    }
    if (coupon.maxDiscountAmount) {
      terms.push(`Max savings ${formatCurrency(coupon.maxDiscountAmount)}`);
    }
    if (expiry) {
      terms.push(`Valid until ${expiry}`);
    }
    if (coupon.perUserLimit) {
      terms.push(`Limit ${coupon.perUserLimit}/customer`);
    }

    return (
      <div
        key={coupon.id || coupon.code}
        className={`coupon-item-card ${isApplied ? 'applied' : ''}`}
      >
        <div className="coupon-item-main">
          <div className="coupon-item-top">
            <span className="coupon-code-pill">
              <Ticket size={12} /> {coupon.code}
            </span>
            <span className="coupon-discount-tag">
              {formatCouponDiscountLabel(coupon)}
            </span>
          </div>
          <div className="coupon-item-name">{coupon.name}</div>
          {coupon.description && (
            <div className="coupon-item-desc">{coupon.description}</div>
          )}
          {terms.length > 0 && (
            <div className="coupon-item-terms">
              {terms.map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
          )}
        </div>
        <div className="coupon-item-action">
          {isApplied ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={removeCoupon}
            >
              <X size={13} /> Remove
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={couponLoading}
              onClick={() => void handlePickCoupon(coupon)}
            >
              {mode === 'offers' && (needsLogin || cart.length === 0) ? (
                <>
                  {needsLogin ? <Lock size={12} /> : <Copy size={12} />}
                  {needsLogin ? 'Login to Apply' : 'Copy Code'}
                </>
              ) : needsLogin ? (
                'Login'
              ) : (
                'Apply'
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  if (mode === 'offers') {
    if (couponsLoading) {
      return (
        <section className="card card-padded coupon-offers-section">
          <div className="coupon-section-head">
            <Tag size={17} />
            <span>Loading available coupons...</span>
          </div>
        </section>
      );
    }
    if (coupons.length === 0) return null;

    return (
      <section className="card card-padded coupon-offers-section">
        <div className="coupon-section-head">
          <Tag size={17} />
          <h2 className="coupon-section-title">Available Coupons</h2>
          <span className="status-pill status-gray">{coupons.length}</span>
        </div>
        <div className="coupon-list">
          {coupons.map(renderCouponCard)}
        </div>
      </section>
    );
  }

  return (
    <div className="card card-padded coupon-box">
      <div className="coupon-section-head">
        <Tag size={17} />
        <span className="coupon-section-title">Apply Coupon</span>
        {appliedCoupon && (
          <span className="status-pill status-green" style={{ marginLeft: 'auto' }}>
            <Check size={12} /> Applied
          </span>
        )}
      </div>

      {needsLogin ? (
        <div className="coupon-guest-row">
          <span>Sign in to apply coupons and unlock instant savings.</span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => openAuthModal('login')}
          >
            <Lock size={13} /> Login
          </button>
        </div>
      ) : appliedCoupon ? (
        <div className="coupon-applied-card">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="coupon-applied-title">
              <strong>{appliedCoupon.code}</strong> applied
            </div>
            <div className="coupon-applied-sub">
              {appliedCoupon.name} • You save{' '}
              <strong>{formatCurrency(paiseToRupees(appliedCoupon.couponDiscountPaise))}</strong>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={removeCoupon}
          >
            <X size={13} /> Remove
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleManualApply(e)} className="coupon-input-row">
          <input
            className="form-input coupon-code-input"
            type="text"
            placeholder="Enter coupon code"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
            disabled={couponLoading}
            aria-label="Coupon code"
          />
          <button
            type="submit"
            className="btn btn-primary btn-sm coupon-apply-btn"
            disabled={couponLoading || !codeInput.trim()}
          >
            {couponLoading ? 'Checking...' : 'Apply'}
          </button>
        </form>
      )}

      {couponError && <div className="form-error">{couponError}</div>}

      {!couponsLoading && coupons.length > 0 && (
        <div className="coupon-drawer-wrap">
          <button
            type="button"
            className="coupon-toggle-btn"
            onClick={() => setShowList((v) => !v)}
          >
            <span>
              View available coupons ({coupons.length})
            </span>
            {showList ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
          {showList && <div className="coupon-list">{coupons.map(renderCouponCard)}</div>}
        </div>
      )}

      <div className="coupon-footnote">
        One coupon per order. Coupon discounts apply to item subtotal and exclude delivery charges.
      </div>
    </div>
  );
};
