// Cloudflare Pages Function: /api/story-image?url=https://...
// Entrega desde el propio dominio la foto de un show alojada en otra web (por ejemplo, una ticketera),
// para que el navegador permita usarla al armar la historia de Instagram. No guarda nada en Firebase.
// Solo entrega imágenes, hasta 8 MB, y las deja en caché un día.

const MAX_BYTES = 8 * 1024 * 1024;
const CACHE_SECONDS = 86400;
const MAX_REDIRECTS = 3;
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

function fail(status, message) {
  return new Response(message, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });
}

// Solo direcciones web públicas con nombre de dominio (nada de IPs ni nombres internos)
function publicUrl(value, base) {
  try {
    const url = new URL(value, base);
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password || url.port) return null;
    if (!host.includes('.') || host.startsWith('[') || /^[\d.]+$/.test(host)) return null;
    if (/(^|\.)(localhost|local|internal)$/.test(host)) return null;
    return url;
  } catch (e) {
    return null;
  }
}

// Lee la respuesta cortando apenas supera el máximo, aunque la web de origen no informe el tamaño
async function readLimited(response) {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return new Blob(chunks);
}

export async function onRequestGet(context) {
  const { request } = context;

  // Evita que otras webs usen esta función como intermediario
  const site = request.headers.get('Sec-Fetch-Site');
  if (site && site !== 'same-origin') return fail(403, 'No permitido');

  let target = publicUrl(new URL(request.url).searchParams.get('url') || '');
  if (!target) return fail(400, 'Dirección de imagen no válida');

  const cache = caches.default;
  const keyUrl = new URL('/api/story-image', request.url);
  keyUrl.searchParams.set('url', target.toString());
  const cacheKey = new Request(keyUrl.toString());
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  try {
    let res;
    for (let i = 0; ; i++) {
      res = await fetch(target.toString(), {
        redirect: 'manual',
        headers: { Accept: TYPES.join(','), 'User-Agent': 'Mozilla/5.0 (compatible; MdqShow/1.0; +https://www.mdqshow.com.ar)' },
      });
      if (res.status < 300 || res.status >= 400) break;
      target = publicUrl(res.headers.get('Location') || '', target);
      if (!target || i >= MAX_REDIRECTS) return fail(502, 'Redirección no válida');
    }
    if (!res.ok) return fail(502, 'La web de origen no entregó la imagen');

    const type = (res.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
    if (!TYPES.includes(type)) return fail(415, 'El link no es una imagen');

    const body = await readLimited(res);
    if (!body) return fail(413, 'La imagen es demasiado grande');

    const response = new Response(body, {
      headers: {
        'Content-Type': type,
        'Cache-Control': `public, max-age=${CACHE_SECONDS}`,
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex',
      },
    });
    context.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  } catch (e) {
    return fail(502, 'No se pudo traer la imagen');
  }
}
