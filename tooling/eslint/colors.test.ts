import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import { colorLiterals } from './colors.js';

const eslint = new ESLint({
  cwd: new URL('../..', import.meta.url).pathname,
  overrideConfigFile: true,
  overrideConfig: [
    {
      files: ['**/*.{ts,tsx}'],
      languageOptions: {
        parser: tseslint.parser,
        parserOptions: { ecmaFeatures: { jsx: true } },
      },
    },
    ...colorLiterals,
  ],
});

async function lint(filePath: string, source: string) {
  const [result] = await eslint.lintText(source, { filePath });
  return result!.messages.map((m) => m.ruleId);
}

const FEATURE = 'apps/web/src/features/floorplan/probe.tsx';

describe('colour literals', () => {
  it.each([
    "const c = '#fff';",
    "const c = '#2563eb';",
    "const c = '#2563EB80';",
    "const c = 'rgba(37, 99, 235, 0.35)';",
    "const c = 'hsl(220 80% 50%)';",
    'const c = `rgba(${r}, 0, 0, 1)`;',
    'const c = 0x2563eb;',
    'const e = <Circle fill="#ffffff" />;',
    "const cls = 'rounded text-[#ff0000] p-2';",
    'const e = <div className="bg-[#0a0a0a80]" />;',
    'const cls = `border-[#abc] ${extra}`;',
  ])('forbids in features: %s', async (source) => {
    expect(await lint(FEATURE, source)).toEqual(['no-restricted-syntax']);
  });

  it.each([
    "const c = 'shadow-[0_-4px_12px_rgb(0_0_0/0.08)]';",
    "const id = '#main';",
    "const cls = 'text-destructive w-[#]';",
    'const n = 0xff;',
    'const e = <Circle fill={c.selection.stroke} />;',
  ])('allows in features: %s', async (source) => {
    expect(await lint(FEATURE, source)).toEqual([]);
  });

  it('allows colours in the token module and in tests', async () => {
    const source = "const c = '#2563eb';";
    expect(await lint('apps/web/src/ui/theme/tokens.ts', source)).toEqual([]);
    expect(await lint('apps/web/src/features/floorplan/probe.test.ts', source)).toEqual([]);
  });
});
