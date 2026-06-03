'use strict';

/**
 * Minimal cron expression parser.
 * Supports 5-field format: minute hour dom month dow
 * Features: *, numbers, * /n step, comma lists, hyphen ranges
 */

const FIELD_RANGES = [
  { name: 'minute',  min: 0, max: 59 },
  { name: 'hour',    min: 0, max: 23 },
  { name: 'dom',     min: 1, max: 31 },
  { name: 'month',   min: 1, max: 12 },
  { name: 'dow',     min: 0, max: 6  },  // 0=Sunday
];

/**
 * Parse a single cron field into a sorted array of matching integers.
 * @param {string} field
 * @param {{ min: number, max: number }} range
 * @returns {number[]}
 */
function parseField(field, range) {
  const { min, max } = range;
  const values = new Set();

  const parts = field.split(',');
  for (const part of parts) {
    const trimmed = part.trim();

    // */n  — step over full range
    if (trimmed.startsWith('*/')) {
      const step = parseInt(trimmed.slice(2), 10);
      if (isNaN(step) || step < 1) throw new Error(`Invalid step in "${field}"`);
      for (let v = min; v <= max; v += step) values.add(v);
      continue;
    }

    // *  — wildcard
    if (trimmed === '*') {
      for (let v = min; v <= max; v++) values.add(v);
      continue;
    }

    // range: a-b  or  a-b/n
    if (trimmed.includes('-')) {
      let [rangePart, stepStr] = trimmed.split('/');
      const step = stepStr ? parseInt(stepStr, 10) : 1;
      if (isNaN(step) || step < 1) throw new Error(`Invalid step in "${field}"`);
      const [aStr, bStr] = rangePart.split('-');
      const a = parseInt(aStr, 10);
      const b = parseInt(bStr, 10);
      if (isNaN(a) || isNaN(b)) throw new Error(`Invalid range in "${field}"`);
      const lo = Math.max(min, a);
      const hi = Math.min(max, b);
      if (lo > hi) throw new Error(`Range out of bounds in "${field}"`);
      for (let v = lo; v <= hi; v += step) values.add(v);
      continue;
    }

    // single number (may have /n step from full-range start)
    if (trimmed.includes('/')) {
      const [startStr, stepStr] = trimmed.split('/');
      const start = parseInt(startStr, 10);
      const step  = parseInt(stepStr, 10);
      if (isNaN(start) || isNaN(step) || step < 1) throw new Error(`Invalid value in "${field}"`);
      for (let v = start; v <= max; v += step) values.add(v);
      continue;
    }

    // plain integer
    const n = parseInt(trimmed, 10);
    if (isNaN(n)) throw new Error(`Invalid value "${trimmed}" in field "${field}"`);
    if (n < min || n > max) throw new Error(`Value ${n} out of range [${min},${max}] in "${field}"`);
    values.add(n);
  }

  return [...values].sort((a, b) => a - b);
}

/**
 * Parse a 5-field cron expression.
 * @param {string} expr  e.g. "30 9 * * 1-5"
 * @returns {{ minute: number[], hour: number[], dom: number[], month: number[], dow: number[] }}
 */
function parseCron(expr) {
  const fields = expr.trim().split(/\s+/);
  if (fields.length !== 5) {
    throw new Error(`Cron expression must have 5 fields, got ${fields.length}: "${expr}"`);
  }
  return {
    minute: parseField(fields[0], FIELD_RANGES[0]),
    hour:   parseField(fields[1], FIELD_RANGES[1]),
    dom:    parseField(fields[2], FIELD_RANGES[2]),
    month:  parseField(fields[3], FIELD_RANGES[3]),
    dow:    parseField(fields[4], FIELD_RANGES[4]),
  };
}

/**
 * Check whether a given Date matches a parsed cron schedule.
 * @param {{ minute: number[], hour: number[], dom: number[], month: number[], dow: number[] }} parsed
 * @param {Date} date
 * @returns {boolean}
 */
