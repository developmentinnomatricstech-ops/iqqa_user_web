import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  Heart,
  ShieldCheck,
  Store,
  Truck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Product } from '../types';
import { DEFAULT_COORDS, iqqaApi, isUuid, mapListingToProduct } from '../services/api';
import { formatCurrency, getDiscountPercentage } from '../utils/formatters';
import { FoodTypeMark } from '../components/FoodTypeMark';
import { QuantitySelector } from '../components/QuantitySelector';
import { ProductShelf } from '../components/ProductShelf';

export const ProductDetailsPage: React.FC = () => {
  const { productId } = useParams();
  const navigate = useNavigate();
  const {
    isBackendAuth,
    catalogRequiresAuth,
    openAuthModal,
    selectedAddress,
    categories,
    products,
    addToCart,
    incrementItem,
    decrementItem,
    getProductQuantity,
    favorites,
    toggleFavorite,
  } = useApp();

  const localProduct = products.find((p) => p.id === productId);
  const [fetchedProduct, setFetchedProduct] = useState<Product | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);

  useEffect(() => {
    setSelectedVariantIdx(0);
    setFetchedProduct(null);
  }, [productId]);

  useEffect(() => {
    if (localProduct || !isUuid(productId)) return;
    let cancelled = false;
    setLoadingDetail(true);
    iqqaApi
      .discoverById(
        productId!,
        {
          latitude: selectedAddress?.latitude ?? DEFAULT_COORDS.latitude,
          longitude: selectedAddress?.longitude ?? DEFAULT_COORDS.longitude,
        },
        isBackendAuth,
      )
      .then((res) => {
        if (!cancelled) setFetchedProduct(mapListingToProduct(res.data));
      })
      .catch(() => {
        if (!cancelled) setFetchedProduct(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [localProduct, isBackendAuth, productId, selectedAddress?.latitude, selectedAddress?.longitude]);

  const product = localProduct ?? fetchedProduct;

  if (loadingDetail && !product) {
    return (
      <div className="container" style={{ paddingTop: 40 }}>
        <div className="empty-state card">
          <h2>Loading product...</h2>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="container" style={{ paddingTop: 40 }}>
        <div className="empty-state card">
          <h2>
            {!isBackendAuth && catalogRequiresAuth
              ? 'Login to view this product'
              : 'Product not found'}
          </h2>
          {!isBackendAuth && catalogRequiresAuth ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openAuthModal('login')}
            >
              Login / Register
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
              Back to Home
            </button>
          )}
        </div>
      </div>
    );
  }

  const category = categories.find((c) => c.id === product.categoryId);
  const variant = product.variants[selectedVariantIdx] ?? product.variants[0];
  const discount = getDiscountPercentage(variant.price, variant.mrp);
  const qty = getProductQuantity(product.id, variant.id);
  const isFav = favorites.includes(product.id);
  const related = products
    .filter((p) => p.categoryId === product.categoryId && p.id !== product.id)
    .slice(0, 5);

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
        <div style={{ fontSize: 13, color: 'var(--secondary-text)', minWidth: 0, overflowWrap: 'anywhere' }}>
          Home / {category?.name ?? 'Catalog'} /{' '}
          <strong style={{ color: 'var(--primary-text)' }}>{product.name}</strong>
        </div>
      </div>

      <div className="product-detail-grid">
        {/* Image Panel */}
        <div className="pdp-image-card">
          {discount > 0 && (
            <div className="discount-ribbon" style={{ fontSize: 11, padding: '6px 9px' }}>
              {discount}%
              <br />
              OFF
            </div>
          )}
          <button
            type="button"
            className={`fav-btn ${isFav ? 'active' : ''}`}
            style={{ width: 36, height: 36, top: 14, right: 14 }}
            onClick={() => toggleFavorite(product.id)}
            aria-label={isFav ? 'Remove from favorites' : 'Save to favorites'}
          >
            <Heart size={18} fill={isFav ? 'currentColor' : 'none'} />
          </button>
          <img src={product.image} alt={product.name} />
        </div>

        {/* Details Panel */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="eta-pill" style={{ fontSize: 11, padding: '4px 8px' }}>
              <Clock size={12} /> 10 MINS
            </span>
            {product.foodType && <FoodTypeMark type={product.foodType} />}
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 12,
                color: 'var(--secondary-text)',
                marginLeft: 'auto',
              }}
            >
              <Store size={13} /> {product.storeName}
            </span>
          </div>

          <h1 className="pdp-title">
            {product.name}
          </h1>

          {/* Variant selector */}
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>
              Select Unit
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {product.variants.map((v, idx) => {
                const active = idx === selectedVariantIdx;
                const vDisc = getDiscountPercentage(v.price, v.mrp);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVariantIdx(idx)}
                    style={{
                      padding: '10px 14px',
                      borderRadius: 10,
                      border: active
                        ? '2px solid var(--blinkit-green)'
                        : '1px solid var(--card-border)',
                      background: active ? 'var(--blinkit-green-bg)' : 'var(--white)',
                      textAlign: 'left',
                      cursor: 'pointer',
                      minWidth: 115,
                    }}
                  >
                    <div style={{ fontSize: 12.5, fontWeight: 700 }}>{v.label}</div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 3 }}>
                      <strong style={{ fontSize: 13.5 }}>{formatCurrency(v.price)}</strong>
                      {v.mrp > v.price && (
                        <span
                          style={{
                            fontSize: 11,
                            color: 'var(--muted-text)',
                            textDecoration: 'line-through',
                          }}
                        >
                          {formatCurrency(v.mrp)}
                        </span>
                      )}
                    </div>
                    {vDisc > 0 && (
                      <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--blinkit-green)' }}>
                        {vDisc}% off
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Price & CTA */}
          <div className="card card-padded pdp-price-cta-card">
            <div>
              <div style={{ fontSize: 12, color: 'var(--secondary-text)' }}>
                {variant.label}
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{ fontSize: 24, fontWeight: 800 }}>
                  {formatCurrency(variant.price)}
                </span>
                {variant.mrp > variant.price && (
                  <span
                    style={{
                      fontSize: 14,
                      color: 'var(--muted-text)',
                      textDecoration: 'line-through',
                    }}
                  >
                    MRP {formatCurrency(variant.mrp)}
                  </span>
                )}
              </div>
              <div style={{ fontSize: 11, color: 'var(--secondary-text)' }}>
                (Inclusive of all taxes)
              </div>
            </div>

            {qty > 0 ? (
              <QuantitySelector
                size="lg"
                quantity={qty}
                onIncrement={() => incrementItem(product.id, variant.id)}
                onDecrement={() => decrementItem(product.id, variant.id)}
                disabledIncrement={qty >= variant.quantity}
              />
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                style={{ minWidth: 140 }}
                onClick={() => addToCart(product, variant)}
              >
                Add to Cart
              </button>
            )}
          </div>

          {/* Description */}
          <div>
            <h3 style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 700 }}>
              Product Details
            </h3>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--secondary-text)', lineHeight: 1.6 }}>
              {product.description}
            </p>
          </div>

          {/* Why shop with IQQA */}
          <div className="pdp-trust-grid">
            <div className="card-soft" style={{ padding: 12, display: 'flex', gap: 10, alignItems: 'center' }}>
              <Truck size={20} color="var(--blinkit-green)" />
              <div style={{ fontSize: 12 }}>
                <strong>Superfast Delivery</strong>
                <div style={{ color: 'var(--secondary-text)' }}>In ~10 minutes</div>
              </div>
            </div>
            <div className="card-soft" style={{ padding: 12, display: 'flex', gap: 10, alignItems: 'center' }}>
              <ShieldCheck size={20} color="var(--blinkit-green)" />
              <div style={{ fontSize: 12 }}>
                <strong>Quality Checked</strong>
                <div style={{ color: 'var(--secondary-text)' }}>Freshness guaranteed</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <ProductShelf
          title="Similar Products"
          products={related}
          onSeeAll={category ? () => navigate(`/categories/${category.id}`) : undefined}
        />
      )}
    </div>
  );
};
