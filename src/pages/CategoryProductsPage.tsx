import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ProductSortOption } from '../types';
import { ProductCard } from '../components/ProductCard';
import { getDiscountPercentage } from '../utils/formatters';

export const CategoryProductsPage: React.FC = () => {
  const { categoryId } = useParams();
  const navigate = useNavigate();
  const { isBackendAuth, catalogRequiresAuth, openAuthModal, categories, products } = useApp();

  const category = categories.find((c) => c.id === categoryId) ?? categories[0];
  const [selectedSubId, setSelectedSubId] = useState<string>('all');
  const [sortBy, setSortBy] = useState<ProductSortOption>('popularity');
  const [offersOnly, setOffersOnly] = useState(false);

  useEffect(() => {
    setSelectedSubId('all');
  }, [category?.id]);

  const filteredProducts = useMemo(() => {
    if (!category) return [];
    let list = products.filter((p) => p.categoryId === category.id);
    if (selectedSubId !== 'all') {
      list = list.filter((p) => p.subcategoryId === selectedSubId);
    }
    if (offersOnly) {
      list = list.filter(
        (p) => getDiscountPercentage(p.price, p.mrp) >= 20 || p.isSpecialOffer,
      );
    }
    const sorted = [...list];
    switch (sortBy) {
      case 'priceLowToHigh':
        sorted.sort((a, b) => a.price - b.price);
        break;
      case 'priceHighToLow':
        sorted.sort((a, b) => b.price - a.price);
        break;
      case 'discount':
        sorted.sort(
          (a, b) =>
            getDiscountPercentage(b.price, b.mrp) -
            getDiscountPercentage(a.price, a.mrp),
        );
        break;
      default:
        sorted.sort((a, b) => b.popularity - a.popularity);
    }
    return sorted;
  }, [category, products, selectedSubId, sortBy, offersOnly]);

  if (!category) {
    return (
      <div className="container" style={{ paddingTop: 40 }}>
        <div className="empty-state card">
          <h2 style={{ margin: 0 }}>
            {!isBackendAuth && catalogRequiresAuth
              ? 'Login to view live categories'
              : 'No categories available'}
          </h2>
          {!isBackendAuth && catalogRequiresAuth && (
            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: 8 }}
              onClick={() => openAuthModal('login')}
            >
              Login / Register
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="container" style={{ paddingTop: 18 }}>
      <div className="page-back-row">
        <button
          type="button"
          className="icon-circle-btn"
          onClick={() => navigate(-1)}
          aria-label="Go back"
        >
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 className="page-title">{category.name}</h1>
          {category.subtitle && (
            <div style={{ fontSize: 12.5, color: 'var(--secondary-text)' }}>
              {category.subtitle}
            </div>
          )}
        </div>
      </div>

      {/* Category switcher pills */}
      <div className="chips-row scroll-mobile" style={{ marginBottom: 16 }}>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`chip ${c.id === category.id ? 'active' : ''}`}
            onClick={() => {
              setSelectedSubId('all');
              navigate(`/categories/${c.id}`);
            }}
          >
            {c.name}
          </button>
        ))}
      </div>

      {/* Blinkit-style Sidebar + Product Grid */}
      <div className="listing-layout">
        <aside className="subcategory-sidebar">
          <button
            type="button"
            className={`subcat-btn ${selectedSubId === 'all' ? 'active' : ''}`}
            onClick={() => setSelectedSubId('all')}
          >
            <img src={category.imageUrl} alt="All" />
            <span>All Items</span>
          </button>
          {category.subcategories.map((sub) => (
            <button
              key={sub.id}
              type="button"
              className={`subcat-btn ${selectedSubId === sub.id ? 'active' : ''}`}
              onClick={() => setSelectedSubId(sub.id)}
            >
              <img src={sub.imageUrl} alt={sub.name} />
              <span>{sub.name}</span>
            </button>
          ))}
        </aside>

        <div>
          {/* Filter / Sort Toolbar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              marginBottom: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 12.5,
                  color: 'var(--secondary-text)',
                  fontWeight: 600,
                }}
              >
                <SlidersHorizontal size={14} /> {filteredProducts.length} items
              </span>
              <button
                type="button"
                className={`chip ${offersOnly ? 'active' : ''}`}
                style={{ padding: '5px 12px', fontSize: 12 }}
                onClick={() => setOffersOnly((v) => !v)}
              >
                Best Offers
              </button>
            </div>

            <select
              className="form-select"
              style={{ width: 'auto', maxWidth: '100%', padding: '7px 10px', fontSize: 12.5 }}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ProductSortOption)}
            >
              <option value="popularity">Sort: Popular</option>
              <option value="priceLowToHigh">Price: Low to High</option>
              <option value="priceHighToLow">Price: High to Low</option>
              <option value="discount">Highest Discount</option>
            </select>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="empty-state card">
              <h3 style={{ margin: 0 }}>No products found</h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--secondary-text)' }}>
                Try clearing filters or browsing another subcategory.
              </p>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setOffersOnly(false);
                  setSelectedSubId('all');
                }}
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="product-grid">
              {filteredProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
