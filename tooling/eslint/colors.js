// No colour literals in the web app's features: canvas and 3D colours come from
// `apps/web/src/ui/theme/tokens.ts`, DOM colours from the CSS theme (ADR 0012).
const message =
  'No colour literals in features/: use useCanvasColors() from @/ui/theme/tokens (canvas, 3D) or a theme class (DOM).';

const HEX = String.raw`#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})`;
const FUNCTION = String.raw`(rgb|hsl)a?\(`;

/** @type {import('eslint').Linter.Config[]} */
export const colorLiterals = [
  {
    files: ['apps/web/src/features/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: `Literal[value=/^\\s*(${HEX}|${FUNCTION}.*\\))\\s*$/i]`, message },
        { selector: `TemplateElement[value.raw=/^\\s*(${HEX}|${FUNCTION})/i]`, message },
        { selector: 'Literal[raw=/^0x[0-9a-f]{6}$/i]', message },
        // Tailwind arbitrary values such as `text-[#ff0000]` in class strings.
        { selector: `Literal[value=/\\[${HEX}\\]/i]`, message },
        { selector: `TemplateElement[value.raw=/\\[${HEX}\\]/i]`, message },
      ],
    },
  },
];
