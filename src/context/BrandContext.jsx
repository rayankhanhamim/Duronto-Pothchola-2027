import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { normalizeHex } from '../lib/timeUtils';

const DEFAULT_BRAND = {
  header_text: 'Duronto Pothchola 2027',
  logo_url: '',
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
    document.title = `${brand.header_text} — Timing & Certificates`;
  }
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
      .select('header_text, logo_url, main_color_hex, brand_color_hex')
      .eq('id', 1)
      .maybeSingle();

    if (!error && data) {
      const next = {
        header_text: data.header_text || DEFAULT_BRAND.header_text,
        logo_url: data.logo_url || '',
        main_color_hex: normalizeHex(data.main_color_hex, DEFAULT_BRAND.main_color_hex),
        brand_color_hex: normalizeHex(data.brand_color_hex, DEFAULT_BRAND.brand_color_hex),
      };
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
            const next = {
              header_text: payload.new.header_text || DEFAULT_BRAND.header_text,
              logo_url: payload.new.logo_url || '',
              main_color_hex: normalizeHex(
                payload.new.main_color_hex,
                DEFAULT_BRAND.main_color_hex
              ),
              brand_color_hex: normalizeHex(
                payload.new.brand_color_hex,
                DEFAULT_BRAND.brand_color_hex
              ),
            };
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
