import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'base' | 'tint' | 'highlight' | 'outline' | 'soft' | 'muted' | 'forest';
  padding?: 'none' | 'sm' | 'md' | 'lg' | 'xl';
  rounded?: 'sm' | 'md' | 'lg' | 'card' | 'cardSm' | 'pill' | 'frame';
  border?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  variant = 'base',
  padding = 'lg',
  rounded = 'card',
  border = true,
  className = '',
  ...rest
}) => {
  // Restrained radii per SRS §7.4 (no over-rounded cards)
  const roundedClasses = {
    sm: 'rounded-md',
    md: 'rounded-lg',
    lg: 'rounded-xl',
    card: 'rounded-xl',
    cardSm: 'rounded-lg',
    pill: 'rounded-full',
    frame: 'rounded-xl',
  };

  const paddingClasses = {
    none: 'p-0',
    sm: 'p-4',
    md: 'p-5 sm:p-6',
    lg: 'p-6 sm:p-7',
    xl: 'p-7 sm:p-9',
  };

  // Brand Palette
  const variantClasses = {
    base: 'bg-[#FFFFFF] text-[#172B4D]',
    tint: 'bg-[#F8FAFC] text-[#172B4D]',
    highlight: 'bg-[#EFF6FF] text-[#172B4D]',
    outline: 'bg-transparent text-[#172B4D]',
    // Backward compatibility mappings:
    soft: 'bg-[#F8FAFC] text-[#172B4D]',
    muted: 'bg-[#EFF6FF] text-[#172B4D]',
    forest: 'bg-[#102A43] text-white',
  };

  const borderClass = border ? 'border border-[#E2E8F0]' : '';

  return (
    <div
      className={`relative shadow-xs transition-shadow duration-150 ${roundedClasses[rounded]} ${paddingClasses[padding]} ${variantClasses[variant]} ${borderClass} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};

// Re-export image-first PropertyCard for design-system consumers
export { PropertyCard } from '../components/property/PropertyCard';
export type { PropertyCardProps } from '../components/property/PropertyCard';

