import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const CategoriesPage: React.FC = () => {
  const navigate = useNavigate();
  const { isBackendAuth, catalogRequiresAuth, openAuthModal, categories, categorySections } = useApp();

  if (!isBackendAuth && catalogRequiresAuth) {
    return (
      <div className="container" style={{ paddingTop: 28 }}>
        <div className="empty-state card">
          <h2 style={{ margin: 0 }}>Login to browse categories</h2>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--secondary-text)' }}>
            Categories load live from the IQQA store catalog after login.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => openAuthModal('login')}>
            Login / Register
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="container" style={{ paddingTop: 22 }}>
      <div style={{ marginBottom: 22 }}>
        <h1 className="page-title">Categories</h1>
        <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--secondary-text)' }}>
          Browse all aisles and everyday essentials
        </p>
      </div>

      {/* Featured Highlight Cards */}
      <section className="promo-category-grid" style={{ marginBottom: 28 }}>
        {categories.slice(0, 4).map((cat) => (
          <button
            key={cat.id}
            type="button"
            className="promo-category-card"
            onClick={() => navigate(`/categories/${cat.id}`)}
          >
            <div className="promo-category-img">
              <img src={cat.imageUrl} alt={cat.name} />
              <span className="promo-category-arrow">
                <ArrowRight size={14} />
              </span>
            </div>
            <div className="promo-category-body">
              <h3 className="promo-category-title">{cat.name}</h3>
              {cat.subtitle && <p className="promo-category-sub">{cat.subtitle}</p>}
            </div>
          </button>
        ))}
      </section>

      {/* Grouped Sections */}
      {categorySections.map((sec) => {
        const items = categories.filter((c) => c.sectionId === sec.id);
        if (items.length === 0) return null;
        return (
          <section key={sec.id} style={{ marginBottom: 30 }}>
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              {sec.name}
            </h2>
            <div className="categories-section-grid">
              {items.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className="category-card"
                  onClick={() => navigate(`/categories/${cat.id}`)}
                >
                  <div className="category-tile">
                    <img src={cat.imageUrl} alt={cat.name} />
                  </div>
                  <span className="category-name">{cat.name}</span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
};
