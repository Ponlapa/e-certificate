/*
 * CertLink — build and parse personal AR certificate links.
 *
 * The recipient's data lives only in the URL fragment (#...), which browsers
 * never send to the web server, so the hosting side keeps no name list.
 *   https://host/path/#n=<base64url(UTF-8 name)>&e=<base64url(English name)>&d=YYYY-MM-DD&r=<round no>
 * e= is optional (second name line on the certificate); links without it stay valid.
 * r= (1–99, needs d=) is the training round of that day: round id = "YYYY-MM-DD-r",
 * which picks the round's event photo (assets/rounds/<id>.jpg).
 *
 * Works as a browser global (window.CertLink), an ES-module side effect, and
 * a CommonJS module (Node tests).
 */
(function (root) {
  'use strict';

  var MAX_NAME_LEN = 120;

  function utf8Encode(str) {
    return new TextEncoder().encode(str);
  }

  function utf8Decode(bytes) {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }

  function bytesToBase64Url(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function base64UrlToBytes(s) {
    if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('bad base64url');
    var b64 = s.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  /** Collapse whitespace and trim; returns '' for null/undefined. */
  function cleanName(name) {
    if (name === null || name === undefined) return '';
    return String(name).replace(/\s+/g, ' ').trim();
  }

  function isValidDate(d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
    var t = new Date(d + 'T00:00:00Z');
    return !isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
  }

  /** Make the base URL end with exactly one '/' unless it ends in a file name. */
  function normalizeBase(base) {
    var b = String(base || '').trim().replace(/#.*$/, '');
    if (!/^https?:\/\//i.test(b)) throw new Error('Base URL must start with http:// or https://');
    if (!/\.html?$/i.test(b) && !/\/$/.test(b)) b += '/';
    return b;
  }

  /** Round number 1–99 as a string ('' when not valid). */
  function cleanRound(r) {
    var s = String(r === null || r === undefined ? '' : r).trim();
    return /^[1-9]\d?$/.test(s) ? s : '';
  }

  /** roundId('2026-12-18', 2) -> '2026-12-18-2'; '' when date or round is missing/invalid. */
  function roundId(date, round) {
    var r = cleanRound(round);
    return date && isValidDate(date) && r ? date + '-' + r : '';
  }

  /**
   * buildLink(baseUrl, name, date, nameEn, round) -> full URL string.
   * nameEn (English name) and round are optional; a round needs a date.
   * Throws on empty name, over-long names, invalid date or invalid round.
   */
  function buildLink(baseUrl, name, date, nameEn, round) {
    var n = cleanName(name);
    if (!n) throw new Error('Name is empty');
    if (n.length > MAX_NAME_LEN) throw new Error('Name is too long');
    var parts = ['n=' + bytesToBase64Url(utf8Encode(n))];
    var e = cleanName(nameEn);
    if (e) {
      if (e.length > MAX_NAME_LEN) throw new Error('English name is too long');
      parts.push('e=' + bytesToBase64Url(utf8Encode(e)));
    }
    if (date) {
      if (!isValidDate(date)) throw new Error('Date must be YYYY-MM-DD');
      parts.push('d=' + date);
    }
    if (round !== undefined && round !== null && String(round).trim() !== '') {
      var r = cleanRound(round);
      if (!r) throw new Error('Round must be 1-99');
      if (!date) throw new Error('Round needs a date');
      parts.push('r=' + r);
    }
    return normalizeBase(baseUrl) + '#' + parts.join('&');
  }

  /**
   * parseHash(hash) -> { name, nameEn, date, round } or null when there is no usable name.
   * round is '' when missing, invalid, or without a valid date.
   * A bad or over-long e= is dropped (nameEn ''), the Thai name still shows.
   * Accepts '#n=...&d=...' or 'n=...&d=...'. Never throws.
   */
  function parseHash(hash) {
    var h = String(hash || '').replace(/^#/, '');
    if (!h) return null;
    var params = {};
    h.split('&').forEach(function (kv) {
      var i = kv.indexOf('=');
      if (i > 0) params[kv.slice(0, i)] = kv.slice(i + 1);
    });
    if (!params.n) return null;
    var name;
    try {
      name = cleanName(utf8Decode(base64UrlToBytes(params.n)));
    } catch (e) {
      return null;
    }
    if (!name || name.length > MAX_NAME_LEN) return null;
    var nameEn = '';
    if (params.e) {
      try { nameEn = cleanName(utf8Decode(base64UrlToBytes(params.e))); } catch (e) { nameEn = ''; }
      if (nameEn.length > MAX_NAME_LEN) nameEn = '';
    }
    var date = params.d && isValidDate(params.d) ? params.d : '';
    var round = date ? cleanRound(params.r) : '';
    return { name: name, nameEn: nameEn, date: date, round: round };
  }

  /**
   * splitMixedName('Thakrit Suppattawech ธกฤต สุพพัตเวช') -> { th: 'ธกฤต สุพพัตเวช', en: 'Thakrit Suppattawech' }
   * For links whose one name holds both scripts (LPB#1 list, 2026-12-17: English + Thai in one cell).
   * Splits only when the words form exactly one Thai block and one Latin block (either order);
   * words with neither script (digits, "-", "(") stay with the block before them. Otherwise null.
   */
  function splitMixedName(name) {
    var words = cleanName(name).split(' ').filter(Boolean);
    var TH = /[฀-๿]/, LA = /[A-Za-z]/;
    var blocks = [];   // [{ kind: 'th'|'en', words: [] }]
    for (var i = 0; i < words.length; i++) {
      var w = words[i], th = TH.test(w), la = LA.test(w);
      if (th && la) return null;                       // one word mixing both scripts: do not guess
      var kind = th ? 'th' : la ? 'en' : null;
      var last = blocks[blocks.length - 1];
      if (!kind) { if (last) last.words.push(w); else blocks.push({ kind: null, words: [w] }); continue; }
      if (last && last.kind === null) { last.kind = kind; last.words.push(w); continue; }
      if (last && last.kind === kind) last.words.push(w);
      else blocks.push({ kind: kind, words: [w] });
    }
    if (blocks.length !== 2 || blocks[0].kind === blocks[1].kind || !blocks[0].kind || !blocks[1].kind) return null;
    var out = {};
    blocks.forEach(function (b) { out[b.kind] = b.words.join(' '); });
    return { th: out.th, en: out.en };
  }

  var api = {
    splitMixedName: splitMixedName,
    buildLink: buildLink,
    parseHash: parseHash,
    roundId: roundId,
    cleanRound: cleanRound,
    cleanName: cleanName,
    isValidDate: isValidDate,
    normalizeBase: normalizeBase,
    MAX_NAME_LEN: MAX_NAME_LEN
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CertLink = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
