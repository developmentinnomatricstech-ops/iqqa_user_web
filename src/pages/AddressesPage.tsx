import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DEFAULT_COORDS } from '../services/api';
import { formatFullAddress } from '../utils/formatters';
import { DeliveryLocationMap } from '../components/DeliveryLocationMap';

export const AddressesPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    addresses,
    selectedAddress,
    selectAddress,
    deleteAddress,
    setAddressModalOpen,
  } = useApp();

  return (
    <div className="page-muted" style={{ paddingTop: 20, paddingBottom: 40 }}>
      <div className="container">
        <div className="page-back-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <button type="button" className="icon-circle-btn" onClick={() => navigate(-1)}>
              <ArrowLeft size={18} />
            </button>
            <h1 className="page-title">Saved Addresses</h1>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setAddressModalOpen(true)}
          >
            <Plus size={16} /> Add Address
          </button>
        </div>

        {selectedAddress && (
          <div style={{ marginBottom: 16 }}>
            <DeliveryLocationMap
              height={220}
              lat={selectedAddress.latitude ?? DEFAULT_COORDS.latitude}
              lng={selectedAddress.longitude ?? DEFAULT_COORDS.longitude}
              label={`Delivering to ${selectedAddress.label}`}
              sublabel={formatFullAddress(selectedAddress)}
            />
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {addresses.map((addr) => {
            const active = selectedAddress?.id === addr.id;
            return (
              <div
                key={addr.id}
                className="card card-padded"
                style={{
                  border: active
                    ? '2px solid var(--blinkit-green)'
                    : '1px solid var(--card-border)',
                  background: active ? 'var(--blinkit-green-bg)' : '#fff',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 12,
                }}
              >
                <div style={{ flex: 1, minWidth: 0, cursor: 'pointer', wordBreak: 'break-word' }} onClick={() => selectAddress(addr.id)}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 15 }}>{addr.label}</strong>
                    {active && (
                      <span className="status-pill status-green">
                        <Check size={11} /> Selected
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 13.5, marginTop: 4 }}>
                    {addr.fullName} • {addr.phone}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--secondary-text)', marginTop: 2 }}>
                    {formatFullAddress(addr)}
                  </div>
                </div>
                {addresses.length > 1 && (
                  <button
                    type="button"
                    className="icon-circle-btn"
                    onClick={() => deleteAddress(addr.id)}
                    aria-label="Delete address"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
