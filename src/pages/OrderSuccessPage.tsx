import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Clock } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCurrency } from '../utils/formatters';

export const OrderSuccessPage: React.FC = () => {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { orders } = useApp();
  const order = orders.find((o) => o.id === orderId);

  return (
    <div className="container" style={{ paddingTop: 48, paddingBottom: 48 }}>
      <div className="card card-padded order-success-card">
        <div
          style={{
            width: 72,
            height: 72,
            borderRadius: '50%',
            background: 'var(--success-green-light)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 18px',
          }}
        >
          <CheckCircle2 size={42} color="var(--blinkit-green)" />
        </div>

        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800 }}>
          Order Confirmed!
        </h1>
        <p style={{ margin: '8px 0 0', color: 'var(--secondary-text)', fontSize: 14 }}>
          Thank you for shopping with IQQA. Your order is being packed right now.
        </p>

        {order && (
          <div
            className="card-soft"
            style={{
              marginTop: 22,
              padding: 16,
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              fontSize: 13.5,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--secondary-text)' }}>Order Number</span>
              <strong>#{order.orderNumber}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--secondary-text)' }}>Amount</span>
              <strong>{formatCurrency(order.finalTotal)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--secondary-text)' }}>Payment</span>
              <strong>{order.paymentMethod}</strong>
            </div>
            {order.paymentId && (
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px 12px' }}>
                <span style={{ color: 'var(--secondary-text)' }}>Payment ID</span>
                <code style={{ fontSize: 12, fontWeight: 700, wordBreak: 'break-all' }}>{order.paymentId}</code>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: 'var(--secondary-text)' }}>Estimated Arrival</span>
              <span className="status-pill status-green">
                <Clock size={12} /> 10 mins
              </span>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 24 }}>
          {order && (
            <button
              type="button"
              className="btn btn-primary btn-full"
              onClick={() => navigate(`/orders/${order.id}`)}
            >
              Track Order
            </button>
          )}
          <button
            type="button"
            className="btn btn-outline btn-full"
            onClick={() => navigate('/')}
          >
            Continue Shopping
          </button>
        </div>
      </div>
    </div>
  );
};
