import { errorResponse, getBaseUrl, jsonResponse, methodNotAllowed } from '../src/http.mjs';

export default {
  async fetch(request) {
    if (request.method !== 'GET') return methodNotAllowed(['GET']);
    try { return jsonResponse({ baseUrl: getBaseUrl(request) }); }
    catch (error) { return errorResponse(error); }
  },
};
