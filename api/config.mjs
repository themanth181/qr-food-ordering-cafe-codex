import { errorResponse, getBaseUrl, jsonResponse, methodNotAllowed } from '../src/http.mjs';
import { isBrowserDemo } from '../src/database.mjs';

export default {
  async fetch(request) {
    if (request.method !== 'GET') return methodNotAllowed(['GET']);
    try { return jsonResponse({ baseUrl: getBaseUrl(request), demoMode: isBrowserDemo() }); }
    catch (error) { return errorResponse(error); }
  },
};
