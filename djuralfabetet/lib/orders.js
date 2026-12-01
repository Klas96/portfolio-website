const fs = require('fs');
const path = require('path');
const config = require('../shop.config.json');

function formatOre(ore) {
  const value = Number(ore) / 100;
  return new Intl.NumberFormat('sv-SE', {
    style: 'currency',
    currency: 'SEK',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(value);
}

function formatText(order) {
  const lines = [
    'Ny betald beställning — Djuralfabetet',
    '',
    'Belopp: ' + formatOre(order.amountOre || 0),
    'E-post: ' + (order.email || '—'),
    'Namn: ' + (order.customerName || '—'),
    'Telefon: ' + (order.phone || '—'),
    'Adress:',
    order.address || '—',
    '',
    'Rader:',
    order.lines || order.summary || '—',
    '',
    'Frakt: ' + (order.shipping || '—'),
    'Sammanfattning: ' + (order.summary || '—'),
    '',
    'Stripe-session: ' + order.sessionId
  ];
  return lines.join('\n');
}

async function emailKlas(order) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.ORDER_FROM_EMAIL;
  const to = process.env.ORDER_NOTIFY_EMAIL || config.contactEmail;
  if (!key || !from) {
    console.log('ORDER_NOTIFY_SKIPPED saknar RESEND_API_KEY eller ORDER_FROM_EMAIL. Ordern ligger i Stripe och i orderloggen.');
    return false;
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: from,
      to: [to],
      subject: 'Ny beställning ' + order.sessionId,
      text: formatText(order)
    })
  });
  if (!response.ok) {
    const detail = await response.text();
    console.error('ORDER_EMAIL', response.status, detail.slice(0, 300));
    return false;
  }
  return true;
}

async function recordPaidOrder(order) {
  const line = JSON.stringify(order);
  console.log('ORDER_PAID ' + line);
  const dir = process.env.ORDERS_DIR || '/tmp/djuralfabetet-orders';
  try {
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'orders.jsonl');
    const prev = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (order.eventId && prev.includes(order.eventId)) {
      return { stored: true, duplicate: true, emailed: false };
    }
    fs.appendFileSync(file, line + '\n');
  } catch (err) {
    console.error('ORDER_FILE', err.message);
  }
  let emailed = false;
  try {
    emailed = await emailKlas(order);
  } catch (err) {
    console.error('ORDER_EMAIL', err.message);
  }
  return { stored: true, emailed: emailed };
}

module.exports = {
  recordPaidOrder: recordPaidOrder,
  formatText: formatText
};
