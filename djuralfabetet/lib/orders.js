const fs = require('fs');
const path = require('path');

const SHOP_ADDRESS = 'djuralfabet@klasholmgren.se';
const VAT_NOTE = 'Momsbefriad enligt småföretagarundantaget';
const SMTP_HOST = 'mailcluster.loopia.se';
const SMTP_PORT = 587;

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
    VAT_NOTE,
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
  const backorder = Array.isArray(order.backorder) ? order.backorder : [];
  if (backorder.length) {
    lines.push('', 'Beställningsvara – skickas inom 2–3 veckor');
    backorder.forEach(function (item) {
      lines.push(item.letter + ': lager kvar ' + item.left);
    });
  }
  return lines.join('\n');
}

function customerText(order) {
  const name = String(order.customerName || '').trim();
  return [
    name ? 'Hej ' + name + ',' : 'Hej,',
    '',
    'Tack för din beställning hos Djuralfabetet.',
    '',
    'Belopp: ' + formatOre(order.amountOre || 0),
    VAT_NOTE,
    'Beställning:',
    order.lines || order.summary || '—',
    '',
    'Leveransadress:',
    order.address || '—',
    '',
    'Frågor: ' + SHOP_ADDRESS
  ].join('\n');
}

function safeError(err, password) {
  let text = String((err && err.message) || err || 'okänt fel');
  if (password) text = text.split(password).join('[redacted]');
  return text.slice(0, 300);
}

async function deliverSmtp(message, password) {
  const nodemailer = require('nodemailer');
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: false,
    requireTLS: true,
    auth: {
      user: SHOP_ADDRESS,
      pass: password
    }
  });
  const info = await transport.sendMail(message);
  return info && info.messageId;
}

async function sendOrderMail(order, deliver) {
  const password = process.env.SMTP_PASSWORD || '';
  if (!password) {
    console.log('ORDER_EMAIL_SKIPPED saknar SMTP_PASSWORD. Ordern ligger i Stripe.');
    return false;
  }
  const from = process.env.ORDER_FROM_EMAIL || SHOP_ADDRESS;
  const customer = String(order.email || '').trim();
  const messages = [];
  if (customer) {
    messages.push({
      from: from,
      to: customer,
      replyTo: SHOP_ADDRESS,
      subject: 'Tack för din beställning hos Djuralfabetet',
      text: customerText(order)
    });
  }
  messages.push({
    from: from,
    to: SHOP_ADDRESS,
    replyTo: SHOP_ADDRESS,
    subject: 'Ny beställning ' + (order.sessionId || ''),
    text: formatText(order)
  });
  const send = deliver || deliverSmtp;
  let sent = 0;
  for (const message of messages) {
    try {
      const messageId = await send(message, password);
      sent += 1;
      console.log('ORDER_EMAIL_SENT from=' + message.from + ' to=' + message.to + ' messageId=' + (messageId || ''));
    } catch (err) {
      console.error('ORDER_EMAIL', safeError(err, password));
    }
  }
  return messages.length > 0 && sent === messages.length;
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
    emailed = await sendOrderMail(order);
  } catch (err) {
    console.error('ORDER_EMAIL', safeError(err, process.env.SMTP_PASSWORD || ''));
  }
  return { stored: true, emailed: emailed };
}

module.exports = {
  recordPaidOrder: recordPaidOrder,
  sendOrderMail: sendOrderMail,
  formatText: formatText,
  customerText: customerText
};
