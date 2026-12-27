import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// 빌드 결과는 어디서든 열리는 HTML 한 장
export default defineConfig({ base: './', plugins: [viteSingleFile()], build: { target: 'es2022', chunkSizeWarningLimit: 6000 } });
