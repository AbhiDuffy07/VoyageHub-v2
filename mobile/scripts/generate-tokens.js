#!/usr/bin/env node
/**
 * Generates theme tokens from the front matter of docs/DESIGN.md (the one source of truth).
 *
 *   npm run tokens            write the files below
 *   npm run tokens -- --check exit 1 if any file is out of date
 *
 * Writes src/theme/tokens.generated.ts plus Android values(-night)/colors.xml, so the
 * launch window uses the right surface colour in light and dark (no white flash).
 */
const fs = require('fs');
const path = require('path');
const YAML = require('yaml');

const MOBILE = path.resolve(__dirname, '..');
const DESIGN_MD = path.resolve(MOBILE, '../docs/DESIGN.md');
const RES = path.join(MOBILE, 'android/app/src/main/res');
const FONT_DIR = path.join(MOBILE, 'android/app/src/main/assets/fonts');
const OUTPUT_FILES = {
  ts: path.join(MOBILE, 'src/theme/tokens.generated.ts'),
  colorsXmlLight: path.join(RES, 'values/colors.xml'),
  colorsXmlDark: path.join(RES, 'values-night/colors.xml'),
};

const DARK_SUFFIX = '-dark';
const COLOUR_VALUE = /^(#[0-9a-fA-F]{6}|rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*(0|1|0?\.\d+)\s*\))$/;

const camel = key => String(key).replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());

/** "16dp" -> 16. Throws on any unit other than the allowed one(s). */
function parseUnit(value, units, where) {
  const match = /^(-?\d+(?:\.\d+)?)([a-z]+)$/.exec(String(value));
  if (!match || !units.includes(match[2])) {
    throw new Error(`${where}: "${value}" must be a number in ${units.join(' or ')}`);
  }
  return Number(match[1]);
}

function mapEntries(obj, fn) {
  return Object.fromEntries(Object.entries(obj ?? {}).map(([k, v]) => [camel(k), fn(v, k)]));
}

function toColours(colors) {
  const light = {};
  const dark = {};
  for (const [key, value] of Object.entries(colors ?? {})) {
    if (!COLOUR_VALUE.test(value)) {
      throw new Error(`colors.${key}: "${value}" must be #RRGGBB or rgba(r,g,b,a)`);
    }
    const isDark = key.endsWith(DARK_SUFFIX);
    const role = isDark ? key.slice(0, -DARK_SUFFIX.length) : key;
    (isDark ? dark : light)[camel(role)] = value;
  }
  const missing = [
    ...Object.keys(light).filter(k => !(k in dark)).map(k => `${k} has no dark twin`),
    ...Object.keys(dark).filter(k => !(k in light)).map(k => `${k}-dark has no light twin`),
  ];
  if (missing.length) {
    throw new Error(`colors: ${missing.join('; ')}`);
  }
  return { light, dark };
}

/** "'wdth' 90" -> { wdth: 90 } */
function parseAxes(value) {
  const axes = {};
  for (const match of String(value ?? '').matchAll(/'(\w{4})'\s+(-?\d+(?:\.\d+)?)/g)) {
    axes[match[1]] = Number(match[2]);
  }
  return axes;
}

function toTextStyle(t, name) {
  const where = `typography.${name}`;
  const fontSize = parseUnit(t.fontSize, ['sp'], `${where}.fontSize`);
  const style = {
    // RN takes one family: the first in the stack, named like its bundled .ttf file.
    fontFamily: String(t.fontFamily).split(',')[0].trim().replace(/\s+/g, ''),
    fontSize,
    lineHeight: parseUnit(t.lineHeight, ['sp'], `${where}.lineHeight`),
    letterSpacing: Number((parseUnit(t.letterSpacing, ['em'], `${where}.letterSpacing`) * fontSize).toFixed(2)),
    // Weight goes through the variable font's axis, not fontWeight (which would fake-bold it).
    fontVariationSettings: { wght: Number(t.fontWeight), ...parseAxes(t.fontVariation) },
  };
  if (String(t.fontFeature ?? '').includes("'tnum'")) {
    style.fontVariant = ['tabular-nums'];
  }
  return style;
}

function toTokens(frontMatter) {
  return {
    colors: toColours(frontMatter.colors),
    typography: mapEntries(frontMatter.typography, toTextStyle),
    rounded: mapEntries(frontMatter.rounded, (v, k) => parseUnit(v, ['dp'], `rounded.${k}`)),
    spacing: mapEntries(frontMatter.spacing, (v, k) => parseUnit(v, ['dp'], `spacing.${k}`)),
  };
}

function readDesignMd(file = DESIGN_MD) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(fs.readFileSync(file, 'utf8'));
  if (!match) {
    throw new Error(`${file}: no YAML front matter found`);
  }
  return YAML.parse(match[1]);
}

const colorsXml = surface =>
  `<?xml version="1.0" encoding="utf-8"?>
<!-- Generated from docs/DESIGN.md by scripts/generate-tokens.js. Do not edit. -->
<resources>
    <color name="surface">${surface}</color>
</resources>
`;

function buildOutputs(frontMatter) {
  const tokens = toTokens(frontMatter);
  const block = (name, value) => `export const ${name} = ${JSON.stringify(value, null, 2)} as const;\n`;
  const ts = [
    '// Generated from docs/DESIGN.md by scripts/generate-tokens.js. Do not edit: run `npm run tokens`.\n',
    block('colors', tokens.colors),
    block('typography', tokens.typography),
    block('rounded', tokens.rounded),
    block('spacing', tokens.spacing),
  ].join('\n');
  return {
    ts,
    colorsXmlLight: colorsXml(tokens.colors.light.surface),
    colorsXmlDark: colorsXml(tokens.colors.dark.surface),
  };
}

/** Writes the output files (or, with `check`, only reports stale ones). Returns the process exit code. */
function main(check, files = OUTPUT_FILES) {
  const outputs = buildOutputs(readDesignMd());
  const stale = [];
  for (const [key, file] of Object.entries(files)) {
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    if (current === outputs[key]) {
      continue;
    }
    if (check) {
      stale.push(path.relative(MOBILE, file));
    } else {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, outputs[key]);
      console.log(`wrote ${path.relative(MOBILE, file)}`);
    }
  }
  if (stale.length) {
    console.error(`Out of date with docs/DESIGN.md: ${stale.join(', ')}. Run \`npm run tokens\`.`);
    return 1;
  }
  return 0;
}

if (require.main === module) {
  process.exitCode = main(process.argv.includes('--check'));
}

module.exports = { toTokens, buildOutputs, readDesignMd, main, OUTPUT_FILES, FONT_DIR };
