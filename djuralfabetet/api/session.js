const { stripeConfig } = require('../lib/stripe-mode');

async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ ok: false, message: 'Metod stöds inte.' });
    return;
  }
  const settings = stripeConfig();
  if (!settings.key) {
    res.status(503).json({ ok: false, code: 'checkout_closed', message: 'Kassan öppnar snart' });
    return;
  }

  const url = new URL(req.url || '/', 'http://localhost');
  const id = url.searchParams.get('session_id') || '';
  if (!/^cs_[a-zA-Z0-9_]+$/.test(id)) {
    res.status(400).json({ ok: false, message: 'Saknar kvitto.' });
    return;
  }

  try {
    const Stripe = require('stripe');
    const stripe = new Stripe(settings.key);
    const session = await stripe.checkout.sessions.retrieve(id);
    res.status(200).json({
      ok: true,
      paid: session.payment_status === 'paid',
      email: (session.customer_details && session.customer_details.email) || '',
      amountOre: session.amount_total,
      currency: session.currency
    });
  } catch (err) {
    console.error('SESSION', err.message);
    res.status(404).json({ ok: false, message: 'Kvittot hittades inte.' });
  }
}

module.exports = handler;
