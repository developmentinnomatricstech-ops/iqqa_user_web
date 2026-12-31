import React, { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { SiteHeader } from './components/SiteHeader';
import { FloatingBottomNav } from './components/FloatingBottomNav';
import { CartDrawer } from './components/CartDrawer';
import { AddressModal } from './components/AddressModal';
import { AuthModal } from './components/AuthModal';
import { LogoutConfirmModal } from './components/LogoutConfirmModal';
import { SplashOverlay } from './components/SplashOverlay';
import { SiteFooter } from './components/SiteFooter';

import { HomePage } from './pages/HomePage';
import { CategoriesPage } from './pages/CategoriesPage';
import { CategoryProductsPage } from './pages/CategoryProductsPage';
import { DealsPage } from './pages/DealsPage';
import { SearchPage } from './pages/SearchPage';
import { ProductDetailsPage } from './pages/ProductDetailsPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrderSuccessPage } from './pages/OrderSuccessPage';
import { OrdersPage } from './pages/OrdersPage';
import { OrderDetailsPage } from './pages/OrderDetailsPage';
import { ProfilePage } from './pages/ProfilePage';
import { AddressesPage } from './pages/AddressesPage';
import { HelpSupportPage } from './pages/HelpSupportPage';
import { AuthPage } from './pages/AuthPage';

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

const AppShell: React.FC = () => {
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const { toastMessage, addressModalOpen, authModalOpen, logoutModalOpen } = useApp();

  // Lock background scroll while a modal or drawer is open (especially on mobile)
  useEffect(() => {
    const locked = cartDrawerOpen || addressModalOpen || authModalOpen || logoutModalOpen;
    const prev = document.body.style.overflow;
    if (locked) document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [cartDrawerOpen, addressModalOpen, authModalOpen]);

  return (
    <div className="app-shell">
      <SplashOverlay />
      <ScrollToTop />
      <SiteHeader onOpenCartDrawer={() => setCartDrawerOpen(true)} />

      <main className="app-main">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/categories/:categoryId" element={<CategoryProductsPage />} />
          <Route path="/deals" element={<DealsPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/product/:productId" element={<ProductDetailsPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/order-success/:orderId" element={<OrderSuccessPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/orders/:orderId" element={<OrderDetailsPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/addresses" element={<AddressesPage />} />
          <Route path="/support" element={<HelpSupportPage />} />
          <Route path="/login" element={<AuthPage initialTab="login" />} />
          <Route path="/register" element={<AuthPage initialTab="register" />} />
          <Route path="/forgot-password" element={<AuthPage initialTab="forgot" />} />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </main>

      <SiteFooter />
      <FloatingBottomNav onOpenCartDrawer={() => setCartDrawerOpen(true)} />
      <CartDrawer open={cartDrawerOpen} onClose={() => setCartDrawerOpen(false)} />
      <AddressModal />
      <AuthModal />
      <LogoutConfirmModal />

      {toastMessage && <div className="toast">{toastMessage}</div>}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </BrowserRouter>
  );
};

export default App;
