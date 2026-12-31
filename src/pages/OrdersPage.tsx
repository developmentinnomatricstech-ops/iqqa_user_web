import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, ReceiptText, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { OrderStatus } from '../types';
import { formatCurrency, formatOrderDate } from '../utils/formatters';

type Filter = 'all' | 'active' | 'completed';

const ACTIVE_STATUSES: OrderStatus[] = ['placed', 'preparing', 'packed', 'outForDelivery'];

export function statusBadgeMeta(status: OrderStatus): { label: string; cls: string } {
  switch (status) {
    case 'placed':
      return { label: 'Order Placed', cls: 'status-blue' };
    case 'preparing':
      return { label: 'Preparing', cls: 'status-orange' };
    case 'packed':
      return { label: 'Packed', cls: 'status-orange' };
    case 'outForDelivery':
      return { label: 'Out for Delivery', cls: 'status-blue' };
    case 'delivered':
      return { label: 'Delivered', cls: 'status-green' };
    case 'cancelled':
      return { label: 'Cancelled', cls: 'status-red' };
    default:
      return { label: 'Pending', cls: 'status-gray' };
  }
}

export const OrdersPage: React.FC = () => {
  const navigate = useNavigate();
  const { orders, ordersLoading, isBackendAuth, openAuthModal, refreshOrders } = useApp();
  const [filter, setFilter] = useState<Filter>('all');

  const visibleOrders = orders.filter((o) => {
    const isActive = ACTIVE_STATUSES.includes(o.status);
    if (filter === 'active') return isActive;
    if (filter === 'completed') return !isActive;
    return true;
  });

  return (
    <div className="page-muted" style={{ paddingTop: 20, paddingBottom: 40 }}>
      <div className="container">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 10 }}>
          <h1 className="page-title">Orders</h1>
          {isBackendAuth && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={ordersLoading}
              onClick={() => void refreshOrders()}
            >
              <RefreshCw size={14} /> {ordersLoading ? 'Refreshing...' : 'Refresh'}
            </button>
          )}
        </div>

        <div className="chips-row" style={{ marginBottom: 18 }}>
          {(
            [
              ['all', 'All Orders'],
              ['active', 'Active'],
              ['completed', 'Completed'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`chip ${filter === key ? 'active' : ''}`}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {!isBackendAuth ? (
          <div className="empty-state card">
            <div className="empty-state-icon">
              <ReceiptText size={28} />
            </div>
            <h3 style={{ margin: 0 }}>Login to view your orders</h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--secondary-text)' }}>
              Sign in to track live deliveries, generate OTPs, and view order history.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: 8 }}
              onClick={() => openAuthModal('login')}
            >
              Login / Register
            </button>
          </div>
        ) : visibleOrders.length === 0 ? (
          <div className="empty-state card">
            <div className="empty-state-icon">
              <ReceiptText size={28} />
            </div>
            <h3 style={{ margin: 0 }}>No orders found</h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--secondary-text)' }}>
              Place your first order to track deliveries here.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: 8 }}
              onClick={() => navigate('/')}
            >
              Browse Products
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {visibleOrders.map((order) => {
              const badge = statusBadgeMeta(order.status);
              const totalQty = order.items.reduce((s, i) => s + i.quantity, 0);
              return (
                <button
                  key={order.id}
                  type="button"
                  className="card card-padded"
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                  onClick={() => navigate(`/orders/${order.id}`)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 800 }}>
                        Order #{order.orderNumber}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--secondary-text)' }}>
                        {formatOrderDate(order.createdAt)}
                      </div>
                    </div>
                    <span className={`status-pill ${badge.cls}`}>{badge.label}</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    {order.items.slice(0, 4).map((item) => (
                      <img
                        key={`${item.productId}-${item.variantId}`}
                        src={item.image}
                        alt={item.name}
                        className="thumb-studio"
                        style={{
                          width: 46,
                          height: 46,
                          borderRadius: 9,
                        }}
                      />
                    ))}
                    {order.items.length > 4 && (
                      <span style={{ fontSize: 12, color: 'var(--secondary-text)', fontWeight: 600 }}>
                        +{order.items.length - 4} more
                      </span>
                    )}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      borderTop: '1px solid var(--divider)',
                      paddingTop: 10,
                      fontSize: 13.5,
                    }}
                  >
                    <span>
                      {totalQty} item{totalQty === 1 ? '' : 's'} •{' '}
                      <strong>{formatCurrency(order.finalTotal)}</strong>
                    </span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                        color: 'var(--blinkit-green)',
                        fontWeight: 700,
                      }}
                    >
                      View Details <ChevronRight size={16} />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
