/**
 * AV Hostel Design System Tokens
 * Aligned with UI/UX, Brand & Responsive Requirements (§7.1, §7.2, §7.3)
 */

export const THEME_COLORS = {
  // Primary SaaS Design Tokens
  primaryNavy: '#102A43',
  primaryBlue: '#2563EB',
  secondaryBlue: '#3B82F6',
  lightBlue: '#EFF6FF',
  mainBg: '#F8FAFC',
  cardBg: '#FFFFFF',
  primaryText: '#172B4D',
  secondaryText: '#64748B',
  mutedText: '#94A3B8',
  border: '#E2E8F0',

  // Status Colors
  success: '#16A34A',
  warning: '#D97706',
  danger: '#DC2626',
  info: '#0284C7',

  // Semantic mappings
  canvas: '#FFFFFF',
  navy: '#102A43',
  brandBlue: '#2563EB',
  blueTint: '#F8FAFC',
  bodyText: '#172B4D',

  // Surface aliases for backward compatibility
  surfaceBase: '#FFFFFF',
  surfaceSoft: '#F8FAFC',
  surfaceMuted: '#EFF6FF',
  surfaceBorder: '#E2E8F0',
  surfaceBorderSubtle: 'rgba(226, 232, 240, 0.8)',

  // Legacy aliases mapped cleanly to new palette
  forest: '#102A43',
  forestDark: '#102A43',
  forestLight: '#2563EB',
  forestSurface: '#EFF6FF',
  lime: '#2563EB',
  limeHover: '#1D4ED8',
  limeMuted: '#EFF6FF',
  limeDark: '#102A43',

  // Text aliases
  textMain: '#102A43',
  textMuted: '#172B4D',
  textSubtle: '#64748B',
  textInverse: '#FFFFFF',
} as const;

export const THEME_RADII = {
  sm: 'rounded-md',
  md: 'rounded-lg',
  lg: 'rounded-xl',
  card: 'rounded-xl',
  cardSm: 'rounded-lg',
  frame: 'rounded-xl',
  pill: 'rounded-full',
} as const;

export const TYPOGRAPHY = {
  heading: 'clamp(1.875rem, 3.5vw + 1rem, 3.5rem)',     // 30px - 56px
  subheading: 'clamp(1rem, 1.25vw + 0.75rem, 1.5rem)',  // 16px - 24px
  description: 'clamp(0.875rem, 0.4vw + 0.75rem, 1rem)',// 14px - 16px
} as const;
