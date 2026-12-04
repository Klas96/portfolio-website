function stripeConfig() {
  const liveKey = process.env.STRIPE_SECRET_KEY || '';
  const liveSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
  const testKey = process.env.STRIPE_SECRET_KEY_TEST || '';
  const testSecret = process.env.STRIPE_WEBHOOK_SECRET_TEST || '';
  const production = process.env.VERCEL_ENV === 'production';

  if (production && liveKey.startsWith('sk_live_') && liveSecret) {
    console.log('STRIPE_MODE live');
    return { mode: 'live', key: liveKey, webhookSecret: liveSecret };
  }

  let note = '';
  if (production && liveKey.startsWith('sk_live_') && !liveSecret) note = ' fallback=missing_webhook_secret';
  else if (production && liveSecret && !liveKey.startsWith('sk_live_')) note = ' fallback=missing_live_key';
  console.log('STRIPE_MODE test' + note);
  return {
    mode: 'test',
    key: testKey.startsWith('sk_test_') ? testKey : '',
    webhookSecret: testSecret
  };
}

module.exports = { stripeConfig };
