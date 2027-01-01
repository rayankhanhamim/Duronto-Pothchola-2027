import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { normalizeHex } from '../lib/timeUtils';

const DEFAULT_BRAND = {
  header_text: 'Duronto Pothchola 2027',
  logo_url: '',
  logo_height_px: 52,
  poster_url: '',
  about_text: '',
  main_color_hex: '#0E473A',
  brand_color_hex: '#0E473A',
};

const BrandContext = createContext({
  brand: DEFAULT_BRAND,
  refreshBrand: async () => {},
});

function applyBrandCssVars(brand) {
  const main = normalizeHex(brand?.main_color_hex, DEFAULT_BRAND.main_color_hex);
  const accent = normalizeHex(brand?.brand_color_hex, DEFAULT_BRAND.brand_color_hex);
  document.documentElement.style.setProperty('--color-main', main);
  document.documentElement.style.setProperty('--color-brand', accent);
  if (brand?.header_text) {
    document.title = brand.header_text;
  }
}

function clampLogoHeight(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return DEFAULT_BRAND.logo_height_px;
  return Math.min(160, Math.max(28, Math.round(n)));
}

function mapRow(row) {
  return {
    header_text: row?.header_text || DEFAULT_BRAND.header_text,
    logo_url: row?.logo_url || '',
    logo_height_px: clampLogoHeight(row?.logo_height_px),
    poster_url: row?.poster_url || '',
    about_text: row?.about_text || '',
    main_color_hex: normalizeHex(row?.main_color_hex, DEFAULT_BRAND.main_color_hex),
    brand_color_hex: normalizeHex(row?.brand_color_hex, DEFAULT_BRAND.brand_color_hex),
  };
}

export function BrandProvider({ children }) {
  const [brand, setBrand] = useState(DEFAULT_BRAND);

  const refreshBrand = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      applyBrandCssVars(DEFAULT_BRAND);
      return;
    }
    const { data, error } = await supabase
      .from('site_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (!error && data) {
      const next = mapRow(data);
      setBrand(next);
      applyBrandCssVars(next);
    } else {
      applyBrandCssVars(DEFAULT_BRAND);
    }
  }, []);

  useEffect(() => {
    refreshBrand();

    if (!isSupabaseConfigured || !supabase) return undefined;

    const channel = supabase
      .channel('site_settings_live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'site_settings' },
        (payload) => {
          if (payload.new) {
            const next = mapRow(payload.new);
            setBrand(next);
            applyBrandCssVars(next);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [refreshBrand]);

  return (
    <BrandContext.Provider value={{ brand, refreshBrand }}>
      {children}
    </BrandContext.Provider>
  );
}

export function useBrand() {
  return useContext(BrandContext);
}
