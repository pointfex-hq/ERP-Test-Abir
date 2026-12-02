import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showGlow?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-9 w-9 rounded-xl',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-11 w-11 rounded-2xl',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showGlow = false,
  className = '',
}) => {
  return (
    <img
      src="/pointfex-logo.png"
      alt="Pointfex"
      className={`${SIZE_CLASSES[size]} shrink-0 object-contain ring-1 ring-white/15 ${
        showGlow ? 'shadow-[0_0_20px_rgba(56,189,248,0.28)]' : 'shadow-sm'
      } ${className}`}
    />
  );
};
