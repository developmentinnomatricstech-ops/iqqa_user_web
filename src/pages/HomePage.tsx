import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronRight, Lock } from 'lucide-react';
import { PROMO_BANNERS } from '../data/catalog';
import { useApp } from '../context/AppContext';
import { ProductShelf } from '../components/ProductShelf';

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const {
    categories,
    products,
    catalogLoading,
    catalogError,
    catalogRequiresAuth,
    catalogServiceable,
    isBackendAuth,
    openAuthModal,
    refreshCatalog,
  } = useApp();

  const canBrowse = isBackendAuth || !catalogRequiresAuth;

  const specialOffers = products
    .filter((p) => p.isSpecialOffer || p.mrp > p.price)
    .sort((a, b) => (b.mrp - b.price) / (b.mrp || 1) - (a.mrp - a.price) / (a.mrp || 1));

  return (
    <div className="container" style={{ paddingTop: 14 }}>
      {/* Hero Banner */}
      <section
        className="blinkit-hero"
        onClick={() => (canBrowse ? navigate('/categories') : openAuthModal('login'))}
        role="button"
        tabIndex={0}
        onKeyDown={(e) =>
          e.key === 'Enter' &&
          (canBrowse ? navigate('/categories') : openAuthModal('login'))
        }
      >
        <div className="blinkit-hero-content">
          <span className="hero-tag">Delivery in 10 minutes</span>
          <h1 className="hero-title">Stock up on daily essentials</h1>
          <p className="hero-sub">
            Get farm-fresh fruits, vegetables, dairy, snacks &amp; home care delivered super fast with IQQA.
          </p>
          <button
            type="button"
            className="hero-cta"
            onClick={(e) => {
              e.stopPropagation();
              if (canBrowse) navigate('/categories');
              else openAuthModal('login');
            }}
          >
            {canBrowse ? 'Shop Now' : 'Login to Shop'} <ArrowRight size={16} />
          </button>
        </div>

        <div className="hero-showcase" aria-hidden="true">
          <div className="hero-showcase-tile main">
            <img src="/assets/images/categories/cat_fruits.png" alt="" />
          </div>
          <div className="hero-showcase-stack">
            <div className="hero-showcase-tile side">
              <img src="/assets/images/categories/cat_vegetables.png" alt="" />
            </div>
            <div className="hero-showcase-tile side">
              <img src="/assets/images/categories/cat_dairy.png" alt="" />
            </div>
          </div>
        </div>
      </section>

      {/* 3-Card Promo Strip */}
      <section className="promo-triple-grid">
        {PROMO_BANNERS.map((banner) => (
          <div
            key={banner.id}
            className={`promo-triple-card ${banner.accentColor ?? 'theme-fresh'}`}
            onClick={() => (canBrowse ? navigate('/deals') : openAuthModal('login'))}
            role="button"
            tabIndex={0}
            onKeyDown={(e) =>
              e.key === 'Enter' && (canBrowse ? navigate('/deals') : openAuthModal('login'))
            }
          >
            <div className="promo-triple-content">
              {banner.badgeText && (
                <span className="promo-triple-badge">{banner.badgeText}</span>
              )}
              <h3 className="promo-triple-title">{banner.title}</h3>
              <p className="promo-triple-sub">{banner.subtitle}</p>
              <span className="promo-triple-btn">
                {canBrowse ? 'Order Now' : 'Login'} <ArrowRight size={12} />
              </span>
            </div>
            <div className="promo-triple-media">
              <img src={banner.image} alt={banner.title} />
            </div>
          </div>
        ))}
      </section>

      {/* Show honest auth notice only if backend returns 401 for anonymous catalog reads */}
      {!isBackendAuth && catalogRequiresAuth ? (
        <section className="card empty-state" style={{ marginTop: 22 }}>
          <div className="empty-state-icon">
            <Lock size={26} />
          </div>
          <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>
            Sign in to shop fresh essentials
          </h2>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--secondary-text)', maxWidth: 420, lineHeight: 1.5 }}>
            Login or create an account to browse live store products, real-time prices, and fast delivery at your location.
          </p>
          <div style={{ display: 'flex', gap: 10, marginTop: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openAuthModal('login')}
            >
              Login
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => openAuthModal('register')}
            >
              Register
            </button>
          </div>
        </section>
      ) : (
        <>
          {catalogError && (
            <div
              className="form-error"
              style={{
                marginTop: 18,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <span>{catalogError}</span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => void refreshCatalog()}
              >
                Retry
              </button>
            </div>
          )}

          {catalogServiceable === false && (
            <div className="form-error" style={{ marginTop: 18 }}>
              No open stores currently cover your selected delivery location. Try changing your address.
            </div>
          )}

          {catalogLoading && products.length === 0 ? (
            <div className="card empty-state" style={{ marginTop: 22 }}>
              <h3 style={{ margin: 0 }}>Loading live store catalog...</h3>
            </div>
          ) : (
            <>
              {categories.length > 0 && (
                <section style={{ marginTop: 24 }}>
                  <div className="section-header">
                    <h2 className="section-title">Shop by Category</h2>
                    <button
                      type="button"
                      className="section-action"
                      onClick={() => navigate('/categories')}
                    >
                      see all <ChevronRight size={16} />
                    </button>
                  </div>
                  <div className="category-grid">
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        className="category-card"
                        onClick={() => navigate(`/categories/${cat.id}`)}
                      >
                        <div className="category-tile">
                          <img src={cat.imageUrl} alt={cat.name} loading="lazy" />
                        </div>
                        <span className="category-name">{cat.name}</span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {products.length === 0 ? (
                <div className="card empty-state" style={{ marginTop: 22 }}>
                  <h3 style={{ margin: 0 }}>No products found for this location</h3>
                  <p style={{ margin: 0, fontSize: 13.5, color: 'var(--secondary-text)' }}>
                    Try moving your delivery pin to a serviceable area.
                  </p>
                </div>
              ) : (
                <>
                  <ProductShelf
                    title="Available Near You"
                    products={products}
                    onSeeAll={() => navigate('/categories')}
                  />
                  {specialOffers.length > 0 && (
                    <ProductShelf
                      title="Best Offers & Discounts"
                      products={specialOffers}
                      onSeeAll={() => navigate('/deals')}
                    />
                  )}
                  {categories.slice(0, 6).map((cat) => {
                    const catItems = products.filter((p) => p.categoryId === cat.id);
                    if (catItems.length === 0) return null;
                    return (
                      <ProductShelf
                        key={cat.id}
                        title={cat.name}
                        products={catItems}
                        onSeeAll={() => navigate(`/categories/${cat.id}`)}
                      />
                    );
                  })}
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
};
