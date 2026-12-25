import { errorResponse, jsonResponse, methodNotAllowed } from '../src/http.mjs';
import { getMenu } from '../src/service.mjs';

export default {
  async fetch(request) {
    if (request.method !== 'GET') return methodNotAllowed(['GET']);
    try { return jsonResponse(await getMenu()); }
    catch (error) { return errorResponse(error); }
  },
};
