(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (!root || !root.document || typeof root.document.getElementById !== 'function') return;
  if (!root.document.getElementById('cookie-banner')) return;
  root.ShopTracking = api.install(api.browserEnv(root));
})(typeof window !== 'undefined' ? window : undefined, function () {
  const CONSENT_KEY = 'djuralfabetet.consent.v1';
  const PURCHASE_KEY = 'djuralfabetet.purchase.v1';
  const META_SRC = 'https://connect.facebook.net/en_US/fbevents.js';
  const GTAG_SRC = 'https://www.googletagmanager.com/gtag/js?id=';
  const DENIED = {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied'
  };
  const GRANTED = {
    ad_storage: 'granted',
    ad_user_data: 'granted',
    ad_personalization: 'granted',
    analytics_storage: 'granted'
  };

  function text(value) {
    return value == null ? '' : String(value).trim();
  }

  function readIds(config) {
    const meta = text(config && config.metaPixelId);
    const google = text(config && config.googleAdsId);
    const label = text(config && config.googleAdsPurchaseLabel);
    return {
      meta: /^\d{6,20}$/.test(meta) ? meta : '',
      google: /^AW-\d{6,20}$/.test(google) ? google : '',
      label: /^[A-Za-z0-9_-]{1,80}$/.test(label) ? label : ''
    };
  }

  function install(env) {
    let stored = '';
    try { stored = env.storage.get(CONSENT_KEY) || ''; } catch (err) { stored = ''; }
    let consent = stored === 'granted' || stored === 'denied' ? stored : '';
    let ids = { meta: '', google: '', label: '' };
    let ready = false;
    const queue = [];
    let metaOn = false;
    let googleOn = false;
    let pageViewSent = false;
    const memory = { meta: {}, google: {} };

    function readLog() {
      try {
        const parsed = JSON.parse(env.storage.get(PURCHASE_KEY) || '');
        return {
          meta: parsed && parsed.meta && typeof parsed.meta === 'object' ? parsed.meta : {},
          google: parsed && parsed.google && typeof parsed.google === 'object' ? parsed.google : {}
        };
      } catch (err) {
        return { meta: {}, google: {} };
      }
    }

    function seen(channel, sessionId) {
      if (memory[channel][sessionId]) return true;
      return Boolean(readLog()[channel][sessionId]);
    }

    function mark(channel, sessionId) {
      memory[channel][sessionId] = true;
      try {
        const log = readLog();
        log[channel][sessionId] = true;
        const keys = Object.keys(log[channel]);
        if (keys.length > 40) {
          const kept = {};
          keys.slice(keys.length - 40).forEach(function (key) { kept[key] = true; });
          log[channel] = kept;
        }
        env.storage.set(PURCHASE_KEY, JSON.stringify(log));
      } catch (err) { /* this page still dedupes in memory */ }
    }

    function ensureMeta() {
      if (metaOn || !ids.meta) return;
      metaOn = true;
      env.loadScript(META_SRC);
      env.fbq('init', ids.meta);
    }

    function ensureGoogle() {
      if (googleOn || !ids.google) return;
      googleOn = true;
      env.gtag('consent', 'default', DENIED);
      env.gtag('consent', 'update', GRANTED);
      env.loadScript(GTAG_SRC + encodeURIComponent(ids.google));
      env.gtag('js', env.now ? env.now() : new Date());
      env.gtag('config', ids.google);
    }

    function metaPayload(params) {
      const copy = {};
      ['content_name', 'content_type', 'content_ids', 'contents', 'value', 'currency', 'num_items'].forEach(function (key) {
        if (params[key] != null) copy[key] = params[key];
      });
      return copy;
    }

    function sendPurchase(params) {
      const sessionId = text(params.sessionId);
      const value = Number(params.value);
      if (!sessionId || !Number.isFinite(value)) return;
      if (ids.meta && !seen('meta', sessionId)) {
        ensureMeta();
        mark('meta', sessionId);
        env.fbq('track', 'Purchase', { value: value, currency: 'SEK' }, { eventID: sessionId });
      }
      if (ids.google && ids.label && !seen('google', sessionId)) {
        ensureGoogle();
        mark('google', sessionId);
        env.gtag('event', 'conversion', {
          send_to: ids.google + '/' + ids.label,
          value: value,
          currency: 'SEK',
          transaction_id: sessionId
        });
      }
    }

    function dispatch(event, params) {
      if (consent !== 'granted') return;
      params = params || {};
      if (event === 'PageView') {
        if (pageViewSent) return;
        pageViewSent = true;
        if (ids.meta) {
          ensureMeta();
          env.fbq('track', 'PageView');
        }
        if (ids.google) ensureGoogle();
        return;
      }
      if (event === 'Purchase') {
        sendPurchase(params);
        return;
      }
      if (!ids.meta) return;
      ensureMeta();
      env.fbq('track', event, metaPayload(params));
    }

    function flush() {
      if (consent !== 'granted' || !ready) return;
      const pending = queue.splice(0, queue.length);
      pending.forEach(function (item) { dispatch(item.event, item.params); });
    }

    function track(event, params) {
      if (consent === 'denied') return;
      if (consent !== 'granted' || !ready) {
        queue.push({ event: event, params: params || {} });
        return;
      }
      dispatch(event, params || {});
    }

    function setConsent(value) {
      if (value !== 'granted' && value !== 'denied') return;
      consent = value;
      try { env.storage.set(CONSENT_KEY, value); } catch (err) { /* choice still applies on this page */ }
      if (env.banner) env.banner.hidden = true;
      if (value === 'denied') {
        queue.length = 0;
        return;
      }
      flush();
    }

    if (env.accept && env.accept.addEventListener) {
      env.accept.addEventListener('click', function () { setConsent('granted'); });
    }
    if (env.deny && env.deny.addEventListener) {
      env.deny.addEventListener('click', function () { setConsent('denied'); });
    }
    if (env.banner) env.banner.hidden = consent === 'granted' || consent === 'denied';

    const readyPromise = Promise.resolve()
      .then(function () { return env.loadConfig(); })
      .then(function (config) {
        ids = readIds(config || {});
        ready = true;
        if (consent === 'granted') flush();
      })
      .catch(function () {
        ids = { meta: '', google: '', label: '' };
        ready = true;
      });

    track('PageView');

    return { track: track, setConsent: setConsent, ready: readyPromise };
  }

  function browserEnv(win) {
    win.dataLayer = win.dataLayer || [];
    if (typeof win.gtag !== 'function') {
      win.gtag = function () { win.dataLayer.push(arguments); };
    }
    function ensureFbq() {
      if (typeof win.fbq === 'function') return;
      const n = function () {
        if (typeof n.callMethod === 'function') n.callMethod.apply(n, arguments);
        else n.queue.push(arguments);
      };
      win.fbq = n;
      if (!win._fbq) win._fbq = n;
      n.push = n;
      n.loaded = true;
      n.version = '2.0';
      n.queue = [];
    }
    return {
      storage: {
        get: function (key) { return win.localStorage.getItem(key); },
        set: function (key, value) { win.localStorage.setItem(key, value); }
      },
      loadConfig: function () {
        return win.fetch('/shop.config.json', { cache: 'no-store' }).then(function (response) {
          if (!response.ok) throw new Error('config');
          return response.json();
        });
      },
      loadScript: function (src) {
        const script = win.document.createElement('script');
        script.async = true;
        script.src = src;
        (win.document.head || win.document.documentElement).appendChild(script);
      },
      fbq: function () {
        ensureFbq();
        win.fbq.apply(win, arguments);
      },
      gtag: function () {
        win.gtag.apply(win, arguments);
      },
      now: function () { return new Date(); },
      banner: win.document.getElementById('cookie-banner'),
      accept: win.document.getElementById('cookie-accept'),
      deny: win.document.getElementById('cookie-deny')
    };
  }

  return { install: install, readIds: readIds, browserEnv: browserEnv };
});
