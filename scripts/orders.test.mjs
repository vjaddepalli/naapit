import test from 'node:test';
import assert from 'node:assert/strict';
import { transcriptDraft } from '../frontend/src/transcript.js';
import { indiaToday, todayGroups, groupDeliveries, balance, confirmOrder, blankDraft } from '../frontend/src/orders.js';
import { validate } from '../mobile/src/domain.mjs';

test('known Telugu dictation stays editable and preserves original input', () => {
  const input = 'పేరు లక్ష్మి, ఫోన్ నంబర్ 9876543210, ఛాతీ 34, నడుము 28, భుజం 14, పొడవు 15, అడ్వాన్స్ 300, మొత్తం 1200, ఇచ్చే తేదీ 22/11/2026.';
  const draft = transcriptDraft(input);
  assert.equal(draft.customer, 'లక్ష్మి');
  assert.deepEqual([draft.phone, draft.bust, draft.waist, draft.shoulder, draft.length, draft.advance, draft.quotedPrice],
    ['9876543210', '34', '28', '14', '15', '300', '1200']);
  assert.equal(draft.deliveryDate, '2026-11-22');
  assert.equal(draft.transcript, input);
  assert.throws(() => confirmOrder(draft, false), /Confirmation/);
  assert.equal(blankDraft().advance, '');
});

test('English, Roman Telugu and ambiguous values preserve parser behaviour', () => {
  const draft = transcriptDraft('Name Anitha, phone number +91 98765 43210, chest 36.5, waist 30, shoulder 15, length 17, advance 550, total price 1,200, delivery date 22/11/2026.');
  assert.equal(draft.customer, 'Anitha'); assert.equal(draft.bust, '36.5');
  assert.equal(draft.phone, '+91 98765 43210');
  assert.equal(draft.quotedPrice, '1200');
  assert.equal(draft.deliveryDate, '2026-11-22');
  assert.equal(transcriptDraft('Peru Anita Jati thirty-three').bust, '33');
  const ambiguous = transcriptDraft('Peru Anita Jati numpemodu');
  assert.equal(ambiguous.customer, 'Anita'); assert.equal(ambiguous.bust, '');
  assert.equal(transcriptDraft('పేరు లక్ష్మి. ఛాతీ ౩౪').bust, '34');
  assert.equal(transcriptDraft('name Anita chest 33 chest 35').bust, '');
});

test('Telugu spoken phone digits and motham are extracted; repeated values stay blank', () => {
  const draft = transcriptDraft(
    'పేరు సీత, ఫోన్ నంబర్ తొమ్మిది ఎనిమిది ఏడు ఆరు ఐదు నాలుగు మూడు రెండు ఒకటి సున్నా, మొత్తం ధర 900.',
  );
  assert.equal(draft.phone, '9876543210');
  assert.equal(draft.quotedPrice, '900');
  assert.equal(transcriptDraft('Name Sita, phone number 9876543210, motham 1200').quotedPrice, '1200');

  const ambiguous = transcriptDraft(
    'Name Sita, phone number 9876543210, phone 9000000000, total 900, motham 1000.',
  );
  assert.equal(ambiguous.phone, '');
  assert.equal(ambiguous.quotedPrice, '');
});

test('conversational Telugu leaves an unlabelled measurement and year unspecified', () => {
  const draft = transcriptDraft('లక్ష్మీ గారికి చాతి 42 నడుము 28 అడ్వాన్స్ 300 ఇచ్చారు 12 వచ్చింది పొడవు 14 వచ్చింది మనం జనవరి ఐదో తారీకు ఇవ్వాలి');
  assert.deepEqual([draft.customer, draft.bust, draft.waist, draft.shoulder, draft.length, draft.advance, draft.deliveryDate],
    ['లక్ష్మీ', '42', '28', '', '14', '300', '']);
  assert.equal(transcriptDraft('బొజ్యం 12').shoulder, '12');
  assert.equal(transcriptDraft('బుజం 12 భుజం 14').shoulder, '');
});

test('India midnight groups correctly, sorts due dates, retains completed history', () => {
  const before = new Date('2026-11-10T18:29:59Z');
  const midnight = new Date('2026-11-10T18:30:00Z');
  assert.equal(indiaToday(before), '2026-11-10'); assert.equal(indiaToday(midnight), '2026-11-11');
  const orders = [
    { id: 'later', deliveryDate: '2026-11-14', status: 'RECEIVED' },
    { id: 'done', deliveryDate: '2026-11-09', status: 'DELIVERED' },
    { id: 'due', deliveryDate: '2026-11-11', status: 'READY' },
    { id: 'cancelled', deliveryDate: '2026-11-08', status: 'CANCELLED' },
    { id: 'late', deliveryDate: '2026-11-10', status: 'IN_PROGRESS' },
    { id: 'soon', deliveryDate: '2026-11-12', status: 'RECEIVED' },
  ];
  assert.deepEqual(todayGroups(orders, midnight).map(([, items]) => items.map((o) => o.id)), [['late'], ['due'], ['soon', 'later']]);
  assert.equal([...groupDeliveries(orders).values()].flat().length, 6);
});

test('legacy unknown quote remains unknown; delivery does not clear balance', () => {
  assert.equal(balance({ advance: 500, quotedPrice: null }), null);
  assert.equal(balance({ advance: '500.00', quotedPrice: '1200.00', status: 'DELIVERED' }), 700);
  assert.equal(balance({ advance: '0.20', quotedPrice: '0.30' }), 0.1);
});

test('new mobile orders require a valid phone number and total price', () => {
  const draft = {
    customer: 'Fictional customer',
    phone: '9876543210',
    bust: '34',
    waist: '28',
    shoulder: '14',
    length: '15',
    advance: '300',
    quotedPrice: '1200',
    deliveryDate: '2026-11-28',
  };
  assert.deepEqual(validate(draft), {});
  assert.equal(validate({ ...draft, phone: '' }).phone, true);
  assert.equal(validate({ ...draft, phone: '123456' }).phone, true);
  assert.equal(validate({ ...draft, quotedPrice: '' }).quotedPrice, true);
});
