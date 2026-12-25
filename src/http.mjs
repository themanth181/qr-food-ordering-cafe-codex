import { ServiceError } from './service.mjs';

export const jsonResponse = (data, status = 200) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'no-store' },
});

export const methodNotAllowed = methods => new Response(JSON.stringify({ error: 'Method not allowed.' }), {
  status: 405,
  headers: { Allow: methods.join(', '), 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' },
});

export async function readJson(request) {
  const text = await request.text();
  if (text.length > 32_000) throw new ServiceError(413, 'Request is too large.');
  try { return JSON.parse(text || '{}'); }
  catch { throw new ServiceError(400, 'Request body must be valid JSON.'); }
}

export function errorResponse(error) {
  if (error instanceof ServiceError) return jsonResponse({ error: error.message }, error.status);
  console.error(error);
  return jsonResponse({ error: 'The café server hit a snag.' }, 500);
}

export function getBaseUrl(request) {
  const configured = process.env.SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  return new URL(request.url).origin;
}
