export interface WallpaperConfig {
  mode: string;
  bgAccent: string; // 'obsidian' | 'matrix' | 'aurora' | 'eclipse' | 'cybergrid' | 'nebula' | 'custom'
  customFile: string;
  recentFiles: string[];
  autoPause: boolean;
  speed: number;
  dimming: number; // 0..80
  blur: number; // 0..20
  fit: 'cover' | 'contain' | 'fill';
  parallax: boolean;
  nightDimming: boolean;
  applyToSettings: boolean;
}

export const WALLPAPER_PRESETS = [
  { id: 'obsidian', name: 'Obsidian Void', tag: 'WebGL' },
  { id: 'aurora', name: 'Nordic Aurora', tag: 'WebGL' },
  { id: 'eclipse', name: 'Solar Eclipse', tag: 'WebGL' },
  { id: 'matrix', name: 'Digital Matrix', tag: 'WebGL' },
  { id: 'cybergrid', name: 'Cyber Horizon', tag: 'Аним.' },
  { id: 'nebula', name: 'Deep Nebula', tag: 'Аним.' },
];

export const DEFAULT_WP_CFG: WallpaperConfig = {
  mode: localStorage.getItem('enzli.bg') || 'obsidian',
  bgAccent: '',
  customFile: localStorage.getItem('enzli.bg_file') || '',
  recentFiles: [],
  autoPause: true,
  speed: 1,
  dimming: 35,
  blur: 0,
  fit: 'cover',
  parallax: false,
  nightDimming: false,
  applyToSettings: false,
};

export function loadWallpaperCfg(): WallpaperConfig {
  try {
    const raw = JSON.parse(localStorage.getItem('enzli.wp_cfg') || 'null');
    const bg = localStorage.getItem('enzli.bg') || 'obsidian';
    const bgFile = localStorage.getItem('enzli.bg_file') || '';
    if (!raw || typeof raw !== 'object') {
      return { ...DEFAULT_WP_CFG, mode: bg,
      bgAccent: typeof raw.bgAccent === 'string' ? raw.bgAccent : '', customFile: bgFile, recentFiles: bgFile ? [bgFile] : [] };
    }
    return {
      mode: bg,
      bgAccent: typeof raw.bgAccent === 'string' ? raw.bgAccent : '',
      customFile: bgFile,
      recentFiles: Array.isArray(raw.recentFiles) ? raw.recentFiles.slice(0, 6) : (bgFile ? [bgFile] : []),
      autoPause: raw.autoPause !== false,
      speed: Number(raw.speed) || 1,
      dimming: Math.min(80, Math.max(0, Number(raw.dimming ?? 35))),
      blur: Math.min(20, Math.max(0, Number(raw.blur ?? 0))),
      fit: ['cover', 'contain', 'fill'].includes(raw.fit) ? raw.fit : 'cover',
      parallax: Boolean(raw.parallax),
      nightDimming: Boolean(raw.nightDimming),
      applyToSettings: Boolean(raw.applyToSettings),
    };
  } catch {
    return { ...DEFAULT_WP_CFG };
  }
}

export function saveWallpaperCfg(cfg: WallpaperConfig) {
  localStorage.setItem('enzli.bg', cfg.mode);
  localStorage.setItem('enzli.bg_file', cfg.customFile);
  localStorage.setItem('enzli.wp_cfg', JSON.stringify(cfg));
  window.dispatchEvent(new Event('enzli-ui-change'));
}

export function getEffectiveDimming(cfg: WallpaperConfig): number {
  const hr = new Date().getHours();
  const isNight = cfg.nightDimming && (hr >= 21 || hr < 6);
  return Math.min(85, cfg.dimming + (isNight ? 20 : 0));
}

export async function extractDominantHex(src: string, isVideo: boolean): Promise<string | null> {
  return new Promise(resolve => {
    const cvs = document.createElement('canvas');
    cvs.width = 32;
    cvs.height = 32;
    const ctx = cvs.getContext('2d');
    if (!ctx) { resolve(null); return; }

    const sample = () => {
      try {
        const data = ctx.getImageData(0, 0, 32, 32).data;
        let r = 0, g = 0, b = 0, cnt = 0;
        for (let i = 0; i < data.length; i += 4) {
          const max = Math.max(data[i], data[i + 1], data[i + 2]);
          const min = Math.min(data[i], data[i + 1], data[i + 2]);
          if (max < 35 || max - min < 20) continue; // пропускаем почти чёрные и серые пиксели
          r += data[i]; g += data[i + 1]; b += data[i + 2]; cnt++;
        }
        if (!cnt) { resolve(null); return; }
        const hex = '#' + [r, g, b].map(v => Math.min(255, Math.round(v / cnt)).toString(16).padStart(2, '0')).join('');
        resolve(hex);
      } catch { resolve(null); }
    };

    if (isVideo) {
      const v = document.createElement('video');
      v.src = src; v.muted = true; v.playsInline = true;
      v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 1) * 0.2); };
      v.onseeked = () => { ctx.drawImage(v, 0, 0, 32, 32); sample(); };
      v.onerror = () => resolve(null);
    } else {
      const img = new Image();
      img.onload = () => { ctx.drawImage(img, 0, 0, 32, 32); sample(); };
      img.onerror = () => resolve(null);
      img.src = src;
    }
  });
}
