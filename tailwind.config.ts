import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './src/**/*.{ts,tsx}',
    './hooks/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}'
  ],
  theme: {
    container: {
      center: true,
      padding: { DEFAULT: '1rem', sm: '1.5rem', lg: '2rem' },
      screens: { '2xl': '1200px' }
    },
    extend: {
      colors: {
        navy: {
          DEFAULT: '#14264A',
          50: '#F4F6FA',
          100: '#E6EAF3',
          200: '#C7D0E3',
          300: '#9FADCA',
          400: '#52688F',
          500: '#3F5686',
          600: '#263C68',
          700: '#1B3057',
          800: '#14264A',
          900: '#0E1B37'
        },
        emergency: {
          DEFAULT: '#D7263D',
          50: '#FEF2F4',
          100: '#FDE4E8',
          200: '#FBC9D1',
          300: '#F79DA9',
          400: '#F16A7C',
          500: '#E83E56',
          600: '#D7263D',
          700: '#B31E32',
          800: '#93182A',
          900: '#781727'
        },
        surface: '#F4F6FA',
        border: 'hsl(214 32% 91%)',
        input: 'hsl(214 32% 91%)',
        ring: '#14264A',
        background: '#FFFFFF',
        foreground: '#14264A',
        muted: {
          DEFAULT: '#F4F6FA',
          foreground: '#52688F'
        },
        primary: {
          DEFAULT: '#14264A',
          foreground: '#FFFFFF'
        },
        secondary: {
          DEFAULT: '#F4F6FA',
          foreground: '#14264A'
        },
        destructive: {
          DEFAULT: '#D7263D',
          foreground: '#FFFFFF'
        },
        accent: {
          DEFAULT: '#D7263D',
          foreground: '#FFFFFF'
        },
        card: {
          DEFAULT: '#FFFFFF',
          foreground: '#14264A'
        },
        popover: {
          DEFAULT: '#FFFFFF',
          foreground: '#14264A'
        }
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        heading: ['Poppins', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif']
      },
      borderRadius: {
        lg: '0.9rem',
        md: '0.65rem',
        sm: '0.4rem'
      },
      boxShadow: {
        card: '0 8px 30px rgba(20, 38, 74, 0.07)',
        cta: '0 12px 28px rgba(215, 38, 61, 0.28)'
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' }
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' }
        },
        pulseRing: {
          '0%': { transform: 'scale(0.8)', opacity: '0.7' },
          '100%': { transform: 'scale(2)', opacity: '0' }
        }
      },
      animation: {
        'pulse-ring': 'pulseRing 1.8s ease-out infinite'
      }
    }
  },
  plugins: []
};

export default config;
