const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');
const prettier = require('eslint-config-prettier/flat');

module.exports = defineConfig([
  {
    ignores: [
      '**/node_modules/',
      '**/dist/',
      '**/.expo/',
      'apps/mobile/android/',
      'apps/mobile/ios/',
      'apps/mobile/modules/*/android/build/',
    ],
  },
  expo,
  prettier,
  {
    // Lets the import rules follow each workspace's path aliases, such as the mobile app's @/.
    settings: {
      'import/resolver': {
        typescript: { project: ['apps/*/tsconfig.json', 'packages/*/tsconfig.json'] },
        node: true,
      },
    },
  },
]);
