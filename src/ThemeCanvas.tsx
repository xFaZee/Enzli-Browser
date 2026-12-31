import React, { useEffect, useRef } from 'react';

const VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
varying vec2 v_uv;
uniform vec2 u_res;
uniform float u_time;
uniform vec3 u_accent;
uniform int u_mode;
uniform sampler2D u_atlas;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = rot * p * 2.04 + vec2(1.7, 9.2); a *= 0.5; }
  return v;
}
float seg(vec2 p, vec2 a, vec2 b, float r) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  return smoothstep(r, r * 0.35, length(pa - ba * h));
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res.xy) / min(u_res.x, u_res.y);
  float t = u_time;

  if (u_mode == 2) {
    vec2 screenUv = vec2(gl_FragCoord.x / u_res.x, 1.0 - gl_FragCoord.y / u_res.y);
    float cols = floor(u_res.x / 18.0), rows = floor(u_res.y / 22.0);
    vec2 cell = vec2(floor(screenUv.x * cols), floor(screenUv.y * rows));
    vec2 f = fract(vec2(screenUv.x * cols, screenUv.y * rows));
    vec3 col = vec3(0.004, 0.014, 0.009);
    float colSeed = hash(vec2(cell.x, 3.17)), colSeed2 = hash(vec2(cell.x, 9.41));
    float intensity = 0.0, headGlow = 0.0;
    for (int w = 0; w < 2; w++) {
      float fw = float(w);
      float spd = (6.5 + colSeed * 9.5) * (fw == 0.0 ? 1.0 : 0.72);
      float span = rows * (0.55 + colSeed2 * 0.55);
      float head = mod(t * spd + (colSeed + fw * 0.47) * rows * 1.6, rows + span);
      float dist = head - cell.y;
      if (dist >= 0.0 && dist < span) {
        float fade = pow(1.0 - dist / span, 1.65);
        intensity = max(intensity, fade);
        if (dist < 1.2) headGlow = max(headGlow, 1.0 - dist / 1.2);
      }
    }
    if (intensity > 0.01) {
      float charIdx = floor(hash(cell + floor(t * (3.0 + colSeed * 5.0))) * 128.0);
      vec2 atlasUv = (vec2(mod(charIdx, 16.0), floor(charIdx / 16.0)) + clamp(f, 0.08, 0.92)) / vec2(16.0, 8.0);
      float glyph = texture2D(u_atlas, atlasUv).r;
      vec3 trailCol = mix(u_accent * 0.42, min(u_accent * 1.25, vec3(1.0)), intensity);
      col += mix(trailCol, mix(u_accent, vec3(1.0), 0.82), headGlow * 0.9) * glyph * (0.25 + intensity * 1.15);
    }
    gl_FragColor = vec4(col, 1.0);
    return;
  }

  vec2 q = v_uv;
  if (u_mode == 4) {
    vec3 col = mix(vec3(0.012, 0.03, 0.06), vec3(0.01, 0.015, 0.045), q.y);
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      float d = q.y - (0.55 + k * 0.11 + (noise(vec2(q.x * 2.5 + t * 0.05 + k * 7.0, t * 0.04)) - 0.5) * 0.3);
      float ray = 0.55 + 0.45 * noise(vec2(q.x * 40.0 + k * 13.0, t * 0.25));
      col += mix(u_accent, vec3(0.35, 0.25, 0.85), k * 0.4) * exp(-abs(d) * (d > 0.0 ? 7.0 : 38.0)) * ray * 0.42;
    }
    col *= 1.0 - 0.85 * step(q.y, 0.12 + fbm(vec2(q.x * 5.0, 3.0)) * 0.3);
    gl_FragColor = vec4(col, 1.0);
    return;
  }
  if (u_mode == 6) {
    float horizon = 0.42;
    if (q.y < horizon) {
      float depth = (horizon - q.y) + 0.04;
      vec2 grid = vec2((q.x - 0.5) / depth * 1.4, 1.0 / depth + t * 1.6);
      vec2 line = abs(fract(grid - 0.5) - 0.5) / fwidth(grid);
      float g = 1.0 - min(min(line.x, line.y), 1.0);
      vec3 col = mix(vec3(0.015, 0.012, 0.03), u_accent * 0.75, g * smoothstep(0.0, 0.35, horizon - q.y));
      gl_FragColor = vec4(col, 1.0);
    } else {
      float sun = smoothstep(0.24, 0.22, length((q - vec2(0.5, 0.54)) * vec2(u_res.x / u_res.y, 1.0)));
      vec3 sky = mix(u_accent * 0.25, vec3(0.015, 0.012, 0.03), smoothstep(horizon, 0.95, q.y));
      gl_FragColor = vec4(sky + u_accent * sun * 0.65, 1.0);
    }
    return;
  }
  if (u_mode == 7) {
    float n1 = fbm(q * 3.2 + vec2(t * 0.04, -t * 0.03));
    float n2 = fbm(q * 5.5 - vec2(t * 0.05, t * 0.02));
    vec3 col = vec3(0.015, 0.014, 0.028) + u_accent * pow(n1 * n2 * 1.55, 1.7) * 0.95;
    gl_FragColor = vec4(col, 1.0);
    return;
  }
  if (u_mode == 5) {
    vec2 e = uv - vec2(0.0, 0.14);
    float r = length(e);
    float corona = fbm(vec2(atan(e.y, e.x) * 5.0, r * 9.0 - t * 0.2));
    vec3 col = vec3(0.028, 0.016, 0.01) + u_accent * exp(-max(r - 0.2, 0.0) * 9.0) * (0.35 + corona);
    col += vec3(1.0, 0.9, 0.65) * exp(-abs(r - 0.205) * 130.0);
    col *= smoothstep(0.196, 0.204, r);
    col += u_accent * exp(-abs(length(e * vec2(1.0, 4.5)) - 0.72) * 90.0) * 0.25;
    gl_FragColor = vec4(col, 1.0);
    return;
  }

  vec2 bhCenter = vec2(0.33, 0.05);
  float tilt = 0.34;
  mat2 rot = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt));
  vec2 p = rot * (uv - bhCenter);

  vec3 col = vec3(0.008, 0.008, 0.014) + u_accent * 0.014;
  float cosNeb = fbm(uv * 2.4 + vec2(0.4, 1.2));
  col += u_accent * 0.28 * pow(cosNeb, 2.5) * 0.42;

  vec2 sGrid = uv * 68.0;
  if (hash(floor(sGrid)) > 0.948) {
    col += vec3(0.88, 0.82, 1.0) * smoothstep(0.11, 0.01, length(fract(sGrid) - 0.5)) * 0.65;
  }

  float r = length(p);
  float rs = 0.255;

  // Шелковистая волокнистая гравитационная арка вокруг горизонта событий
  float lensR = rs * 1.15;
  float arcDist = abs(r - lensR);
  float arcAng = atan(p.y, p.x);
  float fineFibers = fbm(vec2(arcAng * 6.0 - t * 0.45, r * 68.0));
  float microSilk = fbm(vec2(arcAng * 14.0 + t * 0.3, r * 145.0));
  float silkPattern = 0.55 + 0.45 * sin(r * 210.0 + fineFibers * 9.0 + microSilk * 4.0 - t * 1.2);
  float topBotFade = smoothstep(0.01, 0.16, abs(p.y));
  float lensHalo = exp(-arcDist * 17.5) * silkPattern * (0.6 + 0.6 * fineFibers) * topBotFade;

  // Плотный многослойный диагональный аккреционный луч с тонкими нитями плазмы
  float diskThick = 0.018 + 0.034 * smoothstep(rs * 0.88, 1.35, abs(p.x));
  float flow1 = fbm(vec2(p.x * 7.5 - t * 0.9, p.y * 42.0));
  float flow2 = fbm(vec2(p.x * 16.0 - t * 1.35, p.y * 95.0));
  float filaments = 0.5 + 0.5 * sin(p.y * 240.0 + flow1 * 10.0 + flow2 * 5.0 - t * 1.6);
  float beamEnv = exp(-pow(abs(p.y) / diskThick, 1.35)) * smoothstep(1.55, 0.12, abs(p.x));
  float leftFlare = exp(-length((p - vec2(-rs * 1.18, 0.0)) * vec2(1.25, 2.8)) * 5.8);
  float diskVal = beamEnv * (0.45 + 0.85 * flow1 * filaments) + leftFlare * 1.05;
  diskVal *= (1.0 - step(r, rs * 0.985) * step(0.0, p.x) * step(0.012, p.y));

  vec3 deepPurple = u_accent * 0.52;
  vec3 brightMagenta = mix(u_accent, vec3(1.0), 0.32);
  vec3 whiteHot = mix(u_accent, vec3(1.0), 0.90);

  vec3 arcCol = mix(mix(deepPurple, brightMagenta, clamp(lensHalo * 1.05, 0.0, 1.0)), whiteHot, smoothstep(0.58, 1.25, lensHalo));
  vec3 beamCol = mix(mix(deepPurple, brightMagenta, clamp(diskVal * 0.88, 0.0, 1.0)), whiteHot, smoothstep(0.48, 1.15, diskVal));

  col += arcCol * lensHalo * 1.42;
  col += beamCol * diskVal * 1.52;
  col += u_accent * 0.65 * exp(-r * 3.0) * 0.36;

  col *= (1.0 - smoothstep(rs * 1.004, rs * 0.982, r));
  col += whiteHot * exp(-abs(r - rs * 0.993) * 230.0) * 1.35;

  // Маленькая планета слева на орбите с тонким атмосферным полумесяцем
  vec2 planetPos = vec2(-rs * 1.48, 0.068);
  float dPl = length(p - planetPos);
  float plRim = smoothstep(0.016, 0.012, dPl) * smoothstep(-0.004, 0.013, (p - planetPos).x);
  col = mix(col, vec3(0.015, 0.006, 0.025) + brightMagenta * plRim * 0.65, smoothstep(0.014, 0.011, dPl));

  gl_FragColor = vec4(col, 1.0);
}
`;
function createMatrixAtlas(gl: WebGLRenderingContext): WebGLTexture | null {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const ctx = c.getContext('2d'); if (!ctx) return null;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 22px Consolas, "Courier New", monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZアイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン<>{}[]=/+*;:?$#@%&';
  for (let i = 0; i < 128; i++) ctx.fillText(chars[i % chars.length], (i % 16) * 32 + 16, Math.floor(i / 16) * 32 + 17);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '').trim();
  if (h.length >= 6) return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
  return [0.486, 0.227, 0.929];
}

export function ThemeCanvas({ preset, accent, speed = 1 }: { preset: string; accent: string; anim?: string; speed?: number; density?: number; opacity?: number; customColor?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cvs = ref.current; if (!cvs) return;
    const gl = cvs.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'low-power' }); if (!gl) return;
    gl.getExtension('OES_standard_derivatives');
    const compile = (type: number, src: string) => { const sh = gl.createShader(type)!; gl.shaderSource(sh, src); gl.compileShader(sh); return sh; };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog); gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'a_pos'); gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const atlas = createMatrixAtlas(gl);
    const uRes = gl.getUniformLocation(prog, 'u_res'), uTime = gl.getUniformLocation(prog, 'u_time');
    const uAcc = gl.getUniformLocation(prog, 'u_accent'), uMode = gl.getUniformLocation(prog, 'u_mode'), uAtlas = gl.getUniformLocation(prog, 'u_atlas');
    const mode = ({ matrix: 2, aurora: 4, eclipse: 5, cybergrid: 6, nebula: 7 } as Record<string, number>)[preset] ?? 0;
    const [r, g, b] = hexToRgb(accent || '#7c3aed');
    gl.activeTexture(gl.TEXTURE0);
    if (atlas) gl.bindTexture(gl.TEXTURE_2D, atlas);
    gl.uniform1i(uAtlas, 0);
    gl.uniform3f(uAcc, r, g, b);
    gl.uniform1i(uMode, mode);

    const resize = () => {
      if (!cvs) return;
      cvs.width = window.innerWidth;
      cvs.height = window.innerHeight;
      gl.viewport(0, 0, cvs.width, cvs.height);
      gl.uniform2f(uRes, cvs.width, cvs.height);
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0, last = performance.now(), t = 0, paused = false;
    const isCoveredByWebTab = () => document.body.dataset.webActive === '1';
    const frame = (now: number) => {
      if (document.hidden || isCoveredByWebTab()) { paused = true; raf = 0; return; }
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt * (speed || 1);
      gl.uniform1f(uTime, t);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };
    const wake = () => {
      if (!raf && !document.hidden && !isCoveredByWebTab()) {
        paused = false;
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('enzli-tab-mode', wake);
    const mo = new MutationObserver(wake);
    mo.observe(document.body, { attributes: true, attributeFilter: ['data-web-active'] });
    wake();

    return () => {
      if (raf) cancelAnimationFrame(raf);
      mo.disconnect();
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('enzli-tab-mode', wake);
      window.removeEventListener('resize', resize);
      gl.deleteTexture(atlas);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    };
  }, [preset, accent, speed]);
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 w-full h-full z-0" />;
}