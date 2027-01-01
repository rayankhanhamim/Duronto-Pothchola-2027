import { Link, useLocation } from 'react-router-dom';
import { useBrand } from '../context/BrandContext';

export default function SiteHeader({ compact = false }) {
  const { brand } = useBrand();
  const location = useLocation();

  const navItems = [
    { to: '/results', label: 'Results' },
    { to: '/certificate', label: 'Certificate' },
  ];

  const targetHeight = Math.min(160, Math.max(28, Number(brand.logo_height_px) || 52));
  const logoStyle = compact
    ? { height: `${Math.min(44, Math.max(28, Math.round(targetHeight * 0.65)))}px` }
    : { height: `clamp(28px, 14vw, ${targetHeight}px)` };

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-rule">
      <div
        className={`max-w-6xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-4 ${
          compact ? 'py-2.5' : 'py-3 sm:py-3.5'
        }`}
      >
        {/* Wide responsive image logo (falls back to event name if no logo uploaded) */}
        <Link to="/" className="flex items-center min-w-0 shrink">
          {brand.logo_url ? (
            <img
              src={brand.logo_url}
              alt={brand.header_text || 'Event logo'}
              className="w-auto max-w-[58vw] sm:max-w-[400px] lg:max-w-[480px] object-contain object-left transition-[height] duration-150"
              style={logoStyle}
            />
          ) : (
            <span
              className="font-display font-bold tracking-tight truncate"
              style={{
                color: brand.main_color_hex,
                fontSize: compact ? '16px' : `clamp(16px, 4.5vw, ${Math.min(34, Math.round(targetHeight * 0.38))}px)`,
              }}
            >
              {brand.header_text}
            </span>
          )}
        </Link>

        {/* Public nav only — Admin is hidden and accessed directly via /admin */}
        {!compact && (
          <nav className="flex items-center gap-5 sm:gap-7 shrink-0">
            {navItems.map(({ to, label }) => {
              const active = location.pathname.startsWith(to);
              return (
                <Link
                  key={to}
                  to={to}
                  className={`py-1.5 text-sm font-medium border-b-2 transition ${
                    active
                      ? 'text-ink'
                      : 'border-transparent text-muted hover:text-ink'
                  }`}
                  style={
                    active
                      ? { borderColor: brand.main_color_hex, color: brand.main_color_hex }
                      : undefined
                  }
                >
                  {label}
                </Link>
              );
            })}
          </nav>
        )}
      </div>
    </header>
  );
}
