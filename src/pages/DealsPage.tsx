import React, { useMemo, useState } from 'react';
import { Tag } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DynamicBannerCarousel } from '../components/DynamicBannerCarousel';
import { CouponSection } from '../components/CouponSection';
import { ProductCard } from '../components/ProductCard';
import { getDiscountPercentage } from '../utils/formatters';

export const DealsPage: React.FC = () => {
  const {
    isBackendAuth,
    catalogRequiresAuth,
    openAuthModal,
    products,
    banners,
    bannersLoading,
  } = useApp();
  const [minDiscount, setMinDiscount] = useState<number>(0);

  const dealProducts = useMemo(() => {
    return products
      .filter((p) => {
        const d = getDiscountPercentage(p.price, p.mrp);
        return d > 0 && d >= minDiscount;
      })
      .sort(
        (a, b) =>
          getDiscountPercentage(b.price, b.mrp) -
          getDiscountPercentage(a.price, a.mrp),
      );
  }, [products, minDiscount]);

  return (
    <div className="container" style={{ paddingTop: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <div
          style={{
            width: 38,
            height: 38,
            borderRadius: 10,
            background: '#0a0a0a',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Tag size={20} color="#ffffff" />
        </div>
        <div>
          <h1 className="page-title">Deals & Special Offers</h1>
          <div style={{ fontSize: 13, color: 'var(--secondary-text)' }}>
            Biggest savings sorted by discount percentage
          </div>
        </div>
      </div>

      <DynamicBannerCarousel banners={banners} loading={bannersLoading} />

      <div style={{ marginTop: 18 }}>
        <CouponSection mode="offers" />
      </div>

      <div className="chips-row" style={{ marginTop: 22, marginBottom: 16 }}>
        {[
          { label: 'All Deals', val: 0 },
          { label: '20%+ Off', val: 20 },
          { label: '25%+ Off', val: 25 },
          { label: '28%+ Off', val: 28 },
        ].map((f) => (
          <button
            key={f.val}
            type="button"
            className={`chip ${minDiscount === f.val ? 'active' : ''}`}
            onClick={() => setMinDiscount(f.val)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {!isBackendAuth && catalogRequiresAuth ? (
        <div className="empty-state card" style={{ marginTop: 22 }}>
          <h3 style={{ margin: 0 }}>Login to view live deals</h3>
          <button type="button" className="btn btn-primary" onClick={() => openAuthModal('login')}>
            Login / Register
          </button>
        </div>
      ) : dealProducts.length === 0 ? (
        <div className="empty-state card">
          <h3 style={{ margin: 0 }}>No deals match this discount filter</h3>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setMinDiscount(0)}
          >
            Show All Deals
          </button>
        </div>
      ) : (
        <div className="product-grid">
          {dealProducts.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
};
