import { InputError } from './validation.js';

export class PayloadTooLarge extends InputError {}

export async function readJson(request) {
  // The Next adapter supplies a stream, but callers/tests may provide an object.
  if (request.body && typeof request.body === 'object') return request.body;
  let raw = '';
  for await (const chunk of request) {
    raw += chunk;
    if (Buffer.byteLength(raw) > 1048576) throw new PayloadTooLarge('Submission is too large.');
  }
  try { return JSON.parse(raw); }
  catch { throw new InputError('Invalid JSON.'); }
}
