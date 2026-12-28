import { useState } from 'react';
import { sanitizeImageUrl } from '../lib/catalog';

interface ProductVisualProps {
  imageUrl: string;
  alt: string;
  sku?: string;
  className?: string;
  imgClassName?: string;
}

export function ProductVisual({
  imageUrl,
  alt,
  sku,
  className = '',
  imgClassName = '',
}: ProductVisualProps) {
  const [failed, setFailed] = useState(false);
  const safeUrl = sanitizeImageUrl(imageUrl);

  if (safeUrl === 'preset:tie') {
    return (
      <div
        className={`relative w-full h-full bg-[#EAECEF] flex flex-col items-center justify-center p-6 overflow-hidden select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <svg viewBox="0 0 240 200" className="w-3/4 max-w-[200px]" fill="none">
          {/* Silk Pocket Square */}
          <rect
            x="136"
            y="64"
            width="58"
            height="58"
            rx="3"
            transform="rotate(8 136 64)"
            fill="#FFFFFF"
            stroke="#CBD5E1"
            strokeWidth="2"
          />
          <path d="M142 74 L184 80 L178 122" stroke="#1E3A5F" strokeWidth="1.5" strokeDasharray="3 3" />
          {/* Silk Necktie */}
          <path d="M84 36 L114 36 L108 62 L90 62 Z" fill="#1E3A5F" />
          <path d="M90 62 L108 62 L118 148 L99 172 L80 148 Z" fill="#1E3A5F" />
          <path d="M99 64 L99 164" stroke="#334E73" strokeWidth="1.5" strokeOpacity="0.6" />
          <path d="M85 110 L113 96" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.28" />
          <path d="M83 128 L115 114" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.28" />
        </svg>
        <span className="mt-1 font-mono text-[11px] text-zinc-500 tracking-wide">
          PURE SILK SET{sku ? ` · ${sku}` : ''}
        </span>
      </div>
    );
  }

  if (safeUrl === 'preset:belt') {
    return (
      <div
        className={`relative w-full h-full bg-[#E8E8EA] flex flex-col items-center justify-center p-6 overflow-hidden select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <svg viewBox="0 0 240 200" className="w-3/4 max-w-[210px]" fill="none">
          <rect x="28" y="88" width="150" height="24" rx="4" fill="#27272A" />
          <rect x="170" y="82" width="38" height="36" rx="5" stroke="#52525B" strokeWidth="4" fill="#F4F4F5" />
          <line x1="172" y1="100" x2="196" y2="100" stroke="#52525B" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="140" cy="100" r="2.5" fill="#71717A" />
          <circle cx="122" cy="100" r="2.5" fill="#71717A" />
          <circle cx="104" cy="100" r="2.5" fill="#71717A" />
          <circle cx="86" cy="100" r="2.5" fill="#71717A" />
          <rect x="150" y="85" width="9" height="30" rx="2" fill="#18181B" />
        </svg>
        <span className="mt-1 font-mono text-[11px] text-zinc-500 tracking-wide">
          FULL-GRAIN LEATHER{sku ? ` · ${sku}` : ''}
        </span>
      </div>
    );
  }

  if (!safeUrl || failed) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-zinc-100 to-zinc-200 flex flex-col items-center justify-center p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <span className="font-display text-lg text-zinc-500 tracking-wide mb-1">SAMA</span>
        <span className="text-xs text-zinc-500 line-clamp-2 max-w-[180px]">{alt}</span>
      </div>
    );
  }

  return (
    <div className={`w-full h-full bg-[#F4F4F5] overflow-hidden ${className}`}>
      <img
        src={safeUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover object-center ${imgClassName}`}
      />
    </div>
  );
}
