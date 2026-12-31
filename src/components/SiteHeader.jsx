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
    <header className="sticky top-0 z-30 bg-white border-b border-rule">
      {/* Hairline multi-color editorial poster stripe */}
      <div className="poster-stripe" aria-hidden="true" />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-3 min-w-0 group">
          {brand.logo_url ? (
            <img
              src={brand.logo_url}
              alt={brand.header_text}
              className="h-9 w-9 object-contain bg-paper border border-rule shrink-0"
            />
          ) : (
            <div
              className="h-9 w-9 flex items-center justify-center text-white font-display font-bold text-sm tracking-tight shrink-0"
              style={{ backgroundColor: brand.main_color_hex }}
            >
              {(brand.header_text || 'D').slice(0, 1).toUpperCase()}
            </div>
          )}

          <div className="min-w-0 flex flex-col">
            <span
              className="font-display font-bold tracking-tight text-sm sm:text-base leading-tight truncate"
              style={{ color: brand.main_color_hex }}
            >
              {brand.header_text}
            </span>
            <span className="font-bangla text-[11px] text-muted leading-tight hidden sm:block truncate">
              দুরন্ত পথচলা ২০২৭ · Official Race Program
            </span>
          </div>
        </Link>

        {!compact && (
          <nav className="flex items-center gap-0 border border-rule divide-x divide-rule bg-white">
            {navItems.map(({ to, label, icon: Icon }) => {
              const active = location.pathname.startsWith(to);
              return (
                <Link
                  key={to}
                  to={to}
                  className={`inline-flex items-center gap-1.5 px-3 sm:px-4 h-9 text-xs font-medium transition ${
                    active
                      ? 'text-white'
                      : 'text-muted hover:bg-paper hover:text-ink'
                  }`}
                  style={active ? { backgroundColor: brand.main_color_hex } : undefined}
                >
                  <Icon className="w-3.5 h-3.5" />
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
