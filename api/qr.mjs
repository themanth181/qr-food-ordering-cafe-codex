import { makeQrSvg } from '../src/qr.mjs';
import { errorResponse, getBaseUrl, jsonResponse, methodNotAllowed } from '../src/http.mjs';

export default {
  async fetch(request) {
    if (request.method !== 'GET') return methodNotAllowed(['GET']);
    const url = new URL(request.url);
    const tableId = Number(url.searchParams.get('table'));
    if (!Number.isInteger(tableId) || tableId < 1 || tableId > 6) return jsonResponse({ error: 'Table must be between 1 and 6.' }, 400);
    try {
      const svg = makeQrSvg(`${getBaseUrl(request)}/table/${tableId}`, tableId);
      const download = url.searchParams.get('download') === '1';
      return new Response(svg, {
        headers: {
          'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-store',
          ...(download ? { 'Content-Disposition': `attachment; filename="morrow-cafe-table-${tableId}.svg"` } : {}),
        },
      });
    } catch (error) { return errorResponse(error); }
  },
};
