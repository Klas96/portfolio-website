const crypto = require('crypto');
const { ALPHABET } = require('../js/shop-logic');

const INITIAL_STOCK = 3;
const BACKORDER_LABEL = 'Beställningsvara – skickas inom 2–3 veckor';
const SESSION_LIMIT = 400;

function freshState() {
  const counts = {};
  ALPHABET.forEach(function (letter) { counts[letter] = INITIAL_STOCK; });
  return { counts: counts, sessions: {} };
}

function cloneState(state) {
  return {
    counts: Object.assign({}, state.counts),
    sessions: Object.assign({}, state.sessions)
  };
}

function normalizeState(raw) {
  const state = freshState();
  const counts = raw && raw.counts;
  if (counts && typeof counts === 'object') {
    ALPHABET.forEach(function (letter) {
      if (Object.prototype.hasOwnProperty.call(counts, letter)) state.counts[letter] = Number(counts[letter]);
    });
  }
  const sessions = raw && raw.sessions;
  if (sessions && typeof sessions === 'object') state.sessions = Object.assign({}, sessions);
  return state;
}

function compactQty(qty) {
  const parts = [];
  ALPHABET.forEach(function (letter) {
    const n = qty && qty[letter];
    if (n) parts.push(letter + ':' + n);
  });
  return parts.join(',');
}

function saleDeltas(input) {
  const deltas = {};
  ALPHABET.forEach(function (letter) { deltas[letter] = 0; });
  const stockQty = String((input && input.stockQty) || '').trim();
  if (stockQty) {
    stockQty.split(',').forEach(function (part) {
      const match = part.match(/^([A-ZÅÄÖ]):(\d+)$/);
      if (!match || !Object.prototype.hasOwnProperty.call(deltas, match[1])) return;
      deltas[match[1]] += Number(match[2]);
    });
  } else {
    const summary = String((input && input.summary) || '').split(' · ')[0];
    const pattern = /([A-ZÅÄÖ])(?: [^,×]+)? × (\d+)/g;
    let match;
    while ((match = pattern.exec(summary))) deltas[match[1]] += Number(match[2]);
  }
  if (input && input.fullSet) {
    ALPHABET.forEach(function (letter) { deltas[letter] += 1; });
  }
  return deltas;
}

function pruneSessions(sessions) {
  const ids = Object.keys(sessions);
  if (ids.length <= SESSION_LIMIT) return sessions;
  ids.sort(function (a, b) { return (sessions[a].at || 0) - (sessions[b].at || 0); });
  ids.slice(0, ids.length - SESSION_LIMIT).forEach(function (id) { delete sessions[id]; });
  return sessions;
}

function applySale(state, sessionId, deltas) {
  const next = cloneState(normalizeState(state));
  const prior = next.sessions[sessionId];
  if (prior) return { state: next, applied: false, affected: prior.affected || [] };
  const affected = [];
  ALPHABET.forEach(function (letter) {
    const ordered = Number(deltas && deltas[letter]) || 0;
    if (!ordered) return;
    const before = Number(next.counts[letter]);
    const left = before - ordered;
    next.counts[letter] = left;
    if (ordered > before) affected.push({ letter: letter, ordered: ordered, left: left });
  });
  next.sessions[sessionId] = { at: Date.now(), affected: affected };
  pruneSessions(next.sessions);
  return { state: next, applied: true, affected: affected };
}

function setCounts(state, partial) {
  const next = cloneState(normalizeState(state));
  const incoming = partial || {};
  Object.keys(incoming).forEach(function (letter) {
    if (!ALPHABET.includes(letter)) {
      const err = new Error('okänd bokstav');
      err.code = 'bad_letter';
      throw err;
    }
    const n = incoming[letter];
    if (!Number.isInteger(n) || n < -500 || n > 10000) {
      const err = new Error('ogiltigt antal');
      err.code = 'bad_count';
      throw err;
    }
    next.counts[letter] = n;
  });
  return next;
}

function letterOnBackorder(stock, cartQty) {
  if (stock == null || Number.isNaN(Number(stock))) return false;
  const have = Number(stock);
  const want = Number(cartQty) || 0;
  return have <= 0 || want > have;
}

function setOnBackorder(counts) {
  if (!counts) return false;
  return ALPHABET.some(function (letter) { return Number(counts[letter]) <= 0; });
}

function passwordsMatch(given, expected) {
  if (!expected || given == null || given === '') return false;
  const left = crypto.createHash('sha256').update(String(given), 'utf8').digest();
  const right = crypto.createHash('sha256').update(String(expected), 'utf8').digest();
  return crypto.timingSafeEqual(left, right);
}

module.exports = {
  ALPHABET: ALPHABET,
  INITIAL_STOCK: INITIAL_STOCK,
  BACKORDER_LABEL: BACKORDER_LABEL,
  freshState: freshState,
  normalizeState: normalizeState,
  compactQty: compactQty,
  saleDeltas: saleDeltas,
  applySale: applySale,
  setCounts: setCounts,
  letterOnBackorder: letterOnBackorder,
  setOnBackorder: setOnBackorder,
  passwordsMatch: passwordsMatch
};
