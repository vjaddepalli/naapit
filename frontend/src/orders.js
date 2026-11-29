import { api } from './api.js';
let scope = 'signed-out';
export function setDraftScope(accountId, shopId) { scope = accountId + '.' + shopId; }
export const storageKey = (key) => 'naapit.' + scope + '.' + key;
export function clearLocalWork() {
  for (const key of Object.keys(sessionStorage)) if (key.startsWith('naapit.' + scope + '.')) sessionStorage.removeItem(key);
}

import { newDraftId } from '../../shared/id.js';
export { newDraftId };

export function sampleDraft(now = new Date(), id = newDraftId()) {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const part = (type) => Number(today.find((entry) => entry.type === type).value);
  const tomorrow = new Date(Date.UTC(part('year'), part('month') - 1, part('day') + 1));
  return {
    id, customer: 'లక్ష్మి', garment: 'బ్లౌజ్',
    phone: '9000000000', bust: '34', waist: '28', shoulder: '14', length: '15',
    advance: '300', quotedPrice: '1200',
    deliveryDate: tomorrow.toISOString().slice(0, 10),
  };
}

export const measurements = [
  ['bust', 'ఛాతీ చుట్టుకొలత'], ['waist', 'నడుము చుట్టుకొలత'],
  ['shoulder', 'భుజం వెడల్పు'], ['length', 'బ్లౌజ్ పొడవు'],
];

export const dateLabel = (value) => new Intl.DateTimeFormat('te-IN', {
  dateStyle: 'long', timeZone: 'UTC',
}).format(new Date(value + 'T00:00:00Z'));

export const rupees = (value) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 2,
}).format(value);

export function groupDeliveries(orders) {
  const byDate = new Map();
  for (const order of [...orders].sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate))) {
    if (!byDate.has(order.deliveryDate)) byDate.set(order.deliveryDate, []);
    byDate.get(order.deliveryDate).push(order);
  }
  return byDate;
}

export function readDraft() {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey('draft')) || 'null');
    return value?.draft?.id ? value : null;
  } catch { return null; }
}

export function writeDraft(draft) {
  if (draft) sessionStorage.setItem(storageKey('draft'), JSON.stringify(draft));
  else sessionStorage.removeItem(storageKey('draft'));
}

export async function requestOrders(options, path = '') {
  return api('/orders' + path, options);
}

export function confirmOrder(draft, confirmed) {
  if (!confirmed) throw new Error('Confirmation required');
  return requestOrders({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...draft, quotedPrice: draft.quotedPrice === '' ? null : draft.quotedPrice, confirmed }),
  });
}

export const statuses = {
  RECEIVED: 'తీసుకున్నాం', IN_PROGRESS: 'కుడుతున్నాం', READY: 'సిద్ధంగా ఉంది',
  DELIVERED: 'అందించాం', CANCELLED: 'రద్దయింది',
};
export const nextStatus = { RECEIVED: 'IN_PROGRESS', IN_PROGRESS: 'READY', READY: 'DELIVERED' };
export const activeOrder = (order) => !['DELIVERED', 'CANCELLED'].includes(order.status);
export function indiaToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  return ['year', 'month', 'day'].map((type) => parts.find((p) => p.type === type).value).join('-');
}
export function todayGroups(orders, now = new Date()) {
  const today = indiaToday(now);
  const active = [...orders].filter(activeOrder).sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate));
  return [
    ['గడువు దాటినవి', active.filter((o) => o.deliveryDate < today)],
    ['ఈ రోజు ఇవ్వాల్సినవి', active.filter((o) => o.deliveryDate === today)],
    ['రాబోయేవి', active.filter((o) => o.deliveryDate > today)],
  ];
}
export function blankDraft() {
  return { id: newDraftId(), customer: '', garment: 'బ్లౌజ్', bust: '', waist: '',
    shoulder: '', length: '', advance: '', quotedPrice: '', phone: '', notes: '', deliveryDate: '' };
}
export function editOrder(order) {
  const { version, customer, phone, bust, waist, shoulder, length, notes, quotedPrice, deliveryDate } = order;
  return requestOrders({ method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ version, customer, phone, bust, waist, shoulder, length, notes,
      quotedPrice: quotedPrice === '' ? null : quotedPrice, deliveryDate }) }, '/' + order.id);
}
export function changeStatus(order, status) {
  return requestOrders({ method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ version: order.version, status }) }, '/' + order.id + '/status');
}
export function balance(order) {
  if (order.quotedPrice == null || order.quotedPrice === '') return null;
  return (Math.round(Number(order.quotedPrice) * 100) - Math.round(Number(order.totalPaid ?? order.advance) * 100)) / 100;
}

