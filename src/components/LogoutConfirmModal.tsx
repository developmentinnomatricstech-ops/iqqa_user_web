import React, { useEffect, useState } from 'react';
import { LogOut, Package, ShoppingCart, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

const ACTIVE_ORDER_STATUSES = new Set([
  'placed',
  'preparing',
  'packed',
  'outForDelivery',
]);

export const LogoutConfirmModal: React.FC = () => {
  const {
    logoutModalOpen,
    closeLogoutModal,
    logoutDemo,
    user,
    totalItemCount,
    orders,
  } = useApp();

  const [clearSavedCart, setClearSavedCart] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (!logoutModalOpen) {
      setClearSavedCart(false);
      setLoggingOut(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loggingOut) {
        closeLogoutModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [logoutModalOpen, loggingOut, closeLogoutModal]);

  if (!logoutModalOpen) return null;

  const activeOrdersCount = orders.filter((o) =>
    ACTIVE_ORDER_STATUSES.has(o.status),
  ).length;

  const initials = (user.name || 'I')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const handleConfirmLogout = async () => {
    setLoggingOut(true);
    try {
      await logoutDemo({ clearCart: clearSavedCart });
      closeLogoutModal();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={() => {
        if (!loggingOut) closeLogoutModal();
      }}
    >
      <div
        className="modal-sheet logout-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="logout-modal-title"
      >
        <div className="modal-handle" aria-hidden="true" />

        <div className="logout-modal-top">
          <div className="logout-icon-badge" aria-hidden="true">
            <LogOut size={22} />
          </div>
          <button
            type="button"
            className="icon-circle-btn"
            onClick={closeLogoutModal}
            disabled={loggingOut}
            aria-label="Close logout confirmation"
          >
            <X size={18} />
          </button>
        </div>

        <h3 id="logout-modal-title" className="logout-modal-title">
          Log out of IQQA?
        </h3>
        <p className="logout-modal-sub">
          You&apos;ll need to sign in again to place orders, track deliveries, and view your order history.
        </p>

        {/* Signed-in account summary */}
        <div className="logout-account-box">
          <div className="logout-avatar" aria-hidden="true">
            {initials || 'U'}
          </div>
          <div className="logout-account-meta">
            <div className="logout-account-name">{user.name}</div>
            <div className="logout-account-contact">
              {user.email || user.phone || 'Customer account'}
            </div>
          </div>
          <span className="logout-session-pill">Active</span>
        </div>

        {/* Helpful contextual reminders */}
        {(activeOrdersCount > 0 || totalItemCount > 0) && (
          <div className="logout-notes-stack">
            {activeOrdersCount > 0 && (
              <div className="logout-info-banner">
                <Package size={15} style={{ flexShrink: 0 }} />
                <span>
                  You have <strong>{activeOrdersCount}</strong> active{' '}
                  {activeOrdersCount === 1 ? 'order' : 'orders'}. Sign back in anytime to track delivery &amp; OTP.
                </span>
              </div>
            )}

            {totalItemCount > 0 && (
              <div className="logout-info-banner">
                <ShoppingCart size={15} style={{ flexShrink: 0 }} />
                <span>
                  {clearSavedCart ? (
                    <>
                      Your <strong>{totalItemCount}</strong> saved cart{' '}
                      {totalItemCount === 1 ? 'item' : 'items'} will be removed from this device.
                    </>
                  ) : (
                    <>
                      Your <strong>{totalItemCount}</strong> cart{' '}
                      {totalItemCount === 1 ? 'item' : 'items'} will stay saved in this browser for next time.
                    </>
                  )}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Optional shared-device checkbox */}
        {totalItemCount > 0 && (
          <label className="logout-checkbox-row">
            <input
              type="checkbox"
              checked={clearSavedCart}
              onChange={(e) => setClearSavedCart(e.target.checked)}
              disabled={loggingOut}
            />
            <span>Also clear my saved cart items on this device</span>
          </label>
        )}

        <div className="logout-modal-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={closeLogoutModal}
            disabled={loggingOut}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleConfirmLogout()}
            disabled={loggingOut}
          >
            <LogOut size={16} />
            {loggingOut ? 'Logging out...' : 'Yes, Logout'}
          </button>
        </div>
      </div>
    </div>
  );
};
