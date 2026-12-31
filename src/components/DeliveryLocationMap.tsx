import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { Crosshair, MapPin } from 'lucide-react';

export interface ReverseGeocodedAddress {
  street?: string;
  locality?: string;
  city?: string;
  pincode?: string;
  displayLabel: string;
}

export async function reverseGeocode(
  lat: number,
  lng: number,
): Promise<ReverseGeocodedAddress | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=18&addressdetails=1`,
      {
        headers: { Accept: 'application/json' },
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      display_name?: string;
      address?: Record<string, string | undefined>;
    };
    const addr = data.address ?? {};
    const street = [addr.road, addr.residential].filter(Boolean).join(', ');
    const locality =
      addr.suburb || addr.neighbourhood || addr.quarter || addr.city_district || '';
    const city =
      addr.city || addr.town || addr.village || addr.state_district || '';
    const pincode = (addr.postcode || '').replace(/\D/g, '').slice(0, 6);
    const shortParts = [addr.road || locality, city || addr.state].filter(Boolean);
    const displayLabel =
      shortParts.length > 0
        ? shortParts.join(', ')
        : data.display_name?.split(',').slice(0, 2).join(', ') || 'Selected location';
    return {
      street: street || undefined,
      locality: locality || undefined,
      city: city || undefined,
      pincode: pincode || undefined,
      displayLabel,
    };
  } catch {
    return null;
  }
}

interface DeliveryLocationMapProps {
  lat: number;
  lng: number;
  label?: string;
  sublabel?: string;
  height?: number;
  interactive?: boolean;
  onLocationChange?: (lat: number, lng: number) => void;
  onLocateClick?: () => void;
  locating?: boolean;
}

function createDropPinIcon() {
  return L.divIcon({
    className: 'dlm-pin-icon',
    html: '<div class="dlm-static-pin"><span></span></div>',
    iconSize: [28, 36],
    iconAnchor: [14, 34],
  });
}

export const DeliveryLocationMap: React.FC<DeliveryLocationMapProps> = ({
  lat,
  lng,
  label,
  sublabel,
  height = 230,
  interactive = false,
  onLocationChange,
  onLocateClick,
  locating = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const pinWrapRef = useRef<HTMLDivElement | null>(null);
  const ignoreNextMoveRef = useRef(false);
  const onChangeRef = useRef(onLocationChange);
  onChangeRef.current = onLocationChange;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [lat, lng],
      zoom: 16,
      zoomControl: false,
      scrollWheelZoom: false,
      dragging: interactive,
      doubleClickZoom: interactive,
      touchZoom: interactive,
      boxZoom: false,
      keyboard: interactive,
    });

    L.tileLayer('https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
      attribution: '&copy; Google Maps',
      maxZoom: 20,
    }).addTo(map);

    if (interactive) {
      L.control.zoom({ position: 'bottomright' }).addTo(map);

      map.on('movestart', () => {
        pinWrapRef.current?.classList.add('moving');
      });

      map.on('moveend', () => {
        pinWrapRef.current?.classList.remove('moving');
        if (ignoreNextMoveRef.current) {
          ignoreNextMoveRef.current = false;
          return;
        }
        const center = map.getCenter();
        onChangeRef.current?.(center.lat, center.lng);
      });
    } else {
      markerRef.current = L.marker([lat, lng], {
        icon: createDropPinIcon(),
        interactive: false,
      }).addTo(map);
    }

    mapRef.current = map;

    const timer1 = window.setTimeout(() => map.invalidateSize(), 150);
    const timer2 = window.setTimeout(() => map.invalidateSize(), 420);
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => map.invalidateSize())
        : null;
    observer?.observe(el);

    return () => {
      window.clearTimeout(timer1);
      window.clearTimeout(timer2);
      observer?.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Mount once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive]);

  // Keep map centered when parent updates coords externally (e.g., Locate Me / address switch)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const curr = map.getCenter();
    const movedEnough =
      Math.abs(curr.lat - lat) > 0.00005 || Math.abs(curr.lng - lng) > 0.00005;

    if (movedEnough) {
      ignoreNextMoveRef.current = true;
      map.setView([lat, lng], Math.max(map.getZoom(), 16), { animate: true });
    }
    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
    }
  }, [lat, lng]);

  return (
    <div className="dlm-card">
      <div className="dlm-map-wrap" style={{ height }}>
        <div
          ref={containerRef}
          className="dlm-map-canvas"
          aria-label="Customer delivery location map"
        />

        {/* Zepto-style fixed center pin when picking delivery location */}
        {interactive && (
          <div ref={pinWrapRef} className="dlm-center-pin" aria-hidden="true">
            <div className="dlm-pin-bubble">
              Order will be delivered here
            </div>
            <div className="dlm-pin-head">
              <span />
            </div>
            <div className="dlm-pin-stem" />
            <div className="dlm-pin-shadow" />
          </div>
        )}

        {interactive && onLocateClick && (
          <button
            type="button"
            className="dlm-locate-btn"
            onClick={onLocateClick}
            disabled={locating}
          >
            <Crosshair size={14} /> {locating ? 'Locating...' : 'Use current location'}
          </button>
        )}
      </div>

      {(label || sublabel) && (
        <div className="dlm-footer">
          <div className="dlm-footer-icon">
            <MapPin size={16} />
          </div>
          <div className="dlm-footer-text">
            <div className="dlm-footer-title">{label || 'Delivery Location'}</div>
            {sublabel && <div className="dlm-footer-sub">{sublabel}</div>}
          </div>
        </div>
      )}
    </div>
  );
};
