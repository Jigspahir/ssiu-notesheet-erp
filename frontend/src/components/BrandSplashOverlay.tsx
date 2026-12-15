import { useEffect, useState } from 'react';
import { useTenant } from '../context/TenantContext';
import { TenantLogo } from './TenantLogo';

const FADE_OUT_DELAY_MS = 620;
const UNMOUNT_DELAY_MS = 840;
const HARD_FALLBACK_TIMEOUT_MS = 1280;

export function BrandSplashOverlay() {
  const { tenant, isMasterAdminHost } = useTenant();
  const [fadingOut, setFadingOut] = useState(false);
  const [mounted, setMounted] = useState(true);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      const reducedTimer = window.setTimeout(() => {
        setMounted(false);
      }, 120);
      return () => window.clearTimeout(reducedTimer);
    }

    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, FADE_OUT_DELAY_MS);

    const unmountTimer = window.setTimeout(() => {
      setMounted(false);
    }, UNMOUNT_DELAY_MS);

    const hardFallbackTimer = window.setTimeout(() => {
      setFadingOut(true);
      setMounted(false);
    }, HARD_FALLBACK_TIMEOUT_MS);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(unmountTimer);
      window.clearTimeout(hardFallbackTimer);
    };
  }, []);

  if (!mounted) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className={`brand-splash-overlay fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-50/95 backdrop-blur-xs transition-opacity duration-200 ease-out print:hidden ${
        fadingOut ? 'pointer-events-none opacity-0' : 'pointer-events-none opacity-100'
      }`}
    >
      <div className="flex flex-col items-center gap-3 px-4 text-center">
        <div className="brand-splash-logo relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-sm">
          <TenantLogo
            tenant={tenant}
            variant={isMasterAdminHost ? 'wide' : 'square'}
            className={
              isMasterAdminHost
                ? 'h-16 w-44 object-contain sm:h-20 sm:w-52'
                : 'h-20 w-20 object-contain sm:h-24 sm:w-24'
            }
          />
          <span
            aria-hidden="true"
            className="brand-splash-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/80 to-transparent"
          />
        </div>
        <p className="brand-splash-text text-[11px] font-semibold tracking-[0.18em] text-slate-500 uppercase">
          {isMasterAdminHost ? 'Master SaaS Platform' : 'University ERP Portal'}
        </p>
      </div>
    </div>
  );
}
