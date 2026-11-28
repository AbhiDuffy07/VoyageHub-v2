/**
 * @jest-environment node
 */
// Node environment: the generator is a Node script, and the RN environment would resolve yaml's browser ESM build.
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  toTokens,
  buildOutputs,
  readDesignMd,
  main,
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
    const file = path.join(os.tmpdir(), `design-no-front-matter-${process.pid}.md`);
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

  test('DESIGN.md v2 uses one font family, Manrope, and no serif or caps style is left', () => {
    const { typography } = toTokens(readDesignMd());

    expect(new Set(Object.values(typography).map(t => t.fontFamily))).toEqual(new Set(['Manrope']));
    expect(typography).not.toHaveProperty('storyHeading');
    expect(typography).not.toHaveProperty('labelSmallCaps');
  });

  test('DESIGN.md v2 has the roles the floating nav, glass and photo cards need, in light and dark', () => {
    const { colors, rounded, spacing } = toTokens(readDesignMd());

    for (const role of ['accent', 'navBar', 'navActive', 'onNavActive', 'aiFab', 'onAiFab', 'glass', 'onGlass', 'glassInk', 'onGlassInk']) {
      expect(colors.light).toHaveProperty(role);
      expect(colors.dark).toHaveProperty(role);
    }
    expect(rounded).toMatchObject({ card: 24, photo: 28, sheet: 32 });
    expect(spacing).toMatchObject({ gutter: 20, navClearance: 112 });
  });
});

describe('generate-tokens command line', () => {
  let dir;
  let files;
  let log;
  let error;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tokens-'));
    // Nested folders that don't exist yet, like values-night/ on a fresh checkout.
    files = {
      ts: path.join(dir, 'theme', 'tokens.generated.ts'),
      colorsXmlLight: path.join(dir, 'values', 'colors.xml'),
      colorsXmlDark: path.join(dir, 'values-night', 'colors.xml'),
    };
    log = jest.spyOn(console, 'log').mockImplementation(() => {});
    error = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('writes every missing file, creating folders, and exits 0', () => {
    expect(main(false, files)).toBe(0);

    const outputs = buildOutputs(readDesignMd());
    for (const [key, file] of Object.entries(files)) {
      expect(fs.readFileSync(file, 'utf8')).toBe(outputs[key]);
    }
    expect(log).toHaveBeenCalledTimes(3);
  });

  test('writes nothing and stays quiet when files are already up to date', () => {
    main(false, files);
    log.mockClear();

    expect(main(false, files)).toBe(0);
    expect(log).not.toHaveBeenCalled();
  });

  test('--check exits 0 when up to date', () => {
    main(false, files);

    expect(main(true, files)).toBe(0);
    expect(error).not.toHaveBeenCalled();
  });

  test('--check exits 1, names each stale or missing file, and writes nothing', () => {
    main(false, files);
    fs.writeFileSync(files.ts, '// hand-edited\n');
    fs.rmSync(files.colorsXmlDark);

    expect(main(true, files)).toBe(1);

    const message = error.mock.calls[0][0];
    expect(message).toContain(path.join('theme', 'tokens.generated.ts'));
    expect(message).toContain(path.join('values-night', 'colors.xml'));
    expect(message).not.toContain(path.join('values', 'colors.xml'));
    expect(fs.readFileSync(files.ts, 'utf8')).toBe('// hand-edited\n');
    expect(fs.existsSync(files.colorsXmlDark)).toBe(false);
  });

  test('the real script exits 0 with --check against the committed files', () => {
    const script = path.join(__dirname, '..', 'scripts', 'generate-tokens.js');

    const result = spawnSync(process.execPath, [script, '--check'], { encoding: 'utf8' });

    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
  });
});
