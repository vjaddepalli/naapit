import { newDraftId } from './id.js';

const smallNumbers = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const tens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const romanThirtyThree = 'muppai[ -]*moodu|muppai[ -]*mudu|ముప్పై\\s*మూడు';
const numberWords = [romanThirtyThree, ...smallNumbers, ...tens, 'numpemodu'].join('|');
const phoneDigitWords = new Map([
  ['zero', '0'], ['oh', '0'], ['one', '1'], ['two', '2'], ['three', '3'],
  ['four', '4'], ['five', '5'], ['six', '6'], ['seven', '7'], ['eight', '8'],
  ['nine', '9'], ['సున్నా', '0'], ['శూన్యం', '0'], ['ఒకటి', '1'], ['రెండు', '2'],
  ['మూడు', '3'], ['నాలుగు', '4'], ['ఐదు', '5'], ['ఆరు', '6'], ['ఏడు', '7'],
  ['ఎనిమిది', '8'], ['తొమ్మిది', '9'], ['sunnam', '0'], ['okati', '1'],
  ['rendu', '2'], ['moodu', '3'], ['naalugu', '4'], ['aidu', '5'],
  ['aaru', '6'], ['edu', '7'], ['enimidi', '8'], ['tommidi', '9'],
]);

const fields = {
  customer: 'కస్టమర్ పేరు|పేరు|కస్టమర్|customer name|customer|name|peru|peeru',
  phone: 'ఫోన్ నంబర్|ఫోన్ నెంబర్|ఫోన్ నెంబరు|మొబైల్ నంబర్|మొబైల్ నెంబర్|సెల్ నంబర్|సెల్ ఫోన్|phone number|mobile number|contact number|ఫోన్|మొబైల్|phone|mobile|contact',
  bust: `ఛాతీ చుట్టుకొలత|ఛాతీ|చాతీ|చాతి|ఛాతి|బస్ట్|bust|chest|chathi|chaathi|chati|chaati|(?:jathi|jati|jaathi|jaati|జాతి)(?=\\s*(?:is\\b\\s*)?[:=]?\\s*(?:\\d|(?:${numberWords})(?![\\p{L}\\p{M}])))`,
  waist: 'నడుము చుట్టుకొలత|నడుము|waist|nadumu',
  shoulder: 'భుజం వెడల్పు|భుజం|బుజం|బొజ్యం|shoulders?|bhujam|bujam',
  length: 'బ్లౌజ్ పొడవు|పొడవు|blouse length|length|podavu|podugu',
  advance: 'అడ్వాన్స్|అడ్వాన్సు|advance(?: paid)?|advaansu',
  quotedPrice: 'మొత్తం ధర|మొత్తం|మోతం|మొతం|motham|mottham|mottam|total price|quoted price|total|price|quote',
  deliveryDate: 'ఇచ్చే తేదీ|డెలివరీ తేదీ|తేదీ|delivery date|due date|date|tedhi|tedi',
};

const labels = Object.entries(fields).map(([key, aliases]) => `(?<${key}>${aliases})`).join('|');
const fieldLabel = new RegExp(`(?<![\\p{L}\\p{M}])(?:${labels})(?![\\p{L}\\p{M}])`, 'giu');
const groupedAmount = /^(?:\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d+)?$/u;

function deliveryDate(value) {
  const iso = value.match(/^(\d{4}-\d{2}-\d{2})(?![\d/-])/u);
  const indian = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?![\d/-])/u);
  if (!iso && !indian) return '';
  const date = iso ? iso[1] : [indian[3], indian[2].padStart(2, '0'), indian[1].padStart(2, '0')].join('-');
  const parsed = new Date(date + 'T00:00:00Z');
  return Number(date.slice(0, 4)) >= 1000
    && !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date ? date : '';
}

