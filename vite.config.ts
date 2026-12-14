import { defineConfig } from 'vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';

const cesiumDir = 'node_modules/cesium/Build/Cesium';

export default defineConfig({
  define: { CESIUM_BASE_URL: JSON.stringify('/cesium') },
  plugins: [
    viteStaticCopy({
      targets: ['Workers', 'ThirdParty', 'Assets', 'Widgets'].map((dir) => ({
        src: `${cesiumDir}/${dir}/**/*`,
        dest: 'cesium',
        // drop node_modules/cesium/Build/Cesium from the output path
        rename: { stripBase: 4 },
      })),
    }),
  ],
  build: { chunkSizeWarningLimit: 6000 },
});
