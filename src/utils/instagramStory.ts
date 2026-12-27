/**
 * Arma la imagen vertical (1080 x 1920) para una historia de Instagram a partir de los datos de un show.
 * Todo se dibuja en el navegador (canvas): no usa la API de Instagram, no guarda nada en Firebase
 * y no gasta cuota. El resultado es un JPEG listo para compartir o descargar.
 */

export interface StoryShowData {
  band: string;
  tourName?: string;
  genre?: string;
  venue?: string;
  venueAddress?: string;
  dates: string[]; // YYYY-MM-DD
  time?: string;
  image?: string; // foto subida (data:...), ruta de la web o link de una ticketera
  imageFocusX?: number; // encuadre de la foto, igual que en la tarjeta de la web (0 a 100)
  imageFocusY?: number;
  imageZoom?: number; // 1 a 3
}

export interface StoryResult {
  blob: Blob;
  /** false si la foto no se pudo usar (por ejemplo, la ticketera no permite copiarla): la historia sale con el faro de fondo */
  usedPhoto: boolean;
}

const W = 1080;
const H = 1920;
const MARGIN = 72;
const CONTENT_W = W - MARGIN * 2;
// Instagram tapa arriba (nombre de la cuenta) y abajo (barra de respuesta): el contenido va en el medio
const SAFE_BOTTOM = 1720;
const SAFE_TOP = 250;
const MIN_TOP = 380; // dónde empieza como muy arriba el bloque de texto

