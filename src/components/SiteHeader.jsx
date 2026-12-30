import { Link, useLocation } from 'react-router-dom';
import { Award, BarChart3, Settings } from 'lucide-react';
import { useBrand } from '../context/BrandContext';

export default function SiteHeader({ compact = false }) {
  const { brand } = useBrand();
  const location = useLocation();

  const navItems = [
    { to: '/results', label: 'Results', icon: BarChart3 },
    { to: '/certificate', label: 'Certificate', icon: Award },
    { to: '/admin', label: 'Admin', icon: Settings },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-neutral-200/80">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-3 min-w-0 group">
          {brand.logo_url ? (
            <img
              src={brand.logo_url}
              alt={brand.header_text}
              className="h-9 w-9 rounded-lg object-contain bg-neutral-50 border border-neutral-200/80 shrink-0"
            />
          ) : (
            <div
              className="h-9 w-9 rounded-lg flex items-center justify-center text-white font-bold text-sm shrink-0"
              style={{ backgroundColor: brand.brand_color_hex }}
            >
              {(brand.header_text || 'M').slice(0, 1).toUpperCase()}
            </div>
          )}
          <span
            className="font-semibold tracking-tight text-sm sm:text-base truncate"
            style={{ color: brand.main_color_hex }}
          >
            {brand.header_text}
          </span>
        </Link>

        {!compact && (
          <nav className="flex items-center gap-1 sm:gap-1.5">
            {navItems.map(({ to, label, icon: Icon }) => {
              const active = location.pathname.startsWith(to);
              return (
                <Link
                  key={to}
                  to={to}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition ${
                    active
                      ? 'text-white shadow-sm'
                      : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
                  }`}
                  style={active ? { backgroundColor: brand.main_color_hex } : undefined}
                >
                  <Icon className="w-4 h-4" />
                  <span className="hidden sm:inline">{label}</span>
                </Link>
              );
            })}
          </nav>
        )}
      </div>
    </header>
  );
}
