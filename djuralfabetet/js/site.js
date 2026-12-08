(async function () {
  document.querySelectorAll('[data-photo]').forEach(function (slot) {
    const path = slot.getAttribute('data-photo');
    const photo = slot.querySelector('.slot-photo');
    const standIn = slot.querySelector('.slot-letters');
    if (!path || !photo || !standIn) return;
    const probe = new Image();
    probe.onload = function () {
      photo.src = path;
      photo.hidden = false;
      standIn.hidden = true;
    };
    probe.src = path;
  });

  let config;
  try {
    config = await fetch('/shop.config.json').then(function (response) { return response.json(); });
  } catch (err) {
    return;
  }
  window.__SHOP_CONFIG = config;

  const prices = {
    letter: config.letterPriceOre,
    namePackage: config.namePackage.priceOre,
    fullSet: config.fullSetPriceOre,
    shipSeLetters: config.shipping.swedenLettersOre,
    shipSeSet: config.shipping.swedenFullSetOre,
    shipEu: config.shipping.europeOre
  };

  document.querySelectorAll('[data-price]').forEach(function (el) {
    const key = el.getAttribute('data-price');
    if (key === 'min') el.textContent = String(config.minLettersPerOrder);
    else if (key === 'packageCount') el.textContent = String(config.namePackage.letterCount);
    else if (key === 'grams') el.textContent = String(config.shipping.swedenLettersMaxGrams);
    else if (prices[key] != null && window.Shop) el.textContent = window.Shop.formatKr(prices[key]);
  });

  if (window.Shop && window.Shop.exampleNameLine) {
    document.querySelectorAll('[data-example-price]').forEach(function (el) {
      el.textContent = window.Shop.exampleNameLine(config);
    });
  }

  document.querySelectorAll('[data-ship-note]').forEach(function (el) {
    if (config.shipping.estimates) el.textContent = config.shipping.note;
  });

  document.querySelectorAll('[data-email]').forEach(function (el) {
    el.textContent = config.contactEmail;
    if (el.tagName === 'A') el.href = 'mailto:' + config.contactEmail;
  });

  const count = document.querySelector('[data-cart-count]');
  if (count) {
    try {
      const saved = JSON.parse(localStorage.getItem('djuralfabetet.cart.v1') || '{}');
      const letters = saved.letters || {};
      const n = Object.keys(letters).reduce(function (sum, key) {
        return sum + Number(letters[key] || 0);
      }, 0);
      count.textContent = String(n + (saved.fullSet ? 29 : 0));
    } catch (err) {
      count.textContent = '0';
    }
  }
})();
