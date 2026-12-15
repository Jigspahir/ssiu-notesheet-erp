import { Building2, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import swarrnimLogo from '../assets/swarrnim-logo.png';
import swarrnimSquareLogo from '../assets/swarrnim-square-logo.png';
import type { TenantBranding } from '../types/notesheet.types';

interface TenantLogoProps {
  tenant?: Pick<TenantBranding, 'slug' | 'code' | 'name' | 'logoUrl'> | null;
  variant?: 'square' | 'wide';
  className?: string;
}

export function TenantLogo({
  tenant,
  variant = 'square',
  className = '',
}: TenantLogoProps) {
  const [imgError, setImgError] = useState(false);

  const slug = tenant?.slug?.toLowerCase() ?? 'ssiu';
  const name = tenant?.name ?? 'University ERP';
  const code = tenant?.code ?? 'ERP';
  const customUrl = !imgError ? tenant?.logoUrl?.trim() : null;

  if (customUrl) {
    return (
      <img
        src={customUrl}
        alt={name}
        onError={() => setImgError(true)}
        className={className}
      />
    );
  }

  if (slug === 'jmg-platform') {
    const shapeClass = className.includes('rounded-full') ? '' : 'rounded-lg';
    return (
      <div
        title={name}
        className={`inline-flex items-center justify-center gap-1.5 border border-indigo-200 bg-gradient-to-br from-slate-800 via-slate-900 to-indigo-900 px-2 py-1 font-extrabold tracking-wide text-white shadow-2xs ${shapeClass} ${className}`}
      >
        <ShieldCheck className="h-5 w-5 shrink-0 text-indigo-300" />
        {variant === 'wide' && (
          <span className="truncate text-xs">JMG SaaS</span>
        )}
      </div>
    );
  }

  if (slug === 'ssiu') {
    return (
      <img
        src={variant === 'wide' ? swarrnimLogo : swarrnimSquareLogo}
        alt={name}
        className={className}
      />
    );
  }

  // Crisp neutral monogram crest for newly onboarded universities without a custom logoUrl
  return (
    <div
      title={name}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-gradient-to-br from-blue-600 to-indigo-700 px-2 py-1 font-extrabold tracking-wide text-white shadow-2xs ${className}`}
    >
      <Building2 className="h-4 w-4 shrink-0" />
      {variant === 'wide' ? (
        <span className="truncate text-xs">{code} ERP</span>
      ) : (
        <span className="text-[10px]">{code.slice(0, 4)}</span>
      )}
    </div>
  );
}
