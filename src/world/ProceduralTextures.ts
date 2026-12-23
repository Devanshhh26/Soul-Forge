import * as THREE from 'three';

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function toTex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

const cache = new Map<string, THREE.CanvasTexture>();

export function getGrassTexture(rx = 8, ry = 8, base = '#46b859', light = '#64d168', dark = '#319645'): THREE.CanvasTexture {
  const key = `grass_${rx}_${ry}_${base}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  // Soft painterly patches
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = i % 2 === 0 ? light : dark;
    ctx.globalAlpha = 0.28;
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const r = 18 + (i % 5) * 9;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stylized grass tufts
  ctx.globalAlpha = 0.65;
  for (let i = 0; i < 120; i++) {
    const x = (i * 53 + (i % 7) * 11) % 256;
    const y = (i * 97 + (i % 5) * 13) % 256;
    ctx.strokeStyle = i % 3 === 0 ? '#86efac' : dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 3, y - 8);
    ctx.moveTo(x, y);
    ctx.lineTo(x + 3, y - 7);
    ctx.stroke();
  }

  // Tiny wildflower specks
  ctx.globalAlpha = 0.85;
  const flowers = ['#fef08a', '#ffffff', '#fda4af'];
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = flowers[i % flowers.length];
    const x = (i * 89 + 21) % 256;
    const y = (i * 61 + 17) % 256;
    ctx.beginPath();
    ctx.arc(x, y, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
  const t = toTex(c, rx, ry);
  cache.set(key, t);
  return t;
}

export function getCobbleTexture(rx = 5, ry = 5): THREE.CanvasTexture {
  const key = `cobble_${rx}_${ry}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = '#7b8794';
  ctx.fillRect(0, 0, 256, 256);

  const shades = ['#cbd5e1', '#b8c4d0', '#d6dde5', '#aab7c4'];
  const rows = 8;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + offset + 3;
      const y = r * rh + 3;
      const w = cw - 6;
      const h = rh - 6;
      ctx.fillStyle = shades[(r * 3 + col + 4) % shades.length];
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 7);
      ctx.fill();

      // Top bevel highlight
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(x + 4, y + 2, w - 8, 3);
      // Bottom shade
      ctx.fillStyle = 'rgba(15,23,42,0.16)';
      ctx.fillRect(x + 4, y + h - 4, w - 8, 3);
    }
  }
  const t = toTex(c, rx, ry);
  cache.set(key, t);
  return t;
}

export function getStoneWallTexture(rx = 3, ry = 1, tint = '#8d99ae', dark = '#5c677d'): THREE.CanvasTexture {
  const key = `stonewall_${rx}_${ry}_${tint}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, 256, 256);

  const rows = 6;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : 32;
    for (let x = -32; x < 288; x += 64) {
      const shade = ((r * 7 + x) % 3) * 8 - 8;
      ctx.fillStyle = shadeColor(tint, shade);
      ctx.beginPath();
      ctx.roundRect(x + offset + 3, r * rh + 3, 58, rh - 6, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x + offset + 6, r * rh + 5, 52, 4);
    }
  }
  const t = toTex(c, rx, ry);
  cache.set(key, t);
  return t;
}

export function getWoodPlanksTexture(rx = 2, ry = 2, base = '#9c6644'): THREE.CanvasTexture {
  const key = `wood_${rx}_${ry}_${base}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = shadeColor(base, -24);
  ctx.fillRect(0, 0, 256, 256);

  const planks = 6;
  const ph = 256 / planks;
  for (let i = 0; i < planks; i++) {
    ctx.fillStyle = shadeColor(base, (i % 3 - 1) * 10);
    ctx.fillRect(0, i * ph + 2, 256, ph - 4);
    // Subtle horizontal grain lines
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let g = 0; g < 4; g++) {
      ctx.fillRect(0, i * ph + 7 + g * 8, 256, 2);
    }
    // Highlight edge
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, i * ph + 3, 256, 3);
    // Nails
    ctx.fillStyle = 'rgba(30,20,10,0.45)';
    ctx.beginPath();
    ctx.arc(16, i * ph + ph * 0.5, 2.5, 0, Math.PI * 2);
    ctx.arc(240, i * ph + ph * 0.5, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = toTex(c, rx, ry);
  cache.set(key, t);
  return t;
}

