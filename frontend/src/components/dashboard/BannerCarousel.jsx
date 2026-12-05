// frontend/src/components/dashboard/BannerCarousel.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import { getPublicBanners } from '../../apis/adminApi';

const BannerCarousel = ({ placement = 'dashboard' }) => {
  const navigate = useNavigate();
  const [banners, setBanners] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [failedIds, setFailedIds] = useState({});

  useEffect(() => {
    let mounted = true;
    const loadBanners = async () => {
      try {
        const res = await getPublicBanners('web', placement);
        if (mounted && res.success && Array.isArray(res.data)) {
          setBanners(res.data);
        }
      } catch {
        // Silently ignore if banners unavailable
      }
    };
    loadBanners();
    return () => {
      mounted = false;
    };
  }, [placement]);

  const visibleBanners = banners.filter((b) => !failedIds[b.id]);

  useEffect(() => {
    if (visibleBanners.length <= 1 || paused) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % visibleBanners.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [visibleBanners.length, paused]);

  if (!visibleBanners.length) return null;

  const current = visibleBanners[activeIndex % visibleBanners.length];

  const handleBannerClick = () => {
    if (!current || current.action_type === 'none' || !current.action_value) return;
    if (current.action_type === 'internal_route') {
      navigate(current.action_value);
    } else if (current.action_type === 'external_url' && /^https?:\/\//i.test(current.action_value)) {
      window.open(current.action_value, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onClick={handleBannerClick}
      style={{
        position: 'relative',
        borderRadius: '18px',
        overflow: 'hidden',
        marginBottom: '1.25rem',
        border: '1px solid var(--border-color)',
        boxShadow: '0 6px 20px rgba(0, 0, 0, 0.08)',
        cursor: current.action_type !== 'none' && current.action_value ? 'pointer' : 'default',
        background: '#0f172a',
      }}
    >
      <img
        src={current.image_url}
        alt={current.title}
        loading="lazy"
        onError={() => setFailedIds((prev) => ({ ...prev, [current.id]: true }))}
        style={{
          width: '100%',
          height: '180px',
          objectFit: 'cover',
          display: 'block',
        }}
      />

      {(current.title || current.subtitle) && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(to top, rgba(15, 23, 42, 0.85) 0%, rgba(15, 23, 42, 0.15) 60%, transparent 100%)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            padding: '1rem 1.25rem',
            color: '#ffffff',
          }}
        >
          <div style={{ fontWeight: 800, fontSize: '1.05rem', lineHeight: 1.25 }}>{current.title}</div>
          {current.subtitle && (
            <div style={{ fontSize: '0.84rem', opacity: 0.9, marginTop: '4px' }}>{current.subtitle}</div>
          )}
        </div>
      )}

      {visibleBanners.length > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveIndex((prev) => (prev - 1 + visibleBanners.length) % visibleBanners.length);
            }}
            aria-label="Previous banner"
            style={{
              position: 'absolute',
              top: '50%',
              left: '10px',
              transform: 'translateY(-50%)',
              background: 'rgba(15, 23, 42, 0.55)',
              color: '#fff',
              border: 'none',
              borderRadius: '50%',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <FiChevronLeft size={18} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveIndex((prev) => (prev + 1) % visibleBanners.length);
            }}
            aria-label="Next banner"
            style={{
              position: 'absolute',
              top: '50%',
              right: '10px',
              transform: 'translateY(-50%)',
              background: 'rgba(15, 23, 42, 0.55)',
              color: '#fff',
              border: 'none',
              borderRadius: '50%',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <FiChevronRight size={18} />
          </button>

          <div
            style={{
              position: 'absolute',
              bottom: '10px',
              right: '14px',
              display: 'flex',
              gap: '6px',
            }}
          >
            {visibleBanners.map((b, idx) => (
              <span
                key={b.id}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIndex(idx);
                }}
                style={{
                  width: idx === activeIndex ? '18px' : '7px',
                  height: '7px',
                  borderRadius: '999px',
                  background: idx === activeIndex ? '#10b981' : 'rgba(255, 255, 255, 0.5)',
                  transition: 'all 0.25s ease',
                  cursor: 'pointer',
                }}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default BannerCarousel;
