import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  Heart,
  Headphones,
  LogOut,
  MapPin,
  ReceiptText,
  ShoppingBag,
  User,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ProductCard } from '../components/ProductCard';

export const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const {
    user,
    updateUser,
    openLogoutModal,
    openAuthModal,
    favorites,
    products,
    orders,
    totalItemCount,
  } = useApp();

  const activeOrdersCount = orders.filter((o) =>
    ['placed', 'preparing', 'packed', 'outForDelivery'].includes(o.status),
  ).length;

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [phone, setPhone] = useState(user.phone);
  const [showFavorites, setShowFavorites] = useState(false);

  useEffect(() => {
    setName(user.name);
    setEmail(user.email);
    setPhone(user.phone);
  }, [user]);

  const favProducts = products.filter((p) => favorites.includes(p.id));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateUser({ name, email, phone, isGuest: false });
    if (res.ok) setEditing(false);
  };

  return (
    <div className="page-muted" style={{ paddingTop: 20, paddingBottom: 40 }}>
      <div className="container">
        <h1 className="page-title" style={{ marginBottom: 16 }}>
          My Account
        </h1>

        {/* Header Card */}
        <div className="profile-header-card">
          <img
            src="/assets/images/iqqa_logo_2.png"
            alt="IQQA"
            style={{
              width: 60,
              height: 60,
              borderRadius: 14,
              objectFit: 'cover',
              background: '#000',
              border: '1px solid rgba(255,255,255,0.14)',
              flexShrink: 0,
            }}
          />
          <div className="profile-header-info">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 19, fontWeight: 800 }}>{user.name}</span>
              {!user.isGuest && (
                <span className="profile-session-badge">Active session</span>
              )}
            </div>
            {user.phone && <div style={{ fontSize: 13, color: '#cbd5e1' }}>{user.phone}</div>}
            {user.email && (
              <div style={{ fontSize: 13, color: '#cbd5e1', wordBreak: 'break-word' }}>
                {user.email}
              </div>
            )}
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            style={{ background: '#fff', color: '#111', borderColor: '#fff' }}
            onClick={() =>
              user.isGuest ? openAuthModal('login') : setEditing((v) => !v)
            }
          >
            {user.isGuest ? 'Login' : editing ? 'Cancel' : 'Edit Profile'}
          </button>
        </div>

        {/* Compact Quick Account Stats */}
        <div className="profile-stats-grid">
          <button
            type="button"
            className="profile-stat-card"
            onClick={() => navigate('/orders')}
          >
            <ReceiptText size={16} />
            <span className="profile-stat-value">
              {user.isGuest ? '—' : activeOrdersCount > 0 ? activeOrdersCount : orders.length}
            </span>
            <span className="profile-stat-label">
              {activeOrdersCount > 0 ? 'Active Orders' : 'Orders'}
            </span>
          </button>
          <button
            type="button"
            className="profile-stat-card"
            onClick={() => setShowFavorites((v) => !v)}
          >
            <Heart size={16} />
            <span className="profile-stat-value">{favProducts.length}</span>
            <span className="profile-stat-label">Favorites</span>
          </button>
          <button
            type="button"
            className="profile-stat-card"
            onClick={() => navigate('/cart')}
          >
            <ShoppingBag size={16} />
            <span className="profile-stat-value">{totalItemCount}</span>
            <span className="profile-stat-label">In Cart</span>
          </button>
        </div>

        {/* Profile completion prompt for Google users without a phone number */}
        {!user.isGuest && !user.phone && !editing && (
          <div
            className="card card-padded"
            style={{
              marginBottom: 16,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              borderColor: '#0a0a0a',
              background: '#f4f4f5',
            }}
          >
            <div style={{ fontSize: 13 }}>
              <strong>Complete your profile</strong>
              <div style={{ color: 'var(--secondary-text)', marginTop: 2 }}>
                Add your phone number for faster delivery updates.
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setEditing(true)}
            >
              Add Phone
            </button>
          </div>
        )}

        {editing && (
          <form
            onSubmit={handleSave}
            className="card card-padded"
            style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}
          >
            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input className="form-input" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="form-group">
              <label className="form-label">Email</label>
              <input className="form-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="form-group">
              <label className="form-label">Phone</label>
              <input className="form-input" value={phone} onChange={(e) => setPhone(e.target.value)} required />
            </div>
            <button type="submit" className="btn btn-primary">
              Save Changes
            </button>
          </form>
        )}

        {/* Menu Links */}
        <div className="card" style={{ overflow: 'hidden' }}>
          {[
            {
              icon: User,
              title: user.isGuest ? 'Login / Register' : 'Edit Profile',
              sub: user.isGuest
                ? 'Sign in to manage your account & orders'
                : 'Update name, phone & email',
              onClick: () => (user.isGuest ? openAuthModal('login') : setEditing(true)),
            },
            {
              icon: MapPin,
              title: 'Saved Addresses',
              sub: 'Manage Home, Work & other delivery locations',
              onClick: () => navigate('/addresses'),
            },
            {
              icon: ReceiptText,
              title: 'Your Orders',
              sub: 'Track active orders & view order history',
              onClick: () => navigate('/orders'),
            },
            {
              icon: Heart,
              title: `Saved Favorites (${favProducts.length})`,
              sub: 'Quickly re-add your loved products',
              onClick: () => setShowFavorites((v) => !v),
            },
            {
              icon: Headphones,
              title: 'Help & Support',
              sub: 'FAQs, order help & customer care',
              onClick: () => navigate('/support'),
            },
          ].map((item, idx) => {
            const Icon = item.icon;
            return (
              <button
                key={item.title}
                type="button"
                onClick={item.onClick}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  padding: '14px 16px',
                  background: '#fff',
                  border: 'none',
                  borderTop: idx > 0 ? '1px solid var(--divider)' : 'none',
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <Icon size={20} color="var(--brand-black)" style={{ flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14.5, fontWeight: 700 }}>{item.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--secondary-text)' }}>
                    {item.sub}
                  </div>
                </div>
                <ChevronRight size={18} color="var(--secondary-text)" style={{ flexShrink: 0 }} />
              </button>
            );
          })}
        </div>

        {showFavorites && (
          <div style={{ marginTop: 20 }}>
            <h2 className="section-title" style={{ marginBottom: 12 }}>
              Your Favorites
            </h2>
            {favProducts.length === 0 ? (
              <div className="card card-padded" style={{ textAlign: 'center', color: 'var(--secondary-text)' }}>
                Tap the heart icon on any product to save it here.
              </div>
            ) : (
              <div className="product-grid">
                {favProducts.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            )}
          </div>
        )}

        <div style={{ marginTop: 18 }}>
          {user.isGuest ? (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1, minWidth: 160 }}
                onClick={() => openAuthModal('login')}
              >
                Login
              </button>
              <button
                type="button"
                className="btn btn-outline"
                style={{ flex: 1, minWidth: 160 }}
                onClick={() => openAuthModal('register')}
              >
                Register Account
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-outline btn-full"
              onClick={openLogoutModal}
            >
              <LogOut size={16} /> Logout
            </button>
          )}
        </div>

        <p
          style={{
            textAlign: 'center',
            fontSize: 12,
            color: 'var(--secondary-text)',
            marginTop: 24,
          }}
        >
          IQQA • Shopping Made Smarter
        </p>
      </div>
    </div>
  );
};