export function getRoofTilesTexture(color = '#b91c1c', rx = 4, ry = 3): THREE.CanvasTexture {
  const key = `roof_${color}_${rx}_${ry}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = shadeColor(color, -28);
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 8;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 0 ? 0 : cw * 0.5;
    for (let col = -1; col <= cols; col++) {
      ctx.fillStyle = shadeColor(color, ((r + col) % 3 - 1) * 10);
      ctx.beginPath();
      ctx.arc(col * cw + off + cw * 0.5, r * rh + rh * 0.45, cw * 0.52, 0, Math.PI);
      ctx.lineTo(col * cw + off, r * rh);
      ctx.lineTo(col * cw + off + cw, r * rh);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(col * cw + off + 4, r * rh + 2, cw - 8, 3);
    }
  }
  const t = toTex(c, rx, ry);
  cache.set(key, t);
  return t;
}

export function getBiomeGroundTexture(theme: 'forest' | 'outpost' | 'cavern' | 'volcano' | 'fortress' | 'storm' | 'abyss' | 'astral'): THREE.CanvasTexture {
  if (theme === 'forest') return getGrassTexture(9, 9, '#3fa855', '#5fd068', '#2c823d');
  const key = `biome_${theme}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256);

  if (theme === 'outpost') {
    ctx.fillStyle = '#d4a96a';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#e3c18c' : '#b88646';
      ctx.globalAlpha = 0.32;
      ctx.beginPath();
      ctx.ellipse((i * 67) % 256, (i * 113) % 256, 28, 10, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = '#8b5e34';
      ctx.fillRect((i * 41) % 256, (i * 83) % 256, 4, 3);
    }
    ctx.globalAlpha = 1;
    const t = toTex(c, 8, 8);
    cache.set(key, t);
    return t;
  }

  if (theme === 'cavern') {
    ctx.fillStyle = '#bfe3fa';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 28; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#e0f2fe' : '#7dd3fc';
      ctx.globalAlpha = 0.42;
      const x = (i * 71) % 256;
      const y = (i * 127) % 256;
      ctx.beginPath();
      ctx.moveTo(x, y - 24);
      ctx.lineTo(x + 28, y);
      ctx.lineTo(x, y + 24);
      ctx.lineTo(x - 24, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.6;
    for (let i = 0; i < 12; i++) {
      const x = (i * 93) % 256;
      const y = (i * 57) % 256;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 42, y + 18);
      ctx.lineTo(x + 56, y + 6);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const t = toTex(c, 8, 8);
    cache.set(key, t);
    return t;
  }

  if (theme === 'volcano') {
    ctx.fillStyle = '#44403c';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#57534e' : '#292524';
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.arc((i * 79) % 256, (i * 131) % 256, 22, 0, Math.PI * 2);
      ctx.fill();
    }
    // Glowing lava cracks
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const sx = (i * 73) % 256;
      const sy = (i * 47) % 256;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 26, sy + 18);
      ctx.lineTo(sx + 18, sy + 44);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const sx = (i * 73) % 256;
      const sy = (i * 47) % 256;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 26, sy + 18);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const t = toTex(c, 7, 7);
    cache.set(key, t);
    return t;
  }

  // Storm / Abyss / Astral / Fortress arcane tile palettes
  const pal =
    theme === 'storm'
      ? { bg: '#1e293b', a: '#334155', b: '#2b394d', line: 'rgba(56,189,248,0.45)' }
      : theme === 'abyss'
        ? { bg: '#190a24', a: '#2a1238', b: '#210d2e', line: 'rgba(225,29,72,0.45)' }
        : theme === 'astral'
          ? { bg: '#0f172a', a: '#1e293b', b: '#172554', line: 'rgba(253,224,71,0.48)' }
          : { bg: '#1e1b2e', a: '#2b2640', b: '#242038', line: 'rgba(168,85,247,0.38)' };

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, 256, 256);
  const step = 64;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      ctx.fillStyle = ((x + y) / step) % 2 === 0 ? pal.a : pal.b;
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      ctx.strokeStyle = pal.line;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x + 5, y + 5, step - 10, step - 10);
    }
  }
  const t = toTex(c, 8, 8);
  cache.set(key, t);
  return t;
}