function matchesCron(parsed, date) {
  return (
    parsed.minute.includes(date.getMinutes())  &&
    parsed.hour.includes(date.getHours())       &&
    parsed.dom.includes(date.getDate())         &&
    parsed.month.includes(date.getMonth() + 1) &&  // JS month is 0-indexed
    parsed.dow.includes(date.getDay())
  );
}

/**
 * Calculate the next trigger time after `from` for the given cron expression.
 * Searches up to 4 years ahead; returns null if no match found.
 * @param {string} expr
 * @param {Date} [from]  defaults to now
 * @returns {Date|null}
 */
function nextTrigger(expr, from) {
  const parsed = parseCron(expr);
  // Start from the next whole minute after `from`
  const start = new Date(from || Date.now());
  start.setSeconds(0, 0);
  start.setMinutes(start.getMinutes() + 1);

  const limit = new Date(start);
  limit.setFullYear(limit.getFullYear() + 4);

  const cursor = new Date(start);
  while (cursor < limit) {
    if (matchesCron(parsed, cursor)) return new Date(cursor);
    cursor.setMinutes(cursor.getMinutes() + 1);
  }
  return null;
}

/**
 * Self-test: run a suite of assertions, throw on first failure.
 * Called automatically when this module is run directly.
 */
function selfTest() {
  const assert = (cond, msg) => { if (!cond) throw new Error(`FAIL: ${msg}`); };

  // --- parseField ---
  assert(JSON.stringify(parseField('*',   { min:0, max:4 })) === '[0,1,2,3,4]', '* full range');
  assert(JSON.stringify(parseField('*/2', { min:0, max:6 })) === '[0,2,4,6]',   '*/2 step');
  assert(JSON.stringify(parseField('1-3', { min:0, max:6 })) === '[1,2,3]',     '1-3 range');
  assert(JSON.stringify(parseField('1,3,5', { min:0, max:6 })) === '[1,3,5]',   'comma list');
  assert(JSON.stringify(parseField('0-10/3', { min:0, max:59 })) === '[0,3,6,9]', 'range+step');

  // --- matchesCron ---
  // "30 9 * * 1" should fire Mon 09:30
  const mon930 = new Date('2026-06-01T09:30:00'); // 2026-06-01 is a Monday
  assert(mon930.getDay() === 1, 'fixture is Monday');
  const p1 = parseCron('30 9 * * 1');
  assert(matchesCron(p1, mon930), 'matches Mon 09:30');

  const mon931 = new Date('2026-06-01T09:31:00');
  assert(!matchesCron(p1, mon931), 'no match at 09:31');

  // "0 0 * * *" — midnight every day
  const midnight = new Date('2026-06-03T00:00:00');
  assert(matchesCron(parseCron('0 0 * * *'), midnight), 'midnight daily');

  // --- nextTrigger ---
  // Next "0 * * * *" after 2026-06-03T08:30 should be 2026-06-03T09:00
  const from1 = new Date('2026-06-03T08:30:00');
  const next1 = nextTrigger('0 * * * *', from1);
  assert(next1 !== null, 'nextTrigger not null');
  assert(next1.getHours() === 9 && next1.getMinutes() === 0, `hourly next: expected 09:00 got ${next1.getHours()}:${next1.getMinutes()}`);

  // Boundary: "0 0 * * *" next after 2026-06-03T23:59 should be 2026-06-04T00:00
  const from2 = new Date('2026-06-03T23:59:00');
  const next2 = nextTrigger('0 0 * * *', from2);
  assert(next2 !== null, 'midnight next not null');
  assert(next2.getDate() === 4 && next2.getHours() === 0 && next2.getMinutes() === 0,
    `midnight cross-day: expected 2026-06-04T00:00, got ${next2.toISOString()}`);

  console.log('cron-parser self-test: all assertions passed.');
}

module.exports = { parseCron, matchesCron, nextTrigger, selfTest };

// Run self-test when executed directly
if (require.main === module) selfTest();
