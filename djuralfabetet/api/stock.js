const store = require('../lib/stock-store');

async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, message: 'Metod stöds inte.' });
    return;
  }
  try {
    const counts = await store.readCounts();
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: true, counts: counts });
  } catch (err) {
    console.error('STOCK', err && err.code ? err.code : 'fel');
    res.status(500).json({ ok: false, message: 'Lagret kunde inte läsas.' });
  }
}

module.exports = handler;
