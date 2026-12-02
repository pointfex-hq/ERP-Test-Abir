import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'mark' | 'badge';
  showGlow?: boolean;
  className?: string;
}

const MARK_SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-7 w-7',
  md: 'h-8 w-8',
  lg: 'h-10 w-10',
};

const BADGE_SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-11 w-11 rounded-xl',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  variant = 'mark',
  showGlow = false,
  className = '',
}) => {
  if (variant === 'badge') {
    return (
      <img
        src="/pointfex-logo.png"
        alt="Pointfex"
        className={`${BADGE_SIZE_CLASSES[size]} shrink-0 object-contain ${
          showGlow ? 'shadow-[0_0_18px_var(--brand-glow)]' : 'shadow-xs'
        } ${className}`}
      />
    );
  }

  return (
    <img
      src="/pointfex-mark.png"
      alt="Pointfex"
      className={`${MARK_SIZE_CLASSES[size]} shrink-0 object-contain ${
        showGlow ? 'drop-shadow-[0_0_10px_var(--brand-glow)]' : ''
      } ${className}`}
    />
  );
};
