import { errorResponse, jsonResponse, methodNotAllowed, readJson } from '../src/http.mjs';
import { createOrder, listOrders } from '../src/service.mjs';

export default {
  async fetch(request) {
    try {
      if (request.method === 'GET') return jsonResponse({ orders: await listOrders() });
      if (request.method === 'POST') return jsonResponse({ order: await createOrder(await readJson(request)) }, 201);
      return methodNotAllowed(['GET', 'POST']);
    } catch (error) { return errorResponse(error); }
  },
};
