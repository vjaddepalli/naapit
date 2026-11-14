import { signedInClient, editBody } from './api-client.mjs';
import assert from 'node:assert/strict';
import { sampleDraft, todayGroups } from '../frontend/src/orders.js';

const client = await signedInClient();
async function request(path = '', body, method = 'GET', expected = 200) {
  const response = await client.raw('/orders' + path, { method, headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body) });
  assert.equal(response.status, expected, await response.clone().text());
  return response.json();
}
// Only this script's explicitly fictional order is changed. Existing customer rows are never edited.
let order = await request('', { ...sampleDraft(), customer: 'M1 fictional lifecycle check',
  quotedPrice: '1200.00', advance: '500.00', confirmed: true }, 'POST');
order = await request('/' + order.id);
assert.equal(order.status, 'RECEIVED');
const original = editBody(order);
const edit = { ...editBody(order), deliveryDate: '2031-06-19', notes: 'Fictional reschedule test' };
order = await request('/' + order.id, edit, 'PUT');
assert.equal(order.deliveryDate, edit.deliveryDate);
assert.deepEqual(await request('/' + order.id, edit, 'PUT'), order);
await request('/' + order.id, { ...original, deliveryDate: '2032-01-01' }, 'PUT', 409);
await request('/' + order.id + '/status', { version: order.version, status: 'DELIVERED' }, 'POST', 400);
for (const status of ['IN_PROGRESS', 'READY', 'DELIVERED']) {
  const body = { version: order.version, status };
  const replies = await Promise.all([request('/' + order.id + '/status', body, 'POST'), request('/' + order.id + '/status', body, 'POST')]);
  assert.deepEqual(replies[0], replies[1]); order = replies[0]; assert.equal(order.status, status);
}
assert.equal(Number(order.quotedPrice) - Number(order.advance), 700);
await request('/' + order.id + '/status', { version: order.version, status: 'READY' }, 'POST', 400);
const history = await request();
assert.ok(history.some((o) => o.id === order.id && o.status === 'DELIVERED'));
assert.ok(todayGroups(history).every(([, items]) => !items.some((o) => o.id === order.id)));
console.log('PASS: saved order reopened, rescheduled, progressed to Ready and Delivered; retries safe; stale edits rejected; ₹700 still due; history retained.');

