import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

const STATIC_FILES = ['index.html', 'styles.css', 'scene.js', 'app.js'];

export default defineConfig(() => {
  return {
    plugins: [
      {
        name: 'copy-standalone-static-files',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) {
            fs.mkdirSync(distDir, {recursive: true});
          }
          for (const file of STATIC_FILES) {
            const src = path.resolve(__dirname, file);
            const dest = path.resolve(distDir, file);
            if (fs.existsSync(src)) {
              fs.copyFileSync(src, dest);
            }
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        external: [
          'three',
          'three/addons/environments/RoomEnvironment.js',
          /^https:\/\//,
        ],
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
