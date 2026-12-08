(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.Shop = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const ALPHABET = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', 'Å', 'Ä', 'Ö'];
  const ALPHA = new Set(ALPHABET);

  function parseName(input) {
    const raw = String(input == null ? '' : input);
    const normalized = raw.normalize('NFC');
    const letters = [];
    const skipped = [];
    for (const ch of normalized) {
      if (/[\s'’-]/.test(ch) || ch === '‐' || ch === '–' || ch === '—') continue;
      const upper = ch.toLocaleUpperCase('sv-SE');
      if ([...upper].length !== 1) {
        skipped.push(ch);
        continue;
      }
      if (ALPHA.has(upper)) letters.push(upper);
      else skipped.push(ch);
    }
    return { letters, skipped };
  }

  function formatKr(ore) {
    const value = Number(ore) / 100;
    const whole = Number.isInteger(value);
    return new Intl.NumberFormat('sv-SE', {
      style: 'currency',
      currency: 'SEK',
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2
    }).format(value);
  }

  function describeQty(qty, byLetter) {
    const parts = [];
    for (const letter of ALPHABET) {
      const n = qty[letter];
      if (!n) continue;
      const animal = byLetter.get(letter) && byLetter.get(letter).animal;
      parts.push(animal ? letter + ' ' + animal + ' × ' + n : letter + ' × ' + n);
    }
    return parts.join(', ');
  }

  function shippingLabel(order, config) {
    const estimate = config.shipping && config.shipping.estimates ? ', uppskattning' : '';
    if (order.region === 'europe') return 'Övriga Europa' + estimate;
    if (order.fullSet) return 'PostNord Sverige, hela setet' + estimate;
    const grams = config.shipping.swedenLettersMaxGrams;
    const weight = grams ? ', under ' + grams + ' g' : '';
    return 'PostNord Sverige' + weight + estimate;
  }

  function fail(code, message) {
    return { ok: false, code: code, message: message };
  }

  function buildOrder(input, config, catalog) {
    const list = Array.isArray(catalog) ? catalog : [];
    const byLetter = new Map(list.map(function (item) { return [item.letter, item]; }));
    const src = input || {};
    const qty = {};
    const rows = Array.isArray(src.letters) ? src.letters : [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!row || typeof row !== 'object') return fail('bad_cart', 'Kundvagnen kunde inte läsas.');
      const parsed = parseName(row.letter);
      if (parsed.letters.length !== 1 || parsed.skipped.length > 0) {
        return fail('bad_letter', 'En bokstav i korgen finns inte i alfabetet.');
      }
      const letter = parsed.letters[0];
      if (!byLetter.has(letter)) return fail('bad_letter', 'En bokstav i korgen finns inte i alfabetet.');
      if (!Number.isInteger(row.qty) || row.qty < 1) return fail('bad_cart', 'Antalet bokstäver stämmer inte.');
      qty[letter] = (qty[letter] || 0) + row.qty;
    }

    const count = Object.values(qty).reduce(function (sum, n) { return sum + n; }, 0);
    if (Object.values(qty).some(function (n) { return n > config.maxPerLetter; }) || count > config.maxLettersPerOrder) {
      return fail('too_many', 'För många bokstäver i samma beställning.');
    }

    if (src.region !== 'sweden' && src.region !== 'europe') {
      return fail('region', 'Välj Sverige eller övriga Europa.');
    }

    const fullSet = src.fullSet === true;
    const region = src.region;
    const names = (Array.isArray(src.names) ? src.names : [])
      .map(function (name) { return String(name).trim(); })
      .filter(Boolean)
      .slice(0, 8)
      .map(function (name) { return name.slice(0, 40); });

    const estimates = Boolean(config.shipping && config.shipping.estimates);

    if (!fullSet && count === 0) {
      return {
        ok: true,
        empty: true,
        qty: qty,
        count: 0,
        fullSet: false,
        region: region,
        names: names,
        packageApplies: false,
        lettersOre: 0,
        fullSetOre: 0,
        goodsOre: 0,
        shippingOre: 0,
        totalOre: 0,
        meetsMin: false,
        physical: 0,
        lineItems: [],
        summary: '',
        shippingLabel: shippingLabel({ region: region, fullSet: false }, config),
        estimates: estimates
      };
    }

    const packageCfg = config.namePackage;
    const packageApplies = count > 0 && packageCfg && packageCfg.when === 'exact' && count === packageCfg.letterCount;
    const lettersOre = packageApplies ? packageCfg.priceOre : count * config.letterPriceOre;
    const fullSetOre = fullSet ? config.fullSetPriceOre : 0;
    const goodsOre = lettersOre + fullSetOre;
    const physical = count + (fullSet ? list.length : 0);
    const meetsMin = physical >= config.minLettersPerOrder;
    const shippingOre = region === 'europe'
      ? config.shipping.europeOre
      : (fullSet ? config.shipping.swedenFullSetOre : config.shipping.swedenLettersOre);

    const lineItems = [];
    if (packageApplies) {
      const titleNames = names.length ? names.join(', ') : describeQty(qty, byLetter);
      lineItems.push({
        name: (packageCfg.label + ': ' + titleNames).slice(0, 120),
        description: describeQty(qty, byLetter).slice(0, 400),
        unitAmount: packageCfg.priceOre,
        quantity: 1
      });
    } else {
      ALPHABET.forEach(function (letter) {
        if (!qty[letter]) return;
        const info = byLetter.get(letter);
        const animal = info && info.animal ? ', ' + info.animal : '';
        lineItems.push({
          name: 'Bokstav ' + letter + animal,
          description: 'CNC-skuren björkplywood, UV-tryck.',
          unitAmount: config.letterPriceOre,
          quantity: qty[letter],
          imageFile: info && info.file ? info.file : null
        });
      });
    }
    if (fullSet) {
      lineItems.push({
        name: config.fullSetLabel,
        description: 'Alla ' + list.length + ' bokstäver, A till Ö.',
        unitAmount: config.fullSetPriceOre,
        quantity: 1
      });
    }

    const summaryParts = [];
    if (count) summaryParts.push(describeQty(qty, byLetter));
    if (names.length) summaryParts.push('Namn: ' + names.join(', '));
    if (fullSet) summaryParts.push(config.fullSetLabel);
    if (packageApplies) summaryParts.push(packageCfg.label);

    return {
      ok: true,
      empty: false,
      qty: qty,
      count: count,
      fullSet: fullSet,
      region: region,
      names: names,
      packageApplies: packageApplies,
      lettersOre: lettersOre,
      fullSetOre: fullSetOre,
      goodsOre: goodsOre,
      shippingOre: shippingOre,
      totalOre: goodsOre + shippingOre,
      meetsMin: meetsMin,
      physical: physical,
      lineItems: lineItems,
      summary: summaryParts.join(' · '),
      shippingLabel: shippingLabel({ region: region, fullSet: fullSet }, config),
      estimates: estimates
    };
  }

  function publicOrigin(config) {
    return 'https://' + config.publicDomain;
  }

  function exampleNameLine(config, letterCount) {
    const n = letterCount == null ? 4 : letterCount;
    const goods = n * config.letterPriceOre;
    const ship = config.shipping.swedenLettersOre;
    return 'Namn med ' + n + ' bokstäver: ' + formatKr(goods) + ' + ' + formatKr(ship) + ' frakt';
  }

  function deliveryKind(backorderFlags) {
    if (!Array.isArray(backorderFlags) || backorderFlags.length === 0) return 'unknown';
    if (backorderFlags.every(Boolean)) return 'backorder';
    if (backorderFlags.some(Boolean)) return 'mixed';
    return 'stock';
  }

  function deliveryText(kind) {
    if (kind === 'stock') return 'Leveranstid: 1–2 veckor';
    if (kind === 'backorder') return 'Leveranstid: 2–3 veckor';
    return 'Leveranstid: 1–2 veckor för varor i lager, 2–3 veckor för beställningsvaror';
  }

  return {
    ALPHABET: ALPHABET,
    parseName: parseName,
    formatKr: formatKr,
    buildOrder: buildOrder,
    shippingLabel: shippingLabel,
    publicOrigin: publicOrigin,
    exampleNameLine: exampleNameLine,
    deliveryKind: deliveryKind,
    deliveryText: deliveryText
  };
});
