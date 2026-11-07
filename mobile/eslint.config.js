const reactNativeConfig = require('@react-native/eslint-config/flat');

// Design-system rule (CLAUDE.md): screens and components take colours, type sizes,
// spacing and radii from theme tokens only. src/theme/ is where the tokens live.
const COLOUR_LITERAL = String.raw`/^(#[0-9a-fA-F]{3,8}|rgba?\(|hsla?\()/`;
const SIZED_STYLE_KEY = String.raw`/^(fontSize|lineHeight|letterSpacing|gap|rowGap|columnGap|(padding|margin)(Top|Bottom|Left|Right|Start|End|Horizontal|Vertical)?|border(TopLeft|TopRight|BottomLeft|BottomRight|TopStart|TopEnd|BottomStart|BottomEnd)?Radius)$/`;

// shortcut: drops RN's Flow block because eslint-plugin-ft-flow 2.0.3 calls context.getAllComments,
// which ESLint 9 removed (we write no Flow). Re-check when @react-native/eslint-config updates the plugin.
const withoutFlow = reactNativeConfig.filter(
  config => !(config.plugins && 'ft-flow' in config.plugins),
);

module.exports = [
  { ignores: ['node_modules/', 'android/', 'ios/', 'coverage/', '.bundle/'] },
  ...withoutFlow,
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/theme/**'],
    rules: {
      'react-native/no-color-literals': 'error',
      'react-native/no-inline-styles': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: `Literal[value=${COLOUR_LITERAL}]`,
          message: 'Hard-coded colour. Use a colour token from useTheme().',
        },
        {
          selector: `TemplateElement[value.raw=${COLOUR_LITERAL}]`,
          message: 'Hard-coded colour. Use a colour token from useTheme().',
        },
        {
          // `raw` because selector regexes only test strings; any non-zero number literal is banned.
          selector: `Property[key.name=${SIZED_STYLE_KEY}] > Literal[raw=/^(\\d*\\.)?\\d*[1-9]/]`,
          message:
            'Hard-coded size. Use typography, spacing or rounded tokens from useTheme().',
        },
        {
          selector: `Property[key.name=${SIZED_STYLE_KEY}] > UnaryExpression > Literal`,
          message:
            'Hard-coded size. Use typography, spacing or rounded tokens from useTheme().',
        },
      ],
    },
  },
];
