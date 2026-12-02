const { passwordsMatch } = require('../lib/stock');
const store = require('../lib/stock-store');

function readBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  return {};
}

async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, message: 'Metod stöds inte.' });
    return;
  }
  const expected = process.env.ADMIN_PASSWORD || '';
  if (!expected) {
    res.status(503).json({ ok: false, message: 'ADMIN_PASSWORD saknas.' });
    return;
  }
  const body = readBody(req);
  if (!passwordsMatch(body.password, expected)) {
    res.status(401).json({ ok: false, message: 'Fel lösenord.' });
    return;
  }
  try {
    const counts = body.counts
      ? await store.updateCounts(body.counts)
      : await store.readCounts();
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: true, counts: counts });
  } catch (err) {
    const known = err && (err.code === 'bad_letter' || err.code === 'bad_count');
    console.error('LAGER', err && err.code ? err.code : 'fel');
    res.status(known ? 400 : 500).json({
      ok: false,
      message: known ? err.message : 'Lagret kunde inte sparas.'
    });
  }
}

module.exports = handler;
