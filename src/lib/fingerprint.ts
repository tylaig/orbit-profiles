import { ProfileFingerprint } from '../types/orbit';

export interface GpuPreset {
  os: 'Windows' | 'macOS' | 'Linux';
  vendor: string;
  renderer: string;
}

export const GPU_PRESETS: GpuPreset[] = [
  {
    os: 'Windows',
    vendor: 'Google Inc. (NVIDIA)',
    renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)',
  },
  {
    os: 'Windows',
    vendor: 'Google Inc. (NVIDIA)',
    renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Direct3D11 vs_5_0 ps_5_0, D3D11)',
  },
  {
    os: 'Windows',
    vendor: 'Google Inc. (Intel)',
    renderer: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)',
  },
  {
    os: 'Windows',
    vendor: 'Google Inc. (AMD)',
    renderer: 'ANGLE (AMD, AMD Radeon RX 6600 Direct3D11 vs_5_0 ps_5_0, D3D11)',
  },
  {
    os: 'macOS',
    vendor: 'Google Inc. (Apple)',
    renderer: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)',
  },
  {
    os: 'macOS',
    vendor: 'Google Inc. (Apple)',
    renderer: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)',
  },
  {
    os: 'Linux',
    vendor: 'Google Inc. (Intel)',
    renderer: 'ANGLE (Intel, Mesa Intel(R) UHD Graphics 770 (ADL-S GT1), OpenGL 4.6)',
  },
  {
    os: 'Linux',
    vendor: 'Google Inc. (NVIDIA Corporation)',
    renderer: 'ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 3070/PCIe/SSE2, OpenGL 4.6.0)',
  },
];

export const SCREEN_PRESETS = [
  { label: '1920 × 1080 (Full HD)', width: 1920, height: 1080, dpr: 1 },
  { label: '1536 × 864 (Notebook FHD 125%)', width: 1536, height: 864, dpr: 1.25 },
  { label: '1440 × 900 (MacBook / 16:10)', width: 1440, height: 900, dpr: 2 },
  { label: '1366 × 768 (HD Padrão)', width: 1366, height: 768, dpr: 1 },
  { label: '2560 × 1440 (2K QHD)', width: 2560, height: 1440, dpr: 1 },
];

export const DEFAULT_FINGERPRINT: ProfileFingerprint = {
  enabled: false,
  seed: 104729,
  os: 'Linux',
  platform: 'Linux x86_64',
  hardwareConcurrency: 8,
  deviceMemory: 8,
  screenWidth: 1920,
  screenHeight: 1080,
  devicePixelRatio: 1,
  webglVendor: GPU_PRESETS[6].vendor,
  webglRenderer: GPU_PRESETS[6].renderer,
  canvasNoise: 'noise',
  audioNoise: 'noise',
  doNotTrack: 'unset',
};

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateRandomIdentity(preferredOs?: 'Windows' | 'macOS' | 'Linux'): {
  fingerprint: ProfileFingerprint;
  userAgent: string;
  windowSize: string;
} {
  const os = preferredOs || pick(['Windows', 'macOS', 'Linux'] as const);
  const chromeMajor = pick([131, 132, 133, 134, 135, 136]);

  const platform =
    os === 'Windows' ? 'Win32' : os === 'macOS' ? 'MacIntel' : 'Linux x86_64';

  const userAgent =
    os === 'Windows'
      ? `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeMajor}.0.0.0 Safari/537.36`
      : os === 'macOS'
        ? `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeMajor}.0.0.0 Safari/537.36`
        : `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeMajor}.0.0.0 Safari/537.36`;

  const gpuPool = GPU_PRESETS.filter((g) => g.os === os);
  const gpu = pick(gpuPool.length > 0 ? gpuPool : GPU_PRESETS);
  const screen = pick(SCREEN_PRESETS);
  const cores = pick([4, 6, 8, 12, 16]);
  const memory = pick([4, 8, 16]);
  const seed = Math.floor(100000 + Math.random() * 89999999);

  const fingerprint: ProfileFingerprint = {
    enabled: true,
    seed,
    os,
    platform,
    hardwareConcurrency: cores,
    deviceMemory: memory,
    screenWidth: screen.width,
    screenHeight: screen.height,
    devicePixelRatio: screen.dpr,
    webglVendor: gpu.vendor,
    webglRenderer: gpu.renderer,
    canvasNoise: 'noise',
    audioNoise: 'noise',
    doNotTrack: pick(['unset', '1'] as const),
  };

  return {
    fingerprint,
    userAgent,
    windowSize: `${Math.min(screen.width, 1440)},${Math.min(screen.height, 900)}`,
  };
}
