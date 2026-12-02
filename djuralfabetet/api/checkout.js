const { buildOrder, publicOrigin } = require('../js/shop-logic');
const { compactQty } = require('../lib/stock');
const config = require('../shop.config.json');
const catalog = require('../letters.json');

function testKey() {
  const key = process.env.STRIPE_SECRET_KEY_TEST || '';
  return key.startsWith('sk_test_') ? key : '';
}

function checkoutStatus() {
  const key = testKey();
  if (!key) return { ok: true, open: false, message: 'Kassan öppnar snart' };
  return { ok: true, open: true, mode: 'test', message: null };
}

function requestOrigin(req) {
  const raw = String((req.headers && (req.headers['x-forwarded-host'] || req.headers.host)) || '');
  const host = raw.split(',')[0].trim();
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return 'http://' + host;
  if (host === config.publicDomain || host.endsWith('.' + config.publicDomain)) return 'https://' + host;
  if (host.endsWith('.vercel.app')) return 'https://' + host;
  return publicOrigin(config);
}

function readBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  return {};
}

async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      res.status(200).json(checkoutStatus());
      return;
    }
    if (req.method !== 'POST') {
      res.status(405).json({ ok: false, message: 'Metod stöds inte.' });
      return;
    }
    const state = checkoutStatus();
    if (!state.open) {
      res.status(503).json({ ok: false, code: 'checkout_closed', message: 'Kassan öppnar snart' });
      return;
    }

    const order = buildOrder(readBody(req), config, catalog.letters);
    if (!order.ok) {
      res.status(400).json(order);
      return;
    }
    if (!order.meetsMin) {
      res.status(400).json({
        ok: false,
        code: 'too_few',
        message: 'Minst ' + config.minLettersPerOrder + ' bokstäver per beställning.'
      });
      return;
    }

    const Stripe = require('stripe');
    const stripe = new Stripe(testKey());
    const origin = requestOrigin(req);
    const countries = order.region === 'sweden'
      ? config.shipping.swedenCountries
      : config.shipping.europeCountries;

    const lineItems = order.lineItems.map(function (item) {
      const product = {
        name: item.name,
        description: item.description
      };
      if (item.imageFile) {
        product.images = [origin + '/images/letters/' + encodeURIComponent(item.imageFile)];
      }
      return {
        quantity: item.quantity,
        price_data: {
          currency: config.currency,
          unit_amount: item.unitAmount,
          product_data: product
        }
      };
    });

    const params = {
      mode: 'payment',
      locale: 'sv',
      payment_method_types: ['card', 'klarna'],
      line_items: lineItems,
      success_url: origin + '/tack.html?session_id={CHECKOUT_SESSION_ID}',
      cancel_url: origin + '/?avbruten=1',
      shipping_address_collection: { allowed_countries: countries },
      phone_number_collection: { enabled: true },
      shipping_options: [{
        shipping_rate_data: {
          type: 'fixed_amount',
          fixed_amount: { amount: order.shippingOre, currency: config.currency },
          display_name: order.shippingLabel.slice(0, 100)
        }
      }],
      metadata: {
        shop: 'djuralfabetet',
        letters: order.summary.slice(0, 500),
        names: order.names.join(' | ').slice(0, 500),
        full_set: order.fullSet ? 'yes' : 'no',
        stock_qty: compactQty(order.qty).slice(0, 500),
        region: order.region,
        package: order.packageApplies ? 'yes' : 'no'
      }
    };

    let session;
    try {
      session = await stripe.checkout.sessions.create(params);
    } catch (err) {
      const message = String((err && (err.message || (err.raw && err.raw.message))) || '');
      if (/klarna/i.test(message)) {
        console.error('KLARNA_UNAVAILABLE', message);
        params.payment_method_types = ['card'];
        session = await stripe.checkout.sessions.create(params);
      } else {
        throw err;
      }
    }

    res.status(200).json({ ok: true, url: session.url });
  } catch (err) {
    console.error('CHECKOUT', err && err.message);
    res.status(500).json({
      ok: false,
      code: 'stripe_error',
      message: 'Betalningen kunde inte startas. Försök igen om en stund.'
    });
  }
}

module.exports = handler;