export function getAnimeFaceTexture(skinColor: string, eyeColor = '#1e3a8a', fierce = false, isNPC = false): THREE.CanvasTexture {
  const key = `face_${skinColor}_${eyeColor}_${fierce ? 1 : 0}_${isNPC ? 1 : 0}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(128);
  ctx.fillStyle = skinColor;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle cheek blush
  if (!fierce) {
    ctx.fillStyle = 'rgba(244, 114, 182, 0.25)';
    ctx.beginPath();
    ctx.ellipse(26, 78, 12, 7, 0, 0, Math.PI * 2);
    ctx.ellipse(102, 78, 12, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const drawEye = (cx: number, flip: number) => {
    // Sclera
    ctx.fillStyle = fierce ? '#111827' : '#ffffff';
    ctx.beginPath();
    ctx.roundRect(cx - 16, 46, 32, fierce ? 22 : 30, 8);
    ctx.fill();

    // Iris
    ctx.fillStyle = eyeColor;
    ctx.beginPath();
    ctx.roundRect(cx - 10, 50, 20, fierce ? 16 : 22, 6);
    ctx.fill();

    // Pupil
    ctx.fillStyle = fierce ? '#fef08a' : '#0f172a';
    ctx.beginPath();
    ctx.arc(cx, 62, fierce ? 5 : 6, 0, Math.PI * 2);
    ctx.fill();

    // Anime highlight sparkle
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + 4, 55, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Eyebrow
    ctx.strokeStyle = fierce ? '#0f172a' : '#1e293b';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (fierce) {
      ctx.moveTo(cx - 17 * flip, 36);
      ctx.lineTo(cx + 15 * flip, 44);
    } else {
      ctx.moveTo(cx - 14, 38);
      ctx.lineTo(cx + 14, 36);
    }
    ctx.stroke();
  };

  drawEye(36, 1);
  drawEye(92, -1);

  // Mouth
  ctx.strokeStyle = fierce ? '#111827' : '#9a3412';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (fierce) {
    ctx.moveTo(48, 96);
    ctx.lineTo(64, 91);
    ctx.lineTo(80, 96);
  } else if (isNPC) {
    ctx.arc(64, 88, 12, 0.2 * Math.PI, 0.8 * Math.PI);
  } else {
    ctx.arc(64, 88, 10, 0.15 * Math.PI, 0.72 * Math.PI);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function getSkyDomeTexture(topHex: string, midHex: string, bottomHex: string): THREE.CanvasTexture {
  const key = `sky_${topHex}_${midHex}_${bottomHex}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, topHex);
  g.addColorStop(0.42, midHex);
  g.addColorStop(0.62, bottomHex);
  g.addColorStop(1.0, bottomHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Soft anime horizon bands
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  for (let i = 0; i < 9; i++) {
    const x = (i * 89) % 512;
    const y = 165 + (i % 4) * 26;
    ctx.beginPath();
    ctx.ellipse(x, y, 52 + (i % 3) * 18, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function getContactShadowTexture(): THREE.CanvasTexture {
  const key = 'contact_shadow';
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(128);
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  g.addColorStop(0, 'rgba(9, 14, 28, 0.52)');
  g.addColorStop(0.65, 'rgba(9, 14, 28, 0.22)');
  g.addColorStop(1, 'rgba(9, 14, 28, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  cache.set(key, tex);
  return tex;
}

export function getClothTexture(color: string, stripe?: string): THREE.CanvasTexture {
  const key = `cloth_${color}_${stripe ?? ''}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(128);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 128, 128);
  // Subtle fabric weave / stylized panel shading
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, 0, 128, 18);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, 108, 128, 20);
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(0, y, 128, 2);
  }
  if (stripe) {
    ctx.fillStyle = stripe;
    ctx.fillRect(52, 0, 24, 128);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(56, 0, 4, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function shadeColor(hex: string, amt: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, Math.min(255, (num >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + amt));
  const b = Math.max(0, Math.min(255, (num & 0xff) + amt));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}
