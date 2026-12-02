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

export const DEFAULT_COLOR_THEME: ColorThemeId = 'amber';

export const THEME_PRESETS: ThemePresetDefinition[] = [
  {
    id: 'amber',
    name: 'Classic Amber',
    description:
      'Signature obsidian charcoal workspace paired with warm amber-gold highlights.',
    recommended: true,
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
  {
    id: 'pointfex',
    name: 'Pointfex Midnight',
    description:
      'Deep midnight slate with luminous indigo and sky-blue highlights inspired by Pointfex.',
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
    id: 'emerald',
    name: 'Emerald Forest',
    description:
      'Fresh deep-slate workspace accented with crisp emerald and mint tones.',
    preview: {
      light: {
        canvas: '#F3F7F5',
        sidebar: '#0B1612',
        card: '#FFFFFF',
        border: '#D7E7DF',
        primary: '#065F46',
        accent: '#10B981',
      },
      dark: {
        canvas: '#070E0B',
        sidebar: '#09120F',
        card: '#0F1B16',
        border: '#1D332A',
        primary: '#10B981',
        accent: '#34D399',
      },
    },
  },
  {
    id: 'violet',
    name: 'Royal Violet',
    description:
      'Rich obsidian canvas paired with expressive electric violet and lavender accents.',
    preview: {
      light: {
        canvas: '#F6F4FB',
        sidebar: '#141024',
        card: '#FFFFFF',
        border: '#E4DDF5',
        primary: '#6D28D9',
        accent: '#8B5CF6',
      },
      dark: {
        canvas: '#0B0914',
        sidebar: '#0E0B1A',
        card: '#151224',
        border: '#2B2347',
        primary: '#8B5CF6',
        accent: '#A78BFA',
      },
    },
  },
  {
    id: 'ocean',
    name: 'Cyan Ocean',
    description:
      'Clean oceanic neutrals paired with vivid cyan and teal accents for clear focus.',
    preview: {
      light: {
        canvas: '#F2F8FA',
        sidebar: '#081820',
        card: '#FFFFFF',
        border: '#D5E7EE',
        primary: '#0E7490',
        accent: '#06B6D4',
      },
      dark: {
        canvas: '#060F14',
        sidebar: '#081319',
        card: '#0D1B22',
        border: '#1A3440',
        primary: '#06B6D4',
        accent: '#22D3EE',
      },
    },
  },
  {
    id: 'crimson',
    name: 'Crimson Ruby',
    description:
      'Bold charcoal workspace accented with high-contrast ruby and rose highlights.',
    preview: {
      light: {
        canvas: '#FAF4F5',
        sidebar: '#171014',
        card: '#FFFFFF',
        border: '#EEDCE0',
        primary: '#BE123C',
        accent: '#F43F5E',
      },
      dark: {
        canvas: '#10090C',
        sidebar: '#140B0F',
        card: '#1C1116',
        border: '#38202B',
        primary: '#F43F5E',
        accent: '#FB7185',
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
];

export function isValidColorTheme(value: unknown): value is ColorThemeId {
  return (
    value === 'amber' ||
    value === 'pointfex' ||
    value === 'neutral' ||
    value === 'emerald' ||
    value === 'violet' ||
    value === 'ocean' ||
    value === 'crimson'
  );
}
