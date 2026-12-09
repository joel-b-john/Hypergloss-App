export const colors = {
  // Core dark obsidian surfaces inspired by CarClean dashboard
  background: '#0B111E',
  surface: '#131B2E',
  surfaceElevated: '#1A243B',
  surfaceMuted: '#0F1626',
  border: '#24314D',
  borderSubtle: 'rgba(148, 163, 184, 0.14)',

  // Hero & primary royal blue gradients
  heroGradient: ['#1655F5', '#0B33A6', '#071B54'] as const,
  ctaGradient: ['#1A64FF', '#0D43C7'] as const,
  primary: '#2563EB',
  primaryBright: '#3B82F6',
  primarySoft: 'rgba(37, 99, 235, 0.18)',

  // Typography
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  textOnHero: '#FFFFFF',
  textOnHeroMuted: 'rgba(226, 232, 240, 0.82)',

  // Semantic accents
  success: '#10B981',
  successSoft: 'rgba(16, 185, 129, 0.16)',
  info: '#0EA5E9',
  infoSoft: 'rgba(14, 165, 233, 0.16)',
  warning: '#F59E0B',
  warningSoft: 'rgba(245, 158, 11, 0.16)',
  purple: '#8B5CF6',
  purpleSoft: 'rgba(139, 92, 246, 0.16)',
  danger: '#EF4444',
  dangerSoft: 'rgba(239, 68, 68, 0.16)',
  pink: '#EC4899',
  pinkSoft: 'rgba(236, 72, 153, 0.16)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const typography = {
  heroAmount: { fontSize: 34, fontWeight: '800' as const, letterSpacing: -0.6 },
  h1: { fontSize: 26, fontWeight: '700' as const, letterSpacing: -0.4 },
  h2: { fontSize: 20, fontWeight: '700' as const, letterSpacing: -0.2 },
  h3: { fontSize: 16, fontWeight: '600' as const },
  body: { fontSize: 15, fontWeight: '400' as const },
  bodyMedium: { fontSize: 15, fontWeight: '500' as const },
  caption: { fontSize: 13, fontWeight: '400' as const },
  label: { fontSize: 12, fontWeight: '600' as const },
} as const;
