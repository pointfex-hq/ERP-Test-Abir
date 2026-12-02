import { ColorThemeId } from '../types';

export interface ThemePresetDefinition {
  id: ColorThemeId;
  name: string;
  description: string;
  recommended?: boolean;
  preview: {
    light: {
      canvas: string;
      sidebar: string;
      card: string;
      border: string;
      primary: string;
      accent: string;
    };
    dark: {
      canvas: string;
      sidebar: string;
      card: string;
      border: string;
      primary: string;
      accent: string;
    };
  };
}

export const DEFAULT_COLOR_THEME: ColorThemeId = 'pointfex';

export const THEME_PRESETS: ThemePresetDefinition[] = [
  {
    id: 'pointfex',
    name: 'Pointfex Official',
    description:
      'Signature deep midnight slate with luminous indigo and sky-blue highlights matching Pointfex.',
    recommended: true,
    preview: {
      light: {
        canvas: '#F3F6FC',
        sidebar: '#090E1A',
        card: '#FFFFFF',
        border: '#DCE5F2',
        primary: '#2563EB',
        accent: '#0EA5E9',
      },
      dark: {
        canvas: '#050814',
        sidebar: '#080D1B',
        card: '#0D1426',
        border: '#1D2B48',
        primary: '#6366F1',
        accent: '#38BDF8',
      },
    },
  },
  {
    id: 'modern',
    name: 'Modern Professional',
    description:
      'Balanced enterprise slate and sapphire palette with crisp contrast for daily operations.',
    preview: {
      light: {
        canvas: '#F8FAFC',
        sidebar: '#0F172A',
        card: '#FFFFFF',
        border: '#E2E8F0',
        primary: '#0F172A',
        accent: '#2563EB',
      },
      dark: {
        canvas: '#0B1120',
        sidebar: '#090E1A',
        card: '#111827',
        border: '#1F2937',
        primary: '#3B82F6',
        accent: '#60A5FA',
      },
    },
  },
  {
    id: 'neutral',
    name: 'Minimal Neutral',
    description:
      'Restrained monochrome editorial workspace with subtle graphite and zinc accents.',
    preview: {
      light: {
        canvas: '#FAFAFA',
        sidebar: '#18181B',
        card: '#FFFFFF',
        border: '#E4E4E7',
        primary: '#18181B',
        accent: '#52525B',
      },
      dark: {
        canvas: '#09090B',
        sidebar: '#0C0C0F',
        card: '#141417',
        border: '#27272A',
        primary: '#F4F4F5',
        accent: '#A1A1AA',
      },
    },
  },
  {
    id: 'amber',
    name: 'Classic Amber',
    description:
      'Original obsidian charcoal workspace paired with warm amber-gold highlights.',
    preview: {
      light: {
        canvas: '#F4F5F7',
        sidebar: '#111317',
        card: '#FFFFFF',
        border: '#E5E7EB',
        primary: '#111317',
        accent: '#F59E0B',
      },
      dark: {
        canvas: '#0B0D11',
        sidebar: '#0D0F14',
        card: '#13161C',
        border: '#242934',
        primary: '#F59E0B',
        accent: '#FBBF24',
      },
    },
  },
];

export function isValidColorTheme(value: unknown): value is ColorThemeId {
  return (
    value === 'pointfex' ||
    value === 'modern' ||
    value === 'neutral' ||
    value === 'amber'
  );
}
