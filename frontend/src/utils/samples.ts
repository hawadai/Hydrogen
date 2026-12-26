/** Drawn by detector/make_examples.py. Each carries a clue put there on purpose, or none. */
export const SAMPLES = [
  { file: '01-hill.jpg', key: 'plain' },
  { file: '02-sora.jpg', key: 'sora' },
  { file: '03-made.jpg', key: 'made' },
  { file: '04-mj.jpg', key: 'midjourney' },
  { file: '05-comfy.png', key: 'comfy' },
  { file: '06-c2pa.png', key: 'credential' },
  { file: '07-fire.jpg', key: 'firefly' },
  { file: '08-sdxl.png', key: 'sdxl' },
  { file: '09-sd1.png', key: 'sd1' },
  { file: '10-gps.jpg', key: 'gps' },
  { file: '11-sun.mp4', key: 'plain' },
  { file: '12-sora.mp4', key: 'sora' },
  { file: '13-late.mp4', key: 'late' },
  { file: '14-comfy.mp4', key: 'comfy' },
  { file: '15-veo.mp4', key: 'veo' },
  { file: '16-kling.mp4', key: 'kling' },
] as const;

export type Sample = (typeof SAMPLES)[number];

export const samplePath = (file: string) => `/examples/media/${file}`;
export const isVideoName = (name: string) => /\.(mp4|mov|webm|m4v)$/i.test(name);
