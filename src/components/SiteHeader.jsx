import { Link, useLocation } from 'react-router-dom';
import { useBrand } from '../context/BrandContext';

export default function SiteHeader({ compact = false }) {
  const { brand } = useBrand();
  const location = useLocation();

  const navItems = [
    { to: '/results', label: 'Results' },
    { to: '/certificate', label: 'Certificate' },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-rule">
      <div
        className="max-w-6xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-4"
        style={{ height: compact ? '52px' : '68px' }}
      >
        {/* Wide image logo only (falls back to clean event name if no logo uploaded yet) */}
        <Link to="/" className="flex items-center min-w-0 shrink">
          {brand.logo_url ? (
            <img
              src={brand.logo_url}
              alt={brand.header_text || 'Event logo'}
              className={`${compact ? 'h-8 max-w-[180px]' : 'h-10 sm:h-12 max-w-[220px] sm:max-w-[280px]'} w-auto object-contain`}
            />
          ) : (
            <span
              className="font-display font-bold tracking-tight text-base sm:text-lg truncate"
              style={{ color: brand.main_color_hex }}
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
