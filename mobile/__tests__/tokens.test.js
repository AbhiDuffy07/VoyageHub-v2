/**
 * @jest-environment node
 */
// Node environment: the generator is a Node script, and the RN environment would resolve yaml's browser ESM build.
const fs = require('fs');
const path = require('path');
const {
  toTokens,
  buildOutputs,
  readDesignMd,
  OUTPUT_FILES,
  FONT_DIR,
} = require('../scripts/generate-tokens');

const minimal = overrides => ({
  colors: { surface: '#F3F3EF', 'surface-dark': '#0E1120' },
  typography: {},
  rounded: {},
  spacing: {},
  ...overrides,
});

describe('generate-tokens', () => {
  test('generated files match the current docs/DESIGN.md (run `npm run tokens` if this fails)', () => {
    const outputs = buildOutputs(readDesignMd());

    for (const [key, file] of Object.entries(OUTPUT_FILES)) {
      expect(fs.readFileSync(file, 'utf8')).toBe(outputs[key]);
    }
  });

  test('splits colours into light and dark with camelCase keys', () => {
    const tokens = toTokens(
      minimal({
        colors: {
          'on-primary': '#FFFFFF',
          'on-primary-dark': '#23137A',
          scrim: 'rgba(10,12,24,0.58)',
          'scrim-dark': 'rgba(6,8,16,0.62)',
        },
      }),
    );

    expect(tokens.colors.light).toEqual({ onPrimary: '#FFFFFF', scrim: 'rgba(10,12,24,0.58)' });
    expect(tokens.colors.dark).toEqual({ onPrimary: '#23137A', scrim: 'rgba(6,8,16,0.62)' });
  });

  test('throws when a colour has no dark twin, or a dark colour has no light one', () => {
    expect(() => toTokens(minimal({ colors: { primary: '#4B33C7' } }))).toThrow(/primary/);
    expect(() => toTokens(minimal({ colors: { 'primary-dark': '#B9ACFF' } }))).toThrow(/primary/);
  });

  test('throws on a colour value that is not hex or rgba', () => {
    expect(() =>
      toTokens(minimal({ colors: { primary: 'violet', 'primary-dark': '#B9ACFF' } })),
    ).toThrow(/primary/);
  });

  test('maps typography: sp to numbers, em to dp, weight/width to variation axes, tnum to tabular-nums', () => {
    const tokens = toTokens(
      minimal({
        typography: {
          'display-medium': {
            fontFamily: 'Archivo, Roboto, sans-serif',
            fontSize: '44sp',
            fontWeight: 750,
            lineHeight: '48sp',
            letterSpacing: '-0.02em',
            fontFeature: "'tnum'",
          },
          'label-small-caps': {
            fontFamily: 'Archivo, Roboto, sans-serif',
            fontSize: '12sp',
            fontWeight: 650,
            lineHeight: '16sp',
            letterSpacing: '0.07em',
            fontVariation: "'wdth' 90",
          },
          'story-heading': {
            fontFamily: 'Source Serif 4, Noto Serif, serif',
            fontSize: '22sp',
            fontWeight: 600,
            lineHeight: '28sp',
            letterSpacing: '0em',
          },
        },
      }),
    );

    expect(tokens.typography.displayMedium).toEqual({
      fontFamily: 'Archivo',
      fontSize: 44,
      lineHeight: 48,
      letterSpacing: -0.88,
      fontVariationSettings: { wght: 750 },
      fontVariant: ['tabular-nums'],
    });
    expect(tokens.typography.labelSmallCaps).toEqual({
      fontFamily: 'Archivo',
      fontSize: 12,
      lineHeight: 16,
      letterSpacing: 0.84,
      fontVariationSettings: { wght: 650, wdth: 90 },
    });
    expect(tokens.typography.storyHeading.fontFamily).toBe('SourceSerif4');
  });

  test('maps rounded and spacing to dp numbers with camelCase keys', () => {
    const tokens = toTokens(
      minimal({
        rounded: { card: '20dp', pill: '999dp' },
        spacing: { 4: '16dp', 'card-padding': '16dp' },
      }),
    );

    expect(tokens.rounded).toEqual({ card: 20, pill: 999 });
    expect(tokens.spacing).toEqual({ 4: 16, cardPadding: 16 });
  });

  test('throws when DESIGN.md has no front matter', () => {
    const file = path.join(require('os').tmpdir(), `design-no-front-matter-${process.pid}.md`);
    fs.writeFileSync(file, '# Design System\n\nNo tokens here.\n');
    try {
      expect(() => readDesignMd(file)).toThrow(/no YAML front matter/);
    } finally {
      fs.unlinkSync(file);
    }
  });

  test('throws on an unknown unit', () => {
    expect(() => toTokens(minimal({ spacing: { 4: '16px' } }))).toThrow(/16px/);
  });

  test('every font family used by the tokens has a bundled font file', () => {
    const { typography } = toTokens(readDesignMd());
    const families = new Set(Object.values(typography).map(t => t.fontFamily));

    for (const family of families) {
      expect(fs.existsSync(path.join(FONT_DIR, `${family}.ttf`))).toBe(true);
    }
  });
});
