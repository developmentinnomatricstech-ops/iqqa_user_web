import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DynamicBanner } from '../types';

interface DynamicBannerCarouselProps {
  banners: DynamicBanner[];
  loading?: boolean;
}

const AUTO_SLIDE_MS = 5000;
const SWIPE_THRESHOLD_PX = 40;

export const DynamicBannerCarousel: React.FC<DynamicBannerCarouselProps> = ({
  banners,
  loading = false,
}) => {
  const navigate = useNavigate();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const touchStartXRef = useRef<number | null>(null);
  const touchDeltaXRef = useRef<number>(0);

  // Keep activeIndex in bounds whenever banners array changes
  useEffect(() => {
    if (banners.length === 0) {
      setActiveIndex(0);
    } else if (activeIndex >= banners.length) {
      setActiveIndex(0);
    }
  }, [banners.length, activeIndex]);

  const goTo = useCallback(
    (index: number) => {
      if (banners.length === 0) return;
      const wrapped = ((index % banners.length) + banners.length) % banners.length;
      setActiveIndex(wrapped);
    },
    [banners.length],
  );

  const goNext = useCallback(() => goTo(activeIndex + 1), [activeIndex, goTo]);
  const goPrev = useCallback(() => goTo(activeIndex - 1), [activeIndex, goTo]);

  // Auto-advance every 5 seconds when more than 1 banner is present and not paused
  useEffect(() => {
    if (banners.length <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % banners.length);
    }, AUTO_SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [banners.length, paused]);

  if (loading) {
    return (
      <div className="dyn-banner-skeleton" aria-label="Loading promotions" role="status">
        <div className="dyn-banner-shimmer" />
      </div>
    );
  }

  if (banners.length === 0) return null;

  const handleBannerClick = (banner: DynamicBanner) => {
    const target = banner.target.trim();
    if (!target) return;
    if (/^https?:\/\//i.test(target)) {
      window.open(target, '_blank', 'noopener,noreferrer');
      return;
    }
    if (target.startsWith('/')) {
      navigate(target);
      return;
    }
    navigate(`/categories/${target}`);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setPaused(true);
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
    touchDeltaXRef.current = 0;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    touchDeltaXRef.current = (e.touches[0]?.clientX ?? 0) - touchStartXRef.current;
  };

  const handleTouchEnd = () => {
    const delta = touchDeltaXRef.current;
    touchStartXRef.current = null;
    touchDeltaXRef.current = 0;
    if (banners.length > 1 && Math.abs(delta) >= SWIPE_THRESHOLD_PX) {
      if (delta < 0) goNext();
      else goPrev();
    }
    window.setTimeout(() => setPaused(false), 1200);
  };

  return (
    <section
      className="dyn-banner-carousel"
      aria-label="Promotional banners"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      <div className="dyn-banner-viewport">
        <div
          className="dyn-banner-track"
          style={{ transform: `translate3d(-${activeIndex * 100}%, 0, 0)` }}
        >
          {banners.map((banner, idx) => {
            const clickable = Boolean(banner.target.trim());
            const imgFailed = Boolean(failedImages[banner.id]) || !banner.imageUrl;

            const inner = imgFailed ? (
              <div className="dyn-banner-fallback">
                {banner.name && <h3 className="dyn-banner-fallback-title">{banner.name}</h3>}
                {banner.subtitle && (
                  <p className="dyn-banner-fallback-sub">{banner.subtitle}</p>
                )}
              </div>
            ) : (
              <>
                <img
                  src={banner.imageUrl}
                  alt=""
                  aria-hidden="true"
                  className="dyn-banner-bg-blur"
                  loading={idx === 0 ? 'eager' : 'lazy'}
                />
                <img
                  src={banner.imageUrl}
                  alt={banner.name || banner.subtitle || 'Promotional banner'}
                  className="dyn-banner-img"
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  onError={() =>
                    setFailedImages((prev) => ({ ...prev, [banner.id]: true }))
                  }
                />
                {(banner.name || banner.subtitle) && (
                  <div className="dyn-banner-overlay">
                    {banner.name && <div className="dyn-banner-title">{banner.name}</div>}
                    {banner.subtitle && (
                      <div className="dyn-banner-subtitle">{banner.subtitle}</div>
                    )}
                  </div>
                )}
              </>
            );

            return clickable ? (
              <button
                key={banner.id}
                type="button"
                className="dyn-banner-slide clickable"
                onClick={() => handleBannerClick(banner)}
                aria-label={banner.name || 'Open promotion'}
              >
                {inner}
              </button>
            ) : (
              <div key={banner.id} className="dyn-banner-slide">
                {inner}
              </div>
            );
          })}
        </div>

        {banners.length > 1 && (
          <>
            <button
              type="button"
              className="dyn-banner-arrow left"
              onClick={goPrev}
              aria-label="Previous banner"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              className="dyn-banner-arrow right"
              onClick={goNext}
              aria-label="Next banner"
            >
              <ChevronRight size={20} />
            </button>
          </>
        )}
      </div>

      {banners.length > 1 && (
        <div className="dyn-banner-dots" role="tablist" aria-label="Banner slides">
          {banners.map((b, i) => (
            <button
              key={b.id}
              type="button"
              role="tab"
              aria-selected={i === activeIndex}
              aria-label={`Go to banner ${i + 1}`}
              className={`dyn-banner-dot ${i === activeIndex ? 'active' : ''}`}
              onClick={() => goTo(i)}
            />
          ))}
        </div>
      )}
    </section>
  );
};
