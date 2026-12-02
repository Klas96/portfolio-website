const { freshState, normalizeState, applySale, setCounts } = require('./stock');

const PATHNAME = 'djuralfabetet-stock.json';

function tokenOptions() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    const err = new Error('BLOB_READ_WRITE_TOKEN saknas.');
    err.code = 'stock_unconfigured';
    throw err;
  }
  return {};
}

function isConflict(err) {
  return Boolean(err && (err.name === 'BlobPreconditionFailedError' || err.status === 412));
}

async function read() {
  tokenOptions();
  const { get } = require('@vercel/blob');
  const result = await get(PATHNAME, { access: 'private', useCache: false });
  if (!result || result.statusCode !== 200 || !result.stream) {
    return { state: freshState(), etag: null };
  }
  const text = await new Response(result.stream).text();
  return { state: normalizeState(JSON.parse(text)), etag: result.blob.etag || null };
}

async function write(state, etag) {
  tokenOptions();
  const { put } = require('@vercel/blob');
  const body = JSON.stringify({ counts: state.counts, sessions: state.sessions });
  const options = {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
    cacheControlMaxAge: 0
  };
  if (etag) options.ifMatch = etag;
  await put(PATHNAME, body, options);
}

async function update(mutator) {
  let last;
  for (let attempt = 0; attempt < 6; attempt++) {
    const current = await read();
    const next = mutator(current.state);
    try {
      await write(next, current.etag);
      return next;
    } catch (err) {
      last = err;
      if (!isConflict(err)) throw err;
    }
  }
  throw last;
}

async function readCounts() {
  const current = await read();
  return current.state.counts;
}

async function commitSale(sessionId, deltas) {
  let result;
  await update(function (state) {
    result = applySale(state, sessionId, deltas);
    return result.state;
  });
  return result;
}

async function updateCounts(partial) {
  const next = await update(function (state) { return setCounts(state, partial); });
  return next.counts;
}

module.exports = {
  readCounts: readCounts,
  commitSale: commitSale,
  updateCounts: updateCounts
};
