const { recordPaidOrder } = require('../lib/orders');
const { saleDeltas } = require('../lib/stock');
const { commitSale } = require('../lib/stock-store');

async function rawBody(req) {
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody;
  if (typeof req.rawBody === 'string') return Buffer.from(req.rawBody);
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return Buffer.from(req.body);
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

function addressBlock(session) {
  const details = session.customer_details || {};
  const shipping = (session.collected_information && session.collected_information.shipping_details)
    || session.shipping_details
    || {};
  const address = (shipping.address || details.address || {});
  const parts = [
    shipping.name || details.name || '',
    address.line1 || '',
    address.line2 || '',
    [address.postal_code, address.city].filter(Boolean).join(' '),
    address.country || ''
  ].filter(Boolean);
  return parts.join('\n');
}

async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, message: 'Metod stöds inte.' });
    return;
  }
  const key = process.env.STRIPE_SECRET_KEY_TEST || '';
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET_TEST || '';
  if (!key.startsWith('sk_test_') || !webhookSecret) {
    res.status(503).json({ ok: false, message: 'Webhook är inte konfigurerad.' });
    return;
  }

  const Stripe = require('stripe');
  const stripe = new Stripe(key);
  const signature = req.headers['stripe-signature'] || (req.headers.get && req.headers.get('stripe-signature'));
  let event;
  try {
    const payload = await rawBody(req);
    event = stripe.webhooks.constructEvent(payload, signature, webhookSecret);
  } catch (err) {
    console.error('WEBHOOK_SIGNATURE', err.message);
    res.status(400).json({ ok: false, message: 'Webhook-signaturen stämmer inte.' });
    return;
  }

  const paidTypes = {
    'checkout.session.completed': true,
    'checkout.session.async_payment_succeeded': true
  };

  if (!paidTypes[event.type]) {
    res.status(200).json({ ok: true, ignored: true });
    return;
  }

  const session = event.data.object;
  if (session.payment_status !== 'paid') {
    console.log('ORDER_PENDING ' + session.id + ' ' + session.payment_status);
    res.status(200).json({ ok: true, pending: true });
    return;
  }

  try {
    const listed = await stripe.checkout.sessions.listLineItems(session.id, { limit: 100 });
    const lines = listed.data.map(function (item) {
      return (item.description || '') + ' × ' + item.quantity;
    }).join('\n');
    const shipping = (session.shipping_cost && session.shipping_cost.shipping_rate) || {};
    const order = {
      eventId: event.id,
      sessionId: session.id,
      email: (session.customer_details && session.customer_details.email) || '',
      customerName: (session.customer_details && session.customer_details.name) || '',
      phone: (session.customer_details && session.customer_details.phone) || '',
      address: addressBlock(session),
      amountOre: session.amount_total,
      currency: session.currency,
      summary: (session.metadata && session.metadata.letters) || '',
      names: (session.metadata && session.metadata.names) || '',
      lines: lines,
      shipping: shipping.display_name || (session.metadata && session.metadata.region) || '',
      paidAt: new Date().toISOString()
    };

    if (session.payment_intent && typeof session.payment_intent === 'string') {
      try {
        await stripe.paymentIntents.update(session.payment_intent, {
          description: ('Djuralfabetet ' + order.summary).slice(0, 1000),
          metadata: { letters: order.summary.slice(0, 500), shop: 'djuralfabetet' }
        });
      } catch (err) {
        console.error('PAYMENT_INTENT', err.message);
      }
    }

    const stock = await commitSale(session.id, saleDeltas({
      stockQty: session.metadata && session.metadata.stock_qty,
      summary: session.metadata && session.metadata.letters,
      fullSet: session.metadata && session.metadata.full_set === 'yes'
    }));
    order.backorder = stock.affected;
    await recordPaidOrder(order);
    res.status(200).json({ ok: true, recorded: true });
  } catch (err) {
    console.error('WEBHOOK', err.message);
    res.status(500).json({ ok: false, message: 'Ordern kunde inte sparas.' });
  }
}

module.exports = handler;
module.exports.config = {
  api: {
    bodyParser: false
  }
};
