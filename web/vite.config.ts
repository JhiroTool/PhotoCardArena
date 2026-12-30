import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

const here = path.resolve(__dirname);
const root = path.resolve(here, '..');

export default defineConfig({
  root: here,
  plugins: [react()],
  resolve: {
    alias: [
      {find: /^react-native$/, replacement: 'react-native-web'},
      {
        find: /^react-native-linear-gradient$/,
        replacement: path.join(here, 'linear-gradient.tsx'),
      },
      {
        find: /^react-native-view-shot$/,
        replacement: path.join(here, 'view-shot.ts'),
      },
      {
        find: /^src\/native\/arena$/,
        replacement: path.join(here, 'arena.web.ts'),
      },
    ],
    extensions: ['.web.tsx', '.web.ts', '.tsx', '.ts', '.jsx', '.js'],
  },
  define: {
    __DEV__: 'true',
    global: 'window',
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    fs: {allow: [root]},
  },
  publicDir: path.join(root, 'assets'),
});
