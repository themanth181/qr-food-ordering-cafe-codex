import { errorResponse, jsonResponse, methodNotAllowed } from '../src/http.mjs';
import { updateOrder } from '../src/service.mjs';

export default {
  async fetch(request) {
    if (request.method !== 'PATCH') return methodNotAllowed(['PATCH']);
    const url = new URL(request.url);
    try {
      const order = await updateOrder(Number(url.searchParams.get('id')), url.searchParams.get('action'));
      return jsonResponse({ order });
    } catch (error) { return errorResponse(error); }
  },
};
