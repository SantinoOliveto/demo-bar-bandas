// Suite e2e: npm run test:e2e  (levanta Vite en modo dev en el puerto 5180; usa window.__steps / __debug, que solo existen en dev)
import { defineConfig, devices } from '@playwright/test';

// WebGL real: en Windows por ANGLE/D3D11; en el resto, SwiftShader (lento pero alcanza para los tests)
const gpu = process.platform === 'win32'
  ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
  : ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'];

export default defineConfig({
  testDir: 'tests',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5180', trace: 'retain-on-failure' },
  // --host: también escucha en la IP de la red local (tests/lan.spec.ts entra por ahí, como un teléfono)
  webServer: [
    { command: 'npx vite --host --port 5180 --strictPort', url: 'http://localhost:5180', reuseExistingServer: !process.env.CI, timeout: 60_000 },
    { command: 'npx vite build --logLevel error && npx vite preview --host --port 4180 --strictPort', url: 'http://localhost:4180', reuseExistingServer: !process.env.CI, timeout: 120_000 },
  ],
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, launchOptions: { args: gpu } } },
    { name: 'iphone', use: { ...devices['iPhone 13'] } }, // WebKit, lo más parecido a Safari de iOS
    { name: 'tablet', use: { ...devices['Galaxy Tab S4'], viewport: { width: 768, height: 1024 }, launchOptions: { args: gpu } } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions: { args: gpu } } },
  ],
});
