import { signedInClient } from './api-client.mjs';
import assert from 'node:assert/strict';
import { groupDeliveries, sampleDraft } from '../frontend/src/orders.js';

const client = await signedInClient();
const sample = sampleDraft();
const edited = { ...sample, bust: '35.5', advance: '450', deliveryDate: '2030-05-18' };
const post = (body) => client.raw('/orders', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
async function list() {
  const response = await client.raw('/orders');
  assert.equal(response.status, 200);
  return response.json();
}

assert.equal((await post({ ...edited, confirmed: false })).status, 400);
assert.equal((await post({ ...edited, bust: '-2', confirmed: true })).status, 400);
assert.ok(!(await list()).some((order) => order.id === edited.id));

const replies = await Promise.all([
  post({ ...edited, confirmed: true }),
  post({ ...edited, confirmed: true }),
]);
const saved = await Promise.all(replies.map(async (reply) => {
  assert.equal(reply.status, 200, await reply.clone().text());
  return reply.json();
}));
assert.deepEqual(saved[0], saved[1]);
assert.equal(saved[0].id, edited.id);
assert.equal(Number(saved[0].bust), 35.5);
assert.equal(Number(saved[0].advance), 450);
assert.equal(saved[0].deliveryDate, edited.deliveryDate);

const retry = await post({ ...edited, advance: '900', confirmed: true });
assert.equal(retry.status, 200);
assert.deepEqual(await retry.json(), saved[0]);

const orders = (await list()).filter((order) => order.id === edited.id);
assert.deepEqual(orders, [saved[0]]);
assert.deepEqual(groupDeliveries(orders).get(edited.deliveryDate), orders);
console.log('PASS: confirmation required, edits saved, duplicate requests return one order under its delivery date.');