function spokenMeasurement(value) {
  const phrase = value.replace(/\s*(?:inches|inch|అంగుళాలు)\s*[.,;]?$/iu, '')
    .replace(/[.,;]+$/u, '').trim().toLowerCase();
  if (new RegExp(`^(?:${romanThirtyThree})$`, 'u').test(phrase)) return '33';
  const small = smallNumbers.indexOf(phrase);
  if (small >= 0) return String(small);
  const [first, second, ...rest] = phrase.split(/[\s-]+/u);
  const ten = tens.indexOf(first);
  const unit = second ? smallNumbers.indexOf(second) : 0;
  return ten >= 0 && unit >= 0 && unit <= 9 && !rest.length ? String((ten + 2) * 10 + unit) : '';
}

function fieldValue(key, value) {
  if (key !== 'customer') value = value.replace(/^(?:వచ్చేసి|వచ్చేసరికి|ఉంది|is|అయితే)\s*[:=]?\s*/iu, '');
  if (key === 'customer') {
    const name = value.split(/[,;.!\r\n]/u)[0].trim();
    return /\d/u.test(name) ? '' : name;
  }
  if (key === 'phone') return phoneValue(value);
  if (key === 'deliveryDate') return deliveryDate(value);

  if (key === 'advance' || key === 'quotedPrice') {
    const amount = value.match(/^(?:₹|rs\.?|inr|rupees?)?\s*(\d+(?:,\d+)*(?:\.\d+)?)(?![\d.,]\d)/iu)?.[1] ?? '';
    return amount.includes(',') && !groupedAmount.test(amount) ? '' : amount.replaceAll(',', '');
  }

  return value.match(/^\d+(?:\.\d+)?(?![\d./-]|,\d)/u)?.[0]
    ?? value.match(/^\d+(?:\.\d+)?(?=\.(?:\s|$))/u)?.[0]
    ?? spokenMeasurement(value);
}

function phoneValue(value) {
  let phrase = value.trim().replace(/^(?:number|నంబర్|నెంబరు|నంబరు)\s*[:=]?\s*/iu, '');
  const spokenPlus = /^(?:plus|ప్లస్)\s+/iu.test(phrase);
  if (spokenPlus) phrase = phrase.replace(/^(?:plus|ప్లస్)\s+/iu, '');
  phrase = phrase.replace(/[\s,;.-]+$/u, '');

  const numeric = phrase.match(/^\+?\s*\d[\d (),-]*/u)?.[0]?.trim() ?? '';
  const numericDigits = numeric.replace(/\D/gu, '');
  if (numericDigits.length >= 7 && numericDigits.length <= 15) {
    return (spokenPlus && !numeric.startsWith('+') ? '+' : '')
      + numeric.replace(/,/gu, ' ').replace(/^\+\s*/u, '+').replace(/\s+/gu, ' ').trim();
  }

  const digits = phrase.toLowerCase().split(/[\s,;.-]+/u)
    .map((word) => phoneDigitWords.get(word));
  if (digits.length >= 7 && digits.length <= 15 && digits.every(Boolean)) {
    return (spokenPlus ? '+' : '') + digits.join('');
  }
  return '';
}

export function transcriptDraft(transcript, id = newDraftId()) {
  const text = transcript.normalize('NFC')
    .replace(/[౦-౯]/gu, (digit) => String(digit.codePointAt(0) - 0x0C66));
  const draft = { id, garment: 'బ్లౌజ్', transcript };
  for (const key of Object.keys(fields)) draft[key] = '';

  const matches = [...text.matchAll(fieldLabel)];
  const seen = new Set();
  matches.forEach((match, index) => {
    const key = Object.keys(match.groups).find((group) => match.groups[group] !== undefined);
    const value = text.slice(match.index + match[0].length, matches[index + 1]?.index)
      .trim().replace(/^(?:is\b\s*)?[:=]?\s*/iu, '');
    draft[key] = seen.has(key) ? '' : fieldValue(key, value);
    seen.add(key);
  });
  // An honorific immediately following one word gives a conservative name candidate.
  if (!draft.customer) {
    const names = [...text.matchAll(/(?:^|[\s,;])([\p{L}\p{M}]+)\s*గార(?:ికి|ు|ి|ితో)/gu)];
    if (names.length === 1) draft.customer = names[0][1];
  }
  return draft;
}