const BG = '#070b16';
const ROSE = '#f43f5e';
const ORANGE = '#fb923c';
const FONT = '"Plus Jakarta Sans", "Inter", "Segoe UI", Helvetica, Arial, sans-serif';
// El mismo faro del encabezado de la web (components/MdqBrandIcon.tsx), quieto
const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="520" viewBox="0 0 52 52" fill="none"><defs>  <linearGradient id="whiteBeaconBeam" x1="0%" y1="50%" x2="100%" y2="50%"> <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95" /> <stop offset="35%" stop-color="#f8fafc" stop-opacity="0.65" /> <stop offset="70%" stop-color="#94a3b8" stop-opacity="0.2" /> <stop offset="100%" stop-color="#ffffff" stop-opacity="0" /> </linearGradient>   <radialGradient id="pureWhiteGlow" cx="50%" cy="50%" r="50%"> <stop offset="0%" stop-color="#ffffff" stop-opacity="1" /> <stop offset="40%" stop-color="#e2e8f0" stop-opacity="0.6" /> <stop offset="80%" stop-color="#38bdf8" stop-opacity="0.15" /> <stop offset="100%" stop-color="#0e1117" stop-opacity="0" /> </radialGradient> </defs>   <circle cx="26" cy="13" r="16" fill="url(#pureWhiteGlow)" opacity="0.75" />   <g> <polygon points="26,12  54,2  54,24  26,14" fill="url(#whiteBeaconBeam)" /> </g>    <path d="M12 47 Q 19 44 26 47 T 40 47" stroke="#0284c7" stroke-width="2.2" stroke-linecap="round" opacity="0.8" /> <path d="M15 50 Q 20 48 26 50 T 37 50" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round" opacity="0.6" />   <rect x="17" y="44" width="18" height="3.5" rx="1.5" fill="#334155" stroke="#1e293b" stroke-width="0.8" />   <path d="M23 16L19 44H33L29 16H23Z" fill="#e11d48" />   <path d="M22.2 22L21.4 27.5H30.6L29.8 22H22.2Z" fill="#ffffff" /> <path d="M20.6 33.5L19.8 39H32.2L31.4 33.5H20.6Z" fill="#ffffff" />   <rect x="21" y="15" width="10" height="2" rx="0.8" fill="#1e293b" stroke="#f43f5e" stroke-width="0.6" /> <rect x="22.5" y="9" width="7" height="6.5" rx="1.5" fill="#0f172a" stroke="#cbd5e1" stroke-width="1" /> <rect x="23.5" y="10" width="5" height="4.5" rx="0.8" fill="#f8fafc" opacity="0.9" />   <path d="M22 9 Q 26 3.5 30 9 Z" fill="#e11d48" /> <line x1="26" y1="3.5" x2="26" y2="1.5" stroke="#cbd5e1" stroke-width="1" /> <circle cx="26" cy="1.2" r="0.9" fill="#f8fafc" />   <g> <circle cx="26" cy="12.2" r="3.2" fill="#ffffff" /> <line x1="22" y1="12.2" x2="30" y2="12.2" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" /> <line x1="26" y1="8.2" x2="26" y2="16.2" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" /> </g> </svg>`;
const LOGO_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(LOGO_SVG)}`;
const SITE_TEXT = 'Mdqshow';

const DAYS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
const MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

// ---------------------------------------------------------------------------------------------
// Fechas
// ---------------------------------------------------------------------------------------------

function parseDate(value: string): Date | null {
  const parts = (value || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n) || n <= 0)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function buildDateLabel(dates: string[]): string {
  const list = (dates || [])
    .slice()
    .sort()
    .map(parseDate)
    .filter((d): d is Date => d !== null);
  if (list.length === 0) return 'FECHA A CONFIRMAR';

  const short = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  if (list.length === 1) {
    const d = list[0];
    return `${DAYS[d.getDay()]} ${short(d)}`;
  }
  if (list.length > 3) {
    return `${short(list[0])} + ${list.length - 1} FECHAS`;
  }
  const sameMonth = list.every((d) => d.getMonth() === list[0].getMonth() && d.getFullYear() === list[0].getFullYear());
  if (sameMonth) {
    return `${list.map((d) => d.getDate()).join(' · ')} ${MONTHS[list[0].getMonth()]}`;
  }
  return list.map(short).join(' · ');
}

// ---------------------------------------------------------------------------------------------
// Imágenes
// ---------------------------------------------------------------------------------------------

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous'; // sin esto, una foto de otra web "mancha" el canvas y no se puede exportar
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function loadFirst(sources: string[]): Promise<HTMLImageElement | null> {
  for (const src of sources) {
    const img = await loadImage(src);
    if (img) return img;
  }
  return null;
}

/**
 * Orden en que se intenta cargar la foto: directo y, si la web de origen no lo permite,
 * a través de /api/story-image (función de Cloudflare del propio sitio, que la entrega sin bloqueos).
 */
function photoSources(src: string): string[] {
  const clean = src.trim();
  if (/^https?:\/\//i.test(clean)) {
    return [clean, `/api/story-image?url=${encodeURIComponent(clean)}`];
  }
  return [clean];
}

async function ensureFonts(): Promise<void> {
  try {
    if (document.fonts && document.fonts.load) {
      await Promise.all([
        document.fonts.load(`800 80px ${FONT}`),
        document.fonts.load(`700 40px ${FONT}`),
        document.fonts.load(`500 30px ${FONT}`),
      ]);
    }
  } catch {
    // si la tipografía no carga, se usa una del sistema
  }
}

// ---------------------------------------------------------------------------------------------
// Texto
// ---------------------------------------------------------------------------------------------

function setFont(ctx: CanvasRenderingContext2D, weight: number, size: number) {
  ctx.font = `${weight} ${size}px ${FONT}`;
}

function setSpacing(ctx: CanvasRenderingContext2D, px: number) {
  (ctx as unknown as { letterSpacing?: string }).letterSpacing = `${px}px`;
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text.replace(/…$/, '');
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (!line || ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.length > 0 ? lines : [''];
}

/** Busca el tamaño de letra más grande con el que el texto entra en el ancho y en la cantidad de renglones. */
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  maxSize: number,
  minSize: number,
  maxWidth: number,
  maxLines: number
): { size: number; lines: string[] } {
  for (let size = maxSize; size >= minSize; size -= 4) {
    setFont(ctx, weight, size);
    const lines = wrapText(ctx, text, maxWidth);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (lines.length <= maxLines && widest <= maxWidth) return { size, lines };
  }
  setFont(ctx, weight, minSize);
  let lines = wrapText(ctx, text, maxWidth);
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    lines[maxLines - 1] = `${lines[maxLines - 1]}…`;
  }
  return { size: minSize, lines: lines.map((l) => ellipsize(ctx, l, maxWidth)) };
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------------------------------------------------------------------------------------------
// Foto con el mismo encuadre (posición + zoom) que se elige en el formulario
// ---------------------------------------------------------------------------------------------

function drawPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  boxW: number,
  boxH: number,
  focusX: number,
  focusY: number,
  zoom: number
) {
  const px = Math.min(100, Math.max(0, focusX)) / 100;
  const py = Math.min(100, Math.max(0, focusY)) / 100;
  const z = Math.min(3, Math.max(1, zoom));
  const scale = Math.max(boxW / img.width, boxH / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  const ox = (boxW - dw) * px;
  const oy = (boxH - dh) * py;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, boxW, boxH);
  ctx.clip();
  if (z > 1) {
    const cx = boxW * px;
    const cy = boxH * py;
    ctx.translate(cx, cy);
    ctx.scale(z, z);
    ctx.translate(-cx, -cy);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, ox, oy, dw, dh);
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Imagen de la historia
// ---------------------------------------------------------------------------------------------

export async function generateStoryImage(show: StoryShowData): Promise<StoryResult> {
  await ensureFonts();

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador no puede armar la imagen');

  const [photo, logo] = await Promise.all([
    show.image && show.image.trim() ? loadFirst(photoSources(show.image)) : Promise.resolve(null),
    loadFirst([LOGO_URL]),
  ]);

  // ---------- Medidas de cada bloque ----------
  const genre = (show.genre || '').trim();
  const showGenre = genre && genre !== 'Todos los géneros';
  const PILL_H = 64;
  const PILL_GAP = 30;

  const bandText = (show.band || '').trim().toUpperCase() || 'SHOW';

  const tourName = (show.tourName || '').trim();
  const tour = tourName ? fitText(ctx, tourName, 600, 46, 32, CONTENT_W, 2) : null;
  const tourLH = tour ? Math.round(tour.size * 1.25) : 0;
  const tourH = tour ? 18 + tour.lines.length * tourLH : 0;

  const GAP_1 = 44;
  const PANEL_H = 150;
  const PANEL_PAD = 44;
  const dateLabel = buildDateLabel(show.dates);
  const timeLabel = (show.time || '').trim().toUpperCase();
  setFont(ctx, 700, 56);
  const timeW = timeLabel ? ctx.measureText(timeLabel).width : 0;
  const dateMaxW = CONTENT_W - PANEL_PAD * 2 - (timeLabel ? timeW + 48 : 0);
  const dateFit = fitText(ctx, dateLabel, 800, 92, 40, dateMaxW, 1);

  const GAP_2 = 40;
  const venueName = (show.venue || '').trim();
  const venueFit = venueName ? fitText(ctx, venueName, 800, 54, 36, CONTENT_W - 32, 2) : null;
  const venueLH = venueFit ? Math.round(venueFit.size * 1.15) : 0;
  const address = (show.venueAddress || '').trim();
  const addressH = venueFit && address ? 46 : 0;
  const venueH = venueFit ? venueFit.lines.length * venueLH + addressH : 0;

  const GAP_3 = venueFit ? 52 : 0;
  const LOGO_D = 132;
  const FOOTER_H = LOGO_D;

  // El nombre de la banda usa el espacio que sobra: el más grande posible sin pasarse de la zona segura
  const fixedH =
    (showGenre ? PILL_H + PILL_GAP : 0) + tourH + GAP_1 + PANEL_H + (venueFit ? GAP_2 + venueH : 0) + GAP_3 + 56 + FOOTER_H;
  const bandBudget = SAFE_BOTTOM - MIN_TOP - fixedH;
  let band = fitText(ctx, bandText, 800, 60, 60, CONTENT_W, 3);
  let bandLH = Math.round(band.size * 0.98);
  for (let size = 88; size >= 60; size -= 4) {
    setFont(ctx, 800, size);
    const lines = wrapText(ctx, bandText, CONTENT_W);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const lh = Math.round(size * 0.98);
    if (lines.length <= 3 && widest <= CONTENT_W && lines.length * lh + Math.round(size * 0.12) <= bandBudget) {
      band = { size, lines };
      bandLH = lh;
      break;
    }
  }
  const bandH = band.lines.length * bandLH + Math.round(band.size * 0.12);

  const total = fixedH + bandH;
  const top = Math.max(MIN_TOP, SAFE_BOTTOM - total);
  const photoBottom = top + 240;

  // ---------- Fondo y foto ----------
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  if (photo) {
    drawPhoto(ctx, photo, W, photoBottom, show.imageFocusX ?? 50, show.imageFocusY ?? 50, show.imageZoom ?? 1);
  } else {
    // Sin foto: un brillo rosado y anaranjado de fondo (el faro igual aparece abajo, en el pie)
    const glow = ctx.createRadialGradient(W * 0.3, 360, 40, W * 0.3, 360, 980);
    glow.addColorStop(0, 'rgba(244,63,94,0.42)');
    glow.addColorStop(1, 'rgba(244,63,94,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, photoBottom);
    const glow2 = ctx.createRadialGradient(W * 0.95, 120, 20, W * 0.95, 120, 700);
    glow2.addColorStop(0, 'rgba(251,146,60,0.30)');
    glow2.addColorStop(1, 'rgba(251,146,60,0)');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, W, photoBottom);
  }

  // Degradado para que el texto se lea sobre la foto
  const fade = ctx.createLinearGradient(0, photoBottom - 540, 0, photoBottom);
  fade.addColorStop(0, 'rgba(7,11,22,0)');
  fade.addColorStop(0.35, 'rgba(7,11,22,0.80)');
  fade.addColorStop(0.6, 'rgba(7,11,22,0.98)');
  fade.addColorStop(1, BG);
  ctx.fillStyle = fade;
  ctx.fillRect(0, photoBottom - 540, W, 540);
  const vignette = ctx.createLinearGradient(0, 0, 0, 380);
  vignette.addColorStop(0, 'rgba(7,11,22,0.42)');
  vignette.addColorStop(1, 'rgba(7,11,22,0)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, 380);

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // ---------- Bloques de texto ----------
  let y = top;

  if (showGenre) {
    setFont(ctx, 700, 28);
    setSpacing(ctx, 2);
    const label = genre.toUpperCase();
    const pillW = ctx.measureText(label).width + 56;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundRectPath(ctx, (W - pillW) / 2, y, pillW, PILL_H, PILL_H / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, (W - pillW) / 2 + 28, y + 42);
    setSpacing(ctx, 0);
    y += PILL_H + PILL_GAP;
  }

  // Nombre de la banda
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#ffffff';
  setFont(ctx, 800, band.size);
  band.lines.forEach((line, i) => {
    ctx.textAlign = 'center';
    ctx.fillText(line, W / 2, y + Math.round(band.size * 0.8) + i * bandLH);
  });
  ctx.restore();
  y += bandH;

  if (tour) {
    y += 18;
    ctx.fillStyle = '#fbbf24';
    setFont(ctx, 600, tour.size);
    tour.lines.forEach((line, i) => {
      ctx.textAlign = 'center';
      ctx.fillText(line, W / 2, y + Math.round(tour.size * 0.85) + i * tourLH);
    });
    y += tour.lines.length * tourLH;
  }

  ctx.textAlign = 'left';

  y += GAP_1;

  // Panel de fecha y hora
  const panelGrad = ctx.createLinearGradient(MARGIN, y, MARGIN + CONTENT_W, y);
  panelGrad.addColorStop(0, ROSE);
  panelGrad.addColorStop(1, ORANGE);
  ctx.save();
  ctx.shadowColor = 'rgba(244,63,94,0.45)';
  ctx.shadowBlur = 40;
  ctx.fillStyle = panelGrad;
  roundRectPath(ctx, MARGIN, y, CONTENT_W, PANEL_H, 40);
  ctx.fill();
  ctx.restore();

  // Fecha y hora centradas en el panel, apoyadas en el mismo renglón
  const panelBaseline = y + PANEL_H / 2 + Math.round(dateFit.size * 0.36);
  ctx.fillStyle = '#ffffff';
  setFont(ctx, 800, dateFit.size);
  const dateW = ctx.measureText(dateFit.lines[0]).width;
  const dateX = (W - dateW - (timeLabel ? 48 + timeW : 0)) / 2;
  ctx.fillText(dateFit.lines[0], dateX, panelBaseline);
  if (timeLabel) {
    setFont(ctx, 700, 56);
    ctx.fillText(timeLabel, dateX + dateW + 48, panelBaseline);
  }
  y += PANEL_H;

  // Lugar
  if (venueFit) {
    y += GAP_2;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    setFont(ctx, 800, venueFit.size);
    venueFit.lines.forEach((line, i) => {
      ctx.fillText(line, W / 2, y + Math.round(venueFit.size * 0.85) + i * venueLH);
    });
    if (address) {
      ctx.fillStyle = '#94a3b8';
      setFont(ctx, 500, 36);
      ctx.fillText(ellipsize(ctx, address, CONTENT_W), W / 2, y + venueFit.lines.length * venueLH + 34);
    }
    ctx.textAlign = 'left';
    y += venueH;
  }

  // Pie: faro + web
  y += GAP_3 + 56;
  const footerY = y;
  setFont(ctx, 800, 64);
  const logoX = MARGIN; // el pie va a la izquierda
  if (logo) {
    // Mismo recuadro que en la web: fondo oscuro, degradado rosado y borde
    ctx.fillStyle = '#020617';
    roundRectPath(ctx, logoX, footerY, LOGO_D, LOGO_D, 40);
    ctx.fill();
    const tint = ctx.createLinearGradient(logoX, footerY + LOGO_D, logoX + LOGO_D, footerY);
    tint.addColorStop(0, 'rgba(225,29,72,0.25)');
    tint.addColorStop(0.5, 'rgba(244,63,94,0.10)');
    tint.addColorStop(1, 'rgba(245,158,11,0.20)');
    ctx.fillStyle = tint;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.drawImage(logo, logoX + 10, footerY + 10, LOGO_D - 20, LOGO_D - 20);
    ctx.restore();
    ctx.strokeStyle = 'rgba(244,63,94,0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  const textX = logoX + (logo ? LOGO_D + 32 : 0);
  ctx.fillStyle = '#ffffff';
  setFont(ctx, 800, 64);
  ctx.fillText(SITE_TEXT, textX, footerY + LOGO_D / 2 + 23);

  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo exportar la imagen'))), 'image/jpeg', 0.92);
  });

  return { blob, usedPhoto: Boolean(photo) };
}

// ---------------------------------------------------------------------------------------------
// Compartir / descargar
// ---------------------------------------------------------------------------------------------

export function storyFileName(band: string): string {
  const slug = (band || 'show')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `historia-${slug || 'show'}.jpg`;
}

/** true en celulares que permiten mandar la imagen directo a otra app (Instagram) desde el menú de compartir */
export function canShareFiles(): boolean {
  try {
    const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
    if (!nav.canShare || !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) return false;
    const probe = new File([new Blob(['x'], { type: 'image/jpeg' })], 'x.jpg', { type: 'image/jpeg' });
    return nav.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export async function shareStory(blob: Blob, fileName: string): Promise<'shared' | 'cancelled' | 'error'> {
  try {
    const file = new File([blob], fileName, { type: 'image/jpeg' });
    await navigator.share({ files: [file] });
    return 'shared';
  } catch (err) {
    if ((err as DOMException)?.name === 'AbortError') return 'cancelled';
    return 'error';
  }
}

export function downloadStory(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
