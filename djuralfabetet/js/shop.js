(async function () {
  const input = document.querySelector('#namn');
  if (!input || !window.Shop) return;

  const preview = document.querySelector('#preview');
  const skippedEl = document.querySelector('#skipped');
  const addBtn = document.querySelector('#add-name');
  const grid = document.querySelector('#grid');
  const drawer = document.querySelector('#korgen');
  const panel = document.querySelector('#cart-body');
  const dockCount = document.querySelector('#dock-count');
  const dockTotal = document.querySelector('#dock-total');
  const openBtn = document.querySelector('#open-cart');
  const closeBtn = document.querySelector('#close-cart');
  const statusEl = document.querySelector('#kassa-status');
  const cartCount = document.querySelector('[data-cart-count]');
  const fullSetBtn = document.querySelector('#add-set');

  let config = null;
  let catalog = [];
  let byLetter = {};
  let checkout = { open: false, message: 'Kassan öppnar snart' };
  let paying = false;
  let stockCounts = null;
  let lettersReady = false;
  const MOUNT_LINE = 'Sätts upp på väggen med häftmassa eller dubbelhäftande tejp.';

  const assetV = (function () {
    try {
      const script = document.currentScript;
      if (script && script.src) {
        const v = new URL(script.src, location.href).searchParams.get('v');
        if (v) return v;
      }
    } catch (err) { /* version stays empty */ }
    const link = document.querySelector('link[href*="letters.json"]');
    const href = link && link.getAttribute('href');
    if (!href) return '';
    try {
      return new URL(href, location.href).searchParams.get('v') || '';
    } catch (err) {
      return '';
    }
  })();

  function trackShop(event, params) {
    try {
      const tracker = window.ShopTracking;
      if (!tracker || typeof tracker.track !== 'function') return;
      tracker.track(event, params);
    } catch (err) { /* tracking must not block the shop */ }
  }

  const state = load();
  const incoming = readIncomingName();
  if (incoming) input.value = incoming;

  input.addEventListener('input', onNameEdit);
  input.addEventListener('compositionend', onNameEdit);
  input.addEventListener('keyup', onNameEdit);
  input.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      addName();
    }
  });

  const jumpBtn = document.querySelector('#skriv-namn');
  if (jumpBtn) {
    jumpBtn.addEventListener('click', function () {
      let reduce = false;
      try {
        reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      } catch (err) { /* keep the smooth scroll */ }
      try {
        input.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      } catch (err) { /* focus still moves to the field */ }
      input.focus();
    });
  }

  const cancelled = document.querySelector('#avbruten');
  if (cancelled && new URLSearchParams(location.search).get('avbruten') === '1') cancelled.hidden = false;

  try { watchCheckout(); } catch (err) { /* checkout must not block the preview */ }
  try { watchStock(); } catch (err) { /* stock must not block the preview */ }

  const configPromise = fetch('/shop.config.json').then(function (response) {
    if (!response.ok) throw new Error('config');
    return response.json();
  });

  try {
    const lettersResponse = await fetch(lettersUrl(), { cache: 'no-store' });
    if (!lettersResponse.ok) throw new Error('letters');
    const catalogFile = await lettersResponse.json();
    catalog = catalogFile.letters || [];
    catalog.forEach(function (item) { byLetter[item.letter] = item; });
    lettersReady = true;
    renderPreview();
  } catch (err) {
    return;
  }

  try {
    config = await configPromise;
  } catch (err) {
    return;
  }

  const testBanner = document.querySelector('#testlage');
  if (testBanner && checkout.mode === 'test') testBanner.hidden = false;
  render();
  trackShop('ViewContent', {
    content_name: 'Namnbokstav i björkplywood',
    content_type: 'product',
    content_ids: ['letter'],
    value: config.letterPriceOre / 100,
    currency: 'SEK'
  });

  addBtn.addEventListener('click', addName);
  fullSetBtn.addEventListener('click', function () {
    if (state.fullSet) {
      openCart();
      return;
    }
    const added = change(function () { state.fullSet = true; });
    if (!added) return;
    trackShop('AddToCart', {
      content_name: config.fullSetLabel,
      content_type: 'product',
      content_ids: ['full-set'],
      value: config.fullSetPriceOre / 100,
      currency: 'SEK'
    });
    say('Lade till hela alfabetet.');
    openCart();
  });
  openBtn.addEventListener('click', openCart);
  const goBtn = document.querySelector('#kassa-go');
  if (goBtn) goBtn.addEventListener('click', payNow);
  const toggleBtn = document.querySelector('#kassa-toggle');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', function () {
      const more = document.querySelector('#kassa-more');
      const bar = document.querySelector('#kassa-bar');
      if (!more) return;
      const open = more.hidden;
      more.hidden = !open;
      toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (bar) {
        if (open) bar.classList.add('is-open');
        else bar.classList.remove('is-open');
      }
      measureBar();
    });
  }
  closeBtn.addEventListener('click', closeCart);
  drawer.addEventListener('click', function (event) {
    if (event.target === drawer) closeCart();
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !drawer.hidden) closeCart();
  });
  if (location.hash === '#korgen') openCart();
  const barEl = document.querySelector('#kassa-bar');
  if (barEl && typeof ResizeObserver === 'function') {
    new ResizeObserver(function () { measureBar(); }).observe(barEl);
  }

  function onNameEdit() {
    rememberName(input.value);
    if (lettersReady) renderPreview();
  }

  function lettersUrl() {
    return assetV ? '/letters.json?v=' + encodeURIComponent(assetV) : '/letters.json';
  }

  function fetchJson(url, timeoutMs) {
    const opts = { cache: 'no-store' };
    let timer = null;
    try {
      const ctrl = new AbortController();
      timer = setTimeout(function () { ctrl.abort(); }, timeoutMs);
      opts.signal = ctrl.signal;
    } catch (err) { /* fetch still runs if abort is unavailable */ }
    return fetch(url, opts).then(function (response) {
      if (!response.ok) throw new Error('http');
      return response.json();
    }).finally(function () {
      if (timer) clearTimeout(timer);
    });
  }

  function watchCheckout() {
    fetchJson('/api/checkout', 4000).then(function (data) {
      if (!data || typeof data.open !== 'boolean') return;
      checkout = data;
      const banner = document.querySelector('#testlage');
      if (banner && checkout.mode === 'test') banner.hidden = false;
      if (config && lettersReady) {
        renderCart();
        paintBar(currentOrder());
      }
    }).catch(function () {});
  }

  function watchStock() {
    fetchJson('/api/stock', 4000).then(function (stock) {
      if (!stock || stock.ok !== true || !stock.counts) return;
      stockCounts = stock.counts;
      if (!lettersReady) return;
      paintDelivery();
      if (config) renderCart();
    }).catch(function () {});
  }

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem('djuralfabetet.cart.v1') || '');
      const region = saved.region === 'europe' ? 'europe' : 'sweden';
      return {
        letters: saved.letters || {},
        names: Array.isArray(saved.names) ? saved.names : [],
        fullSet: saved.fullSet === true,
        region: region,
        regionKnown: saved.regionKnown === true || region === 'europe'
      };
    } catch (err) {
      return { letters: {}, names: [], fullSet: false, region: 'sweden', regionKnown: false };
    }
  }

  function save() {
    localStorage.setItem('djuralfabetet.cart.v1', JSON.stringify(state));
  }

  function payload() {
    return {
      letters: Object.keys(state.letters).map(function (letter) {
        return { letter: letter, qty: state.letters[letter] };
      }),
      names: state.names.map(function (item) { return item.text; }),
      fullSet: state.fullSet,
      region: state.region
    };
  }

  function currentOrder() {
    return window.Shop.buildOrder(payload(), config, catalog);
  }

  function change(mutator) {
    const snap = JSON.parse(JSON.stringify(state));
    mutator();
    const order = currentOrder();
    if (!order.ok) {
      state.letters = snap.letters;
      state.names = snap.names;
      state.fullSet = snap.fullSet;
      state.region = snap.region;
      state.regionKnown = snap.regionKnown;
      say(order.message);
      return false;
    }
    save();
    setBarError('');
    render();
    return true;
  }

  function addName() {
    if (!lettersReady || !config) return;
    const parsed = window.Shop.parseName(input.value);
    if (!parsed.letters.length) {
      say('Skriv minst en bokstav.');
      return;
    }
    const typed = input.value.trim();
    const ok = change(function () {
      parsed.letters.forEach(function (letter) {
        state.letters[letter] = (state.letters[letter] || 0) + 1;
      });
      state.names.push({ text: typed, letters: parsed.letters.slice() });
    });
    if (!ok) return;
    trackShop('AddToCart', {
      content_name: typed,
      content_type: 'product',
      content_ids: parsed.letters.slice(),
      value: parsed.letters.length * config.letterPriceOre / 100,
      currency: 'SEK'
    });
    say('Lade till ' + typed + ', ' + parsed.letters.length + ' bokstäver.');
    input.value = '';
    rememberName('');
    renderPreview();
  }

  function render() {
    renderPreview();
    renderGrid();
    renderCart();
    paintDelivery();
    const order = currentOrder();
    paintBar(order);
    const physical = order.ok ? order.physical : 0;
    if (cartCount) cartCount.textContent = String(physical);
    fullSetBtn.textContent = state.fullSet
      ? 'Hela setet ligger i korgen'
      : 'Lägg till hela setet';
  }

  const backorderLabel = 'Beställningsvara – skickas inom 2–3 veckor';

  function letterBackorder(letter) {
    if (!stockCounts || stockCounts[letter] == null) return false;
    const have = Number(stockCounts[letter]);
    const want = state.letters[letter] || 0;
    return have <= 0 || want > have;
  }

  function setBackorder() {
    if (!stockCounts) return false;
    return window.Shop.ALPHABET.some(function (letter) {
      return Number(stockCounts[letter]) <= 0;
    });
  }

  function nameBackorderFlags() {
    if (!stockCounts || !lettersReady) return null;
    const parsed = window.Shop.parseName(input.value);
    if (!parsed.letters.length) return null;
    const extra = {};
    parsed.letters.forEach(function (letter) {
      extra[letter] = (extra[letter] || 0) + 1;
    });
    return Object.keys(extra).map(function (letter) {
      const have = Number(stockCounts[letter]);
      const want = (state.letters[letter] || 0) + extra[letter];
      return have <= 0 || want > have;
    });
  }

  function cartBackorderFlags() {
    if (!stockCounts) return null;
    const flags = [];
    window.Shop.ALPHABET.forEach(function (letter) {
      if (!state.letters[letter]) return;
      flags.push(letterBackorder(letter));
    });
    if (state.fullSet) flags.push(setBackorder());
    return flags.length ? flags : null;
  }

  function paintDelivery() {
    if (!window.Shop.deliveryText || !window.Shop.deliveryKind) return;
    const nameLine = document.querySelector('#leveranstid');
    if (nameLine) nameLine.textContent = window.Shop.deliveryText(window.Shop.deliveryKind(nameBackorderFlags()));
    const setLine = document.querySelector('#set-leveranstid');
    if (setLine) {
      const flags = stockCounts ? [setBackorder()] : null;
      setLine.textContent = window.Shop.deliveryText(window.Shop.deliveryKind(flags));
    }
  }

  function renderPreview() {
    const parsed = window.Shop.parseName(input.value);
    preview.replaceChildren();
    if (!parsed.letters.length) {
      const empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = 'Bokstäverna visas här, sida vid sida.';
      preview.appendChild(empty);
    } else {
      parsed.letters.forEach(function (letter) {
        preview.appendChild(tile(letter));
      });
    }
    addBtn.disabled = parsed.letters.length === 0;
    addBtn.textContent = parsed.letters.length
      ? 'Lägg till namnet · ' + parsed.letters.length
      : 'Lägg till namnet';
    skippedEl.textContent = parsed.skipped.length
      ? 'De här tecknen finns inte i alfabetet: ' + parsed.skipped.join(' ')
      : '';
    paintDelivery();
  }

  function tile(letter) {
    const info = byLetter[letter];
    const figure = document.createElement('figure');
    figure.className = 'tile';
    const img = document.createElement('img');
    img.alt = info && info.animal ? letter + ' som ' + info.animal + ' – träbokstav, foto' : 'Bokstav ' + letter;
    img.width = 1200;
    img.height = 1200;
    img.decoding = 'async';
    if (info && info.photo) {
      const base = '/images/letter-photos/' + info.photo;
      const sizes = '(min-width: 980px) 12rem, (min-width: 720px) 28vw, 45vw';
      const picture = document.createElement('picture');
      const source = document.createElement('source');
      source.type = 'image/webp';
      source.srcset = base + '-600.webp 600w, ' + base + '-1200.webp 1200w';
      source.sizes = sizes;
      img.src = base + '-600.jpg';
      img.srcset = base + '-600.jpg 600w, ' + base + '-1200.jpg 1200w';
      img.sizes = sizes;
      picture.append(source, img);
      figure.appendChild(picture);
    } else if (info) {
      const png = '/images/letters/' + encodeURIComponent(info.file);
      const picture = document.createElement('picture');
      const source = document.createElement('source');
      source.type = 'image/webp';
      source.srcset = png.replace(/\.png$/i, '.webp');
      img.src = png;
      picture.append(source, img);
      figure.appendChild(picture);
    } else {
      figure.appendChild(img);
    }
    const cap = document.createElement('figcaption');
    cap.textContent = letter;
    figure.appendChild(cap);
    return figure;
  }

  function renderGrid() {
    if (grid.childElementCount) return;
    catalog.forEach(function (item) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'letter-btn';
      button.appendChild(tile(item.letter));
      const meta = document.createElement('span');
      meta.className = 'letter-meta';
      const name = document.createElement('span');
      name.textContent = item.letter + ' ' + (item.animal || '');
      const price = document.createElement('span');
      price.textContent = window.Shop.formatKr(config.letterPriceOre);
      meta.append(name, price);
      button.appendChild(meta);
      button.setAttribute('aria-label', 'Lägg till ' + item.letter + (item.animal ? ', ' + item.animal : '') + ', ' + window.Shop.formatKr(config.letterPriceOre));
      button.addEventListener('click', function () {
        const ok = change(function () {
          state.letters[item.letter] = (state.letters[item.letter] || 0) + 1;
        });
        if (!ok) return;
        trackShop('AddToCart', {
          content_name: item.letter,
          content_type: 'product',
          content_ids: [item.letter],
          value: config.letterPriceOre / 100,
          currency: 'SEK'
        });
        say('Lade till ' + item.letter + '.');
      });
      grid.appendChild(button);
    });
  }

  function renderCart() {
    const order = currentOrder();
    panel.replaceChildren();
    if (!order.ok) {
      panel.textContent = order.message;
      return;
    }
    if (order.empty) {
      const empty = document.createElement('p');
      empty.textContent = 'Korgen är tom. Stav ett namn eller välj bokstäver.';
      panel.appendChild(empty);
    }

    if (state.names.length) {
      const names = document.createElement('div');
      names.className = 'names';
      state.names.forEach(function (item, index) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip';
        chip.textContent = item.text + ' ×';
        chip.setAttribute('aria-label', 'Ta bort namnet ' + item.text);
        chip.addEventListener('click', function () {
          change(function () {
            item.letters.forEach(function (letter) {
              state.letters[letter] = (state.letters[letter] || 0) - 1;
              if (state.letters[letter] <= 0) delete state.letters[letter];
            });
            state.names.splice(index, 1);
          });
        });
        names.appendChild(chip);
      });
      panel.appendChild(names);
    }

    window.Shop.ALPHABET.forEach(function (letter) {
      const qty = state.letters[letter];
      if (!qty) return;
      const row = document.createElement('div');
      row.className = 'cart-line';
      const label = document.createElement('span');
      const info = byLetter[letter];
      label.textContent = letter + (info && info.animal ? ' ' + info.animal : '');
      const controls = document.createElement('span');
      controls.className = 'qty';
      controls.append(
        stepper('Minska ' + letter, '−', function () {
          change(function () {
            state.letters[letter] -= 1;
            if (state.letters[letter] <= 0) delete state.letters[letter];
          });
        }),
        textNode(String(qty)),
        stepper('Öka ' + letter, '+', function () {
          const ok = change(function () { state.letters[letter] += 1; });
          if (!ok) return;
          trackShop('AddToCart', {
            content_name: letter,
            content_type: 'product',
            content_ids: [letter],
            value: config.letterPriceOre / 100,
            currency: 'SEK'
          });
        })
      );
      row.append(label, controls);
      if (letterBackorder(letter)) {
        const note = document.createElement('span');
        note.className = 'backorder';
        note.textContent = backorderLabel;
        row.appendChild(note);
      }
      panel.appendChild(row);
    });

    if (state.fullSet) {
      const row = document.createElement('div');
      row.className = 'cart-line';
      const label = document.createElement('span');
      label.textContent = config.fullSetLabel;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'chip';
      remove.textContent = 'Ta bort';
      remove.addEventListener('click', function () {
        change(function () { state.fullSet = false; });
      });
      row.append(label, remove);
      if (setBackorder()) {
        const note = document.createElement('span');
        note.className = 'backorder';
        note.textContent = backorderLabel;
        row.appendChild(note);
      }
      panel.appendChild(row);
    }

    const ship = document.createElement('fieldset');
    ship.className = 'ship-choice';
    const legend = document.createElement('legend');
    legend.textContent = 'Frakt';
    ship.appendChild(legend);
    ship.append(
      shipOption('sweden', 'Sverige', order.fullSet ? config.shipping.swedenFullSetOre : config.shipping.swedenLettersOre),
      shipOption('europe', 'Övriga Europa', config.shipping.europeOre)
    );
    panel.appendChild(ship);

    const totals = document.createElement('div');
    totals.className = 'totals';
    totals.append(
      totalRow('Bokstäver', window.Shop.formatKr(order.lettersOre + order.fullSetOre)),
      totalRow('Frakt', window.Shop.formatKr(order.shippingOre)),
      totalRow('Att betala', window.Shop.formatKr(order.totalOre), true)
    );
    panel.appendChild(totals);

    if (!order.fullSet && order.count > 0 && order.count < config.minLettersPerOrder) {
      const need = document.createElement('p');
      need.className = 'note';
      need.textContent = 'Minst ' + config.minLettersPerOrder + ' bokstäver per beställning. Du har ' + order.count + '.';
      panel.appendChild(need);
    }

    const pay = document.createElement('button');
    pay.type = 'button';
    pay.className = 'btn block';
    pay.id = 'pay';
    if (!checkout.open) {
      pay.textContent = 'Kassan öppnar snart';
      pay.classList.add('is-quiet');
    } else if (!order.meetsMin) {
      pay.textContent = 'Minst ' + config.minLettersPerOrder + ' bokstäver';
      pay.disabled = true;
    } else {
      pay.textContent = 'Till kassan';
    }
    pay.addEventListener('click', payNow);
    const consent = document.createElement('p');
    consent.className = 'consent';
    const terms = document.createElement('a');
    terms.href = '/kopvillkor.html';
    terms.textContent = 'köpvillkor';
    const privacy = document.createElement('a');
    privacy.href = '/integritetspolicy.html';
    privacy.textContent = 'integritetspolicyn';
    consent.append(
      document.createTextNode('Genom att betala godkänner du våra '),
      terms,
      document.createTextNode(' och har tagit del av '),
      privacy,
      document.createTextNode('.')
    );
    panel.appendChild(consent);
    const shipTime = document.createElement('p');
    shipTime.className = 'delivery';
    shipTime.textContent = window.Shop.deliveryText(window.Shop.deliveryKind(cartBackorderFlags()));
    const mount = document.createElement('p');
    mount.className = 'mount-note';
    mount.textContent = MOUNT_LINE;
    panel.appendChild(shipTime);
    panel.appendChild(mount);
    panel.appendChild(pay);
    const live = document.querySelector('#kassa-status');
    if (live && !checkout.open) live.textContent = 'Kassan öppnar snart';
  }

  function shipOption(value, label, ore) {
    const wrap = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'region';
    radio.value = value;
    radio.checked = state.region === value;
    radio.addEventListener('change', function () {
      change(function () {
        state.region = value;
        state.regionKnown = true;
      });
    });
    const text = document.createElement('span');
    text.textContent = label + ' · ' + window.Shop.formatKr(ore);
    wrap.append(radio, text);
    return wrap;
  }

  function totalRow(label, value, grand) {
    const row = document.createElement('div');
    if (grand) row.className = 'grand';
    const a = document.createElement('span');
    a.textContent = label;
    const b = document.createElement('span');
    b.textContent = value;
    row.append(a, b);
    return row;
  }

  function stepper(label, symbol, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = symbol;
    button.setAttribute('aria-label', label);
    button.addEventListener('click', onClick);
    return button;
  }

  function textNode(value) {
    return document.createTextNode(value);
  }

  function countryKnown() {
    return state.regionKnown === true;
  }

  function paintBar(order) {
    const bar = document.querySelector('#kassa-bar');
    const show = Boolean(order && order.ok && !order.empty);
    if (!show) {
      const more = document.querySelector('#kassa-more');
      const toggle = document.querySelector('#kassa-toggle');
      if (more) more.hidden = true;
      if (toggle && toggle.setAttribute) toggle.setAttribute('aria-expanded', 'false');
      if (bar) {
        bar.hidden = true;
        bar.classList.remove('is-in');
        bar.classList.remove('is-open');
      }
      document.body.classList.remove('has-cart');
      if (dockCount) dockCount.textContent = '0 bokstäver';
      if (dockTotal) dockTotal.textContent = window.Shop.formatKr(0);
      measureBar();
      return;
    }
    const wasHidden = !bar || bar.hidden;
    if (bar) bar.hidden = false;
    const count = order.physical;
    if (dockCount) dockCount.textContent = count + (count === 1 ? ' bokstav' : ' bokstäver');
    let shippingOre = order.shippingOre;
    let totalOre = order.totalOre;
    if (!countryKnown()) {
      shippingOre = order.fullSet ? config.shipping.swedenFullSetOre : config.shipping.swedenLettersOre;
      totalOre = order.goodsOre + shippingOre;
    }
    const subEl = document.querySelector('#kassa-subtotal');
    const shipEl = document.querySelector('#kassa-shipping');
    if (subEl) subEl.textContent = window.Shop.formatKr(order.goodsOre);
    if (shipEl) shipEl.textContent = window.Shop.formatKr(shippingOre);
    if (dockTotal) dockTotal.textContent = window.Shop.formatKr(totalOre);
    const noteEl = document.querySelector('#kassa-ship-note');
    if (noteEl) {
      noteEl.textContent = 'Frakt inom Sverige, övriga Europa ' + window.Shop.formatKr(config.shipping.europeOre);
      noteEl.hidden = countryKnown();
    }
    const go = document.querySelector('#kassa-go');
    if (go) {
      if (!order.meetsMin) {
        const left = config.minLettersPerOrder - count;
        go.disabled = true;
        go.classList.add('is-quiet');
        go.textContent = 'Lägg till ' + left;
      } else if (!checkout.open) {
        go.disabled = true;
        go.classList.add('is-quiet');
        go.textContent = 'Kassan öppnar snart';
      } else {
        go.disabled = false;
        go.classList.remove('is-quiet');
        go.textContent = 'Till kassan';
      }
    }
    document.body.classList.add('has-cart');
    if (bar && wasHidden) slideIn(bar);
    measureBar();
  }

  function slideIn(bar) {
    bar.classList.remove('is-in');
    const arm = function () { bar.classList.add('is-in'); };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(arm);
    else arm();
  }

  function measureBar() {
    const root = document.documentElement;
    const bar = document.querySelector('#kassa-bar');
    if (!root || !root.style || typeof root.style.setProperty !== 'function') return;
    const apply = function () {
      const height = bar && !bar.hidden ? (bar.offsetHeight || 0) : 0;
      root.style.setProperty('--kassa-bar-height', height + 'px');
    };
    apply();
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(apply);
  }

  function setBarError(message) {
    const el = document.querySelector('#kassa-bar-status');
    if (!el) return;
    const text = message ? String(message) : '';
    el.textContent = text;
    el.hidden = text.length === 0;
    measureBar();
  }

  async function payNow() {
    const live = document.querySelector('#kassa-status');
    const go = document.querySelector('#kassa-go');
    if (paying) return;
    setBarError('');
    if (!checkout.open) {
      const message = 'Kassan öppnar snart';
      if (live) live.textContent = message;
      setBarError(message);
      return;
    }
    const order = currentOrder();
    if (!order.ok || !order.meetsMin) {
      const message = order.message || 'Minst ' + config.minLettersPerOrder + ' bokstäver per beställning.';
      if (live) live.textContent = message;
      setBarError(message);
      return;
    }
    paying = true;
    if (live) live.textContent = 'Öppnar kassan…';
    if (go) go.textContent = 'Öppnar kassan…';
    trackShop('InitiateCheckout', {
      value: order.totalOre / 100,
      currency: 'SEK',
      num_items: order.physical
    });
    try {
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload())
      });
      const data = await response.json();
      if (!response.ok || !data.ok || !data.url) {
        paying = false;
        const message = data.message || 'Kassan öppnar snart';
        if (live) live.textContent = message;
        setBarError(message);
        if (data.code === 'checkout_closed') checkout = { open: false, message: 'Kassan öppnar snart' };
        render();
        return;
      }
      location.href = data.url;
    } catch (err) {
      paying = false;
      const message = 'Kassan svarade inte. Försök igen om en stund.';
      if (live) live.textContent = message;
      setBarError(message);
      paintBar(currentOrder());
    }
  }

  function say(message) {
    if (statusEl) statusEl.textContent = message;
    const live = document.querySelector('#kassa-status');
    if (live) live.textContent = message;
  }

  function openCart() {
    drawer.hidden = false;
    document.body.classList.add('drawer-open');
    closeBtn.focus();
  }

  function closeCart() {
    drawer.hidden = true;
    document.body.classList.remove('drawer-open');
    openBtn.focus();
  }

  function readIncomingName() {
    const params = new URLSearchParams(location.search);
    if (params.has('namn')) return params.get('namn') || '';
    let path = location.pathname;
    try { path = decodeURIComponent(path); } catch (err) { /* keep raw */ }
    const match = path.match(/^\/namn\/([^/]+)\/?$/);
    if (!match) return '';
    try { return decodeURIComponent(match[1]); } catch (err) { return match[1]; }
  }

  function rememberName(value) {
    const url = new URL(location.href);
    if (value) url.searchParams.set('namn', value);
    else url.searchParams.delete('namn');
    const next = '/' + (url.search ? url.search : '');
    history.replaceState(null, '', next);
  }
})();
