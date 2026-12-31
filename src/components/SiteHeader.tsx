import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Grid,
  Mic,
  ReceiptText,
  Search,
  ShoppingCart,
  Tag,
  User,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCurrency, formatShortAddress } from '../utils/formatters';

const SEARCH_HINTS = [
  '"milk"',
  '"apples"',
  '"paneer"',
  '"chips"',
  '"bread"',
  '"eggs"',
  '"orange juice"',
];

interface SiteHeaderProps {
  onOpenCartDrawer: () => void;
}

export const SiteHeader: React.FC<SiteHeaderProps> = ({ onOpenCartDrawer }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    selectedAddress,
    totalItemCount,
    finalTotal,
    user,
    setAddressModalOpen,
    openAuthModal,
  } = useApp();

  const [hintIdx, setHintIdx] = useState(0);

  useEffect(() => {
    const id = window.setInterval(
      () => setHintIdx((i) => (i + 1) % SEARCH_HINTS.length),
      2600,
    );
    return () => window.clearInterval(id);
  }, []);

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  return (
    <header className="site-header">
      <div className="container">
        <div className="header-inner">
          <Link to="/" className="brand-mark">
            <div className="scooter-badge">
              <img src="/assets/images/iqqa_logo_2.png" alt="IQQA" />
            </div>
            <div className="brand-wordmark-wrap">
              <span className="brand-wordmark">
                IQ<span>QA</span>
              </span>
              <span className="brand-sub">Shopping Made Smarter</span>
            </div>
          </Link>

          <span className="header-divider" />

          <button
            type="button"
            className="address-trigger"
            onClick={() => setAddressModalOpen(true)}
          >
            <span className="address-eta-title">Quick Delivery</span>
            <span className="address-short-row">
              <span className="address-short-text">
                {selectedAddress
                  ? `${selectedAddress.label} - ${formatShortAddress(selectedAddress)}`
                  : 'Select delivery location'}
              </span>
              <ChevronDown size={15} />
            </span>
          </button>

          {/* Desktop Search Bar (hidden on /search to avoid duplicate search bar) */}
          {location.pathname !== '/search' && (
            <div className="header-search-desktop">
              <div
                className="search-box"
                role="button"
                tabIndex={0}
                onClick={() => navigate('/search')}
                onKeyDown={(e) => e.key === 'Enter' && navigate('/search')}
              >
                <Search size={18} color="#1c1c1c" />
                <span className="search-placeholder">
                  Search {SEARCH_HINTS[hintIdx]}
                </span>
                <button
                  type="button"
                  className="search-mic-btn"
                  aria-label="Voice search"
                  title="Search by voice"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate('/search?voice=1');
                  }}
                >
                  <Mic size={16} />
                </button>
              </div>
            </div>
          )}

          <div className="header-actions">
            <Link
              to="/categories"
              className={`desktop-nav-link ${isActive('/categories') ? 'active' : ''}`}
            >
              <Grid size={15} /> Categories
            </Link>
            <Link
              to="/deals"
              className={`desktop-nav-link ${isActive('/deals') ? 'active' : ''}`}
            >
              <Tag size={15} /> Deals
            </Link>
            <Link
              to="/orders"
              className={`desktop-nav-link ${isActive('/orders') ? 'active' : ''}`}
            >
              <ReceiptText size={15} /> Orders
            </Link>

            <button
              type="button"
              className="header-account-btn"
              onClick={() => (user.isGuest ? openAuthModal('login') : navigate('/profile'))}
              aria-label={user.isGuest ? 'Login or Register' : 'Account'}
            >
              <User size={19} />
              <span className="account-text-desktop">
                {user.isGuest ? 'Login' : user.name.split(' ')[0]}
              </span>
            </button>

            <button
              type="button"
              className={`desktop-cart-btn ${totalItemCount === 0 ? 'empty' : ''}`}
              onClick={onOpenCartDrawer}
            >
              <ShoppingCart size={20} />
              {totalItemCount === 0 ? (
                <span>My Cart</span>
              ) : (
                <span className="cart-btn-meta">
                  <span>
                    {totalItemCount} {totalItemCount === 1 ? 'item' : 'items'}
                  </span>
                  <span>{formatCurrency(finalTotal)}</span>
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Search Bar */}
        {location.pathname !== '/search' && (
          <div className="header-search-mobile">
            <div
              className="search-box"
              role="button"
              tabIndex={0}
              onClick={() => navigate('/search')}
              onKeyDown={(e) => e.key === 'Enter' && navigate('/search')}
            >
              <Search size={18} color="#1c1c1c" />
              <span className="search-placeholder">
                Search {SEARCH_HINTS[hintIdx]}
              </span>
              <button
                type="button"
                className="search-mic-btn"
                aria-label="Voice search"
                title="Search by voice"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate('/search?voice=1');
                }}
              >
                <Mic size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
