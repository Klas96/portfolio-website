const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Shop = require('../js/shop-logic');

const root = path.join(__dirname, '..');
const config = require('../shop.config.json');
const catalog = require('../letters.json').letters;

function order(partial) {
  return Shop.buildOrder(Object.assign({
    letters: [],
    names: [],
    fullSet: false,
    region: 'sweden'
  }, partial), config, catalog);
}

test('public domain and prices live in the config', function () {
  assert.equal(config.publicDomain, 'djuralfabetet.se');
  assert.equal(Shop.publicOrigin(config), 'https://djuralfabetet.se');
  assert.equal(config.contactEmail, 'hej@djuralfabetet.se');
  assert.equal(config.publicDomain.endsWith('.es'), false);
  assert.equal(config.letterPriceOre, 8900);
  assert.equal(config.minLettersPerOrder, 3);
  assert.equal(config.namePackage, undefined);
  assert.equal(JSON.stringify(config).includes('399'), false);
  assert.equal(/namnpaket/i.test(JSON.stringify(config)), false);
  assert.equal(config.fullSetPriceOre, 189500);
  assert.equal(29 * config.letterPriceOre, 258100);
  assert.equal(29 * config.letterPriceOre - config.fullSetPriceOre, 68600);
  assert.equal(config.shipping.estimates, true);
  assert.equal(config.shipping.swedenLettersOre, 6900);
  assert.equal(config.shipping.swedenLettersMaxGrams, 500);
  assert.equal(config.shipping.swedenFullSetOre, 9000);
  assert.equal(config.shipping.europeOre, 35000);
});

test('four-letter example uses the letter price and Sweden shipping', function () {
  const line = Shop.exampleNameLine(config);
  const visible = line.replace(/\u00a0/g, ' ');
  assert.equal(4 * config.letterPriceOre, 35600);
  assert.equal(config.shipping.swedenLettersOre, 6900);
  assert.equal(visible, 'Namn med 4 bokstäver: 356 kr + 69 kr frakt');
  assert.equal(line.includes('399'), false);
  const six = Shop.exampleNameLine(config, 6).replace(/\u00a0/g, ' ');
  assert.equal(six, 'Namn med 6 bokstäver: 534 kr + 69 kr frakt');
  assert.equal(six.includes('399'), false);
  assert.equal(Shop.deliveryKind(null), 'unknown');
  assert.equal(Shop.deliveryKind([]), 'unknown');
  assert.equal(Shop.deliveryKind([false, false]), 'stock');
  assert.equal(Shop.deliveryKind([true]), 'backorder');
  assert.equal(Shop.deliveryKind([false, true]), 'mixed');
  assert.equal(Shop.deliveryText('stock'), 'Leveranstid: 1–2 veckor');
  assert.equal(Shop.deliveryText('backorder'), 'Leveranstid: 2–3 veckor');
  const both = 'Leveranstid: 1–2 veckor för varor i lager, 2–3 veckor för beställningsvaror';
  assert.equal(Shop.deliveryText('unknown'), both);
  assert.equal(Shop.deliveryText('mixed'), both);
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const shop = fs.readFileSync(path.join(root, 'js', 'shop.js'), 'utf8');
  const om = fs.readFileSync(path.join(root, 'om.html'), 'utf8');
  const mount = 'Sätts upp på väggen med häftmassa eller dubbelhäftande tejp.';
  assert.equal(index.includes(visible), true);
  assert.equal(index.includes('399'), false);
  assert.equal(/namnpaket/i.test(index), false);
  assert.equal(index.includes('data-price="namePackage"'), false);
  assert.equal(index.includes('data-price="packageCount"'), false);
  assert.equal(shop.includes('namePackage'), false);
  assert.equal(shop.includes('namnpaket'), false);
  assert.equal(shop.includes('399'), false);
  assert.equal(index.includes('>Skriv ditt barns namn<'), true);
  assert.equal(index.indexOf('id="skriv-namn"') < index.indexOf('class="frame hero"'), true);
  assert.equal(index.indexOf('id="namn"') < index.indexOf('id="grid"'), true);
  const addAt = index.indexOf('id="add-name"');
  const setAt = index.indexOf('id="add-set"');
  const deadline = 'Beställ senast 16/12 för leverans före jul (gäller bokstäver i lager)';
  assert.equal(index.indexOf(both, addAt) > addAt, true);
  assert.equal(index.indexOf(mount, addAt) > index.indexOf(both, addAt), true);
  assert.equal(index.indexOf(deadline, addAt), -1);
  assert.equal(index.indexOf(both, setAt) > setAt, true);
  assert.equal(index.indexOf(mount, setAt) > index.indexOf(both, setAt), true);
  assert.equal(index.indexOf(deadline, setAt), -1);
  assert.equal(index.includes(deadline), false);
  assert.equal(index.includes('id="testlage"'), true);
  assert.equal(index.includes('Fraktpriserna är uppskattningar och kan ändras'), false);
  assert.equal(index.includes('data-ship-note'), false);
  assert.equal(shop.includes('config.shipping.note'), false);
  assert.equal(shop.includes(mount), true);
  const gridFn = shop.slice(shop.indexOf('function renderGrid'), shop.indexOf('function renderCart'));
  assert.equal(gridFn.includes('Beställningsvara'), false);
  assert.equal(gridFn.includes('häftmassa'), false);
  assert.equal(om.includes('Bokstäver att hålla i'), false);
  assert.equal(om.includes('hålla i'), false);
  assert.equal(om.includes('konfigurationsfil'), false);
  assert.equal(om.includes('på väggen'), true);
  assert.equal(om.includes('barnrummet'), true);
  assert.equal(om.includes('inte en leksak'), true);
  assert.equal(shop.includes(deadline), false);
  assert.equal(shop.includes('CHRISTMAS_LINE'), false);
  assert.equal(fs.readFileSync(path.join(root, 'frakt.html'), 'utf8').includes(deadline), false);
});

test('christmas order deadline is gone and ordinary delivery times stay', function () {
  const sentence = 'Beställ senast 16/12 för leverans före jul (gäller bokstäver i lager)';
  const stock = 'Leveranstid: 1–2 veckor';
  const made = 'Leveranstid: 2–3 veckor';
  const both = 'Leveranstid: 1–2 veckor för varor i lager, 2–3 veckor för beställningsvaror';
  const logic = fs.readFileSync(path.join(root, 'js', 'shop-logic.js'), 'utf8');
  const terms = fs.readFileSync(path.join(root, 'kopvillkor.html'), 'utf8');
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.equal(logic.includes(stock), true);
  assert.equal(logic.includes(made), true);
  assert.equal(logic.includes(both), true);
  assert.equal(index.includes(both), true);
  assert.equal(index.includes('id="leveranstid"'), true);
  assert.equal(index.includes('id="set-leveranstid"'), true);
  assert.equal(terms.includes('Varor som finns i lager skickar vi inom 1–2 veckor. Beställningsvaror tillverkas när du har beställt och skickas inom 2–3 veckor.'), true);
  assert.equal(terms.includes('före jul'), false);
  function walk(dir) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (entry) {
      if (entry.name === 'node_modules' || entry.name === 'images' || entry.name === 'fonts' || entry.name === 'test') return;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        return;
      }
      if (!/\.(html|js|json|css|txt|xml|md)$/.test(entry.name)) return;
      const text = fs.readFileSync(full, 'utf8');
      assert.equal(text.includes(sentence), false, full);
      assert.equal(text.includes('16/12'), false, full);
      assert.equal(/16 december/i.test(text), false, full);
      assert.equal(/leverans före jul/i.test(text), false, full);
      assert.equal(text.includes('10/12'), false, full);
      assert.equal(/10 december/i.test(text), false, full);
      assert.equal(text.includes('sista beställningsdag'), false, full);
      text.split(/\n/).forEach(function (line) {
        if (/beställningsvar/i.test(line)) {
          assert.equal(/före jul|julafton/i.test(line), false, full + ': ' + line);
        }
      });
    });
  }
  walk(root);
});

test('MAJA is four letters and two A', function () {
  assert.deepEqual(Shop.parseName('MAJA').letters, ['M', 'A', 'J', 'A']);
  assert.deepEqual(Shop.parseName('maja').letters, ['M', 'A', 'J', 'A']);
  assert.deepEqual(Shop.parseName('Maja').letters, ['M', 'A', 'J', 'A']);
});

test('Å Ä Ö stay themselves in names and URLs', function () {
  assert.deepEqual(Shop.parseName('Måja').letters, ['M', 'Å', 'J', 'A']);
  assert.deepEqual(Shop.parseName('måja').letters, ['M', 'Å', 'J', 'A']);
  assert.deepEqual(Shop.parseName('ÅÄÖ').letters, ['Å', 'Ä', 'Ö']);
  assert.deepEqual(Shop.parseName('åäö').letters, ['Å', 'Ä', 'Ö']);
  assert.deepEqual(Shop.parseName('A\u030A').letters, ['Å']);
  assert.deepEqual(Shop.parseName('a\u0308').letters, ['Ä']);
  assert.deepEqual(Shop.parseName('o\u0308').letters, ['Ö']);
  assert.equal(Shop.parseName('Å').letters.includes('A'), false);
  assert.equal(Shop.parseName('Ä').letters.includes('A'), false);
  assert.equal(Shop.parseName('Ö').letters.includes('O'), false);
  const fromUrl = new URL('https://djuralfabetet.se/?namn=' + encodeURIComponent('MÅJA')).searchParams.get('namn');
  assert.deepEqual(Shop.parseName(fromUrl).letters, ['M', 'Å', 'J', 'A']);
  const pathName = decodeURIComponent('/namn/' + encodeURIComponent('ÅÄÖ'));
  assert.equal(pathName, '/namn/ÅÄÖ');
  assert.deepEqual(Shop.parseName('ÅÄÖ').letters, ['Å', 'Ä', 'Ö']);
});

test('accents are not stripped into other letters', function () {
  const parsed = Shop.parseName('Béø');
  assert.deepEqual(parsed.letters, ['B']);
  assert.deepEqual(parsed.skipped, ['é', 'ø']);
});

test('every letter costs the letter price, including a five-letter name', function () {
  const five = order({
    letters: [
      { letter: 'M', qty: 1 },
      { letter: 'A', qty: 2 },
      { letter: 'J', qty: 1 },
      { letter: 'S', qty: 1 }
    ],
    names: ['Majas']
  });
  assert.equal(five.count, 5);
  assert.equal(five.lettersOre, 5 * 8900);
  assert.equal(five.goodsOre, 5 * 8900);
  assert.equal(five.shippingOre, 6900);
  assert.equal(five.totalOre, 5 * 8900 + 6900);
  assert.equal(five.meetsMin, true);
  assert.equal(Object.prototype.hasOwnProperty.call(five, 'packageApplies'), false);
  const units = five.lineItems.reduce(function (sum, item) { return sum + item.quantity; }, 0);
  assert.equal(units, 5);
  five.lineItems.forEach(function (item) {
    assert.equal(item.unitAmount, 8900);
    assert.equal(item.name.startsWith('Bokstav '), true);
  });
  assert.equal(five.lineItems.some(function (item) { return item.quantity === 2 && item.name.indexOf('A') !== -1; }), true);

  const four = order({
    letters: [
      { letter: 'M', qty: 1 },
      { letter: 'A', qty: 2 },
      { letter: 'J', qty: 1 }
    ],
    names: ['MAJA']
  });
  assert.equal(four.count, 4);
  assert.equal(four.lettersOre, 4 * 8900);
  assert.equal(four.meetsMin, true);

  const two = order({ letters: [{ letter: 'B', qty: 2 }] });
  assert.equal(two.meetsMin, false);
  assert.equal(two.lettersOre, 2 * 8900);
  assert.equal(two.lineItems[0].unitAmount, 8900);
  assert.equal(two.lineItems[0].quantity, 2);

  const six = order({ letters: [{ letter: 'A', qty: 6 }] });
  assert.equal(six.lettersOre, 6 * 8900);
  assert.equal(six.lineItems.length, 1);
  assert.equal(six.lineItems[0].unitAmount, 8900);
  assert.equal(six.lineItems[0].quantity, 6);
});

test('full set and europe shipping come from the config', function () {
  const set = order({ fullSet: true });
  assert.equal(set.fullSetOre, 189500);
  assert.equal(set.goodsOre, 189500);
  assert.equal(set.lineItems.length, 1);
  assert.equal(set.lineItems[0].unitAmount, 189500);
  assert.equal(set.lineItems[0].quantity, 1);
  assert.equal(set.totalOre, 189500 + 9000);
  assert.equal(set.shippingOre, 9000);
  assert.equal(set.meetsMin, true);
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.equal(index.includes('1 895 kr'), true);
  assert.equal(index.includes('Du sparar 686 kr jämfört med 29 × 89 kr = 2 581 kr'), true);
  assert.equal(/1[\s\u00a0]100/.test(index), false);
  assert.equal(index.includes('1100'), false);
  assert.equal(set.shippingLabel.includes('uppskattning'), true);

  const abroad = order({
    letters: [{ letter: 'A', qty: 3 }],
    region: 'europe'
  });
  assert.equal(abroad.shippingOre, 35000);
  assert.equal(abroad.lettersOre, 3 * 8900);

  const both = order({
    letters: [{ letter: 'A', qty: 2 }],
    fullSet: true
  });
  assert.equal(both.shippingOre, 9000);
  assert.equal(both.meetsMin, true);
});

test('catalog has all 29 letters including Å Ä Ö and V val', function () {
  assert.equal(catalog.length, 29);
  const letters = catalog.map(function (item) { return item.letter; });
  assert.deepEqual(letters, Shop.ALPHABET);
  catalog.forEach(function (item) {
    const png = path.join(root, 'images', 'letters', item.file);
    assert.equal(fs.existsSync(png), true);
    assert.equal(fs.existsSync(png.replace(/\.png$/i, '.webp')), true);
    const header = Buffer.alloc(26);
    const fd = fs.openSync(png, 'r');
    fs.readSync(fd, header, 0, 26, 0);
    fs.closeSync(fd);
    assert.equal(header.readUInt32BE(16), 945, item.file);
    assert.equal(header.readUInt32BE(20), 945, item.file);
    assert.equal(header[25], 6, item.file);
  });
  const v = catalog.find(function (item) { return item.letter === 'V'; });
  assert.equal(v.animal, 'val');
  assert.equal(v.file, 'V.png');
  assert.equal(catalog.find(function (item) { return item.letter === 'Å'; }).animal, 'åsna');
  assert.equal(catalog.find(function (item) { return item.letter === 'Ä'; }).animal, 'älg');
  assert.equal(catalog.find(function (item) { return item.letter === 'Ö'; }).animal, 'örn');
});

test('letter picker uses the photographed letters', function () {
  const shop = fs.readFileSync(path.join(root, 'js', 'shop.js'), 'utf8');
  assert.equal(shop.includes("letter + ' som ' + info.animal + ' – träbokstav, foto'"), true);
  assert.equal(shop.includes("'/images/letter-photos/' + info.photo"), true);
  assert.equal(shop.includes('-600.webp 600w, '), true);
  assert.equal(shop.includes('-1200.jpg 1200w'), true);
  const expected = {
    A: '01_A_anka',
    K: '11_K_katt',
    L: '12_L_lejon',
    'Å': '27_AO_aosna',
    'Ä': '28_AE_aelg',
    'Ö': '29_OE_oern'
  };
  catalog.forEach(function (item) {
    assert.equal(/^[A-Za-z0-9_-]+$/.test(item.photo), true, item.letter);
    ['-600.webp', '-600.jpg', '-1200.webp', '-1200.jpg'].forEach(function (suffix) {
      const file = path.join(root, 'images', 'letter-photos', item.photo + suffix);
      assert.equal(fs.existsSync(file), true, file);
      assert.equal(fs.statSync(file).size > 1000, true, file);
    });
  });
  Object.keys(expected).forEach(function (letter) {
    assert.equal(catalog.find(function (item) { return item.letter === letter; }).photo, expected[letter]);
  });
  assert.equal(fs.existsSync(path.join(root, 'images', 'letters', 'K.png')), true);
  assert.equal(fs.existsSync(path.join(root, 'images', 'letters', 'Ö.png')), true);
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'css', 'shop.css'), 'utf8');
  const offer = index.slice(index.indexOf('class="offer"'), index.indexOf('class="site-footer"'));
  assert.equal(offer.includes('id="set-rubrik">Hela alfabetet<'), true);
  assert.equal(offer.includes('id="add-set"'), true);
  assert.equal(offer.includes('id="set-notice"'), false);
  assert.equal(index.includes('id="set-notice"'), false);
  const gridFn = shop.slice(shop.indexOf('function renderGrid'), shop.indexOf('function renderCart'));
  const cartFn = shop.slice(shop.indexOf('function renderCart'), shop.indexOf('function shipOption'));
  assert.equal(gridFn.includes('backorder'), false);
  assert.equal(gridFn.includes('Beställningsvara'), false);
  assert.equal(shop.includes('function paintStock'), false);
  assert.equal(shop.includes('.letter-btn .backorder'), false);
  assert.equal(cartFn.includes('letterBackorder(letter)'), true);
  assert.equal(cartFn.includes('setBackorder()'), true);
  assert.equal(cartFn.includes('note.className = \'backorder\''), true);
  assert.equal(cartFn.includes('note.textContent = backorderLabel'), true);
  const label = 'Beställningsvara – skickas inom 2–3 veckor';
  assert.equal(shop.includes("const backorderLabel = '" + label + "'"), true);
  assert.equal(shop.includes('Tillverkas på beställning, skickas inom 1–2 veckor'), false);
  assert.equal(shop.includes('längre leveranstid'), false);
  assert.equal(fs.readFileSync(path.join(root, 'lib', 'orders.js'), 'utf8').includes("'" + label + "'"), true);
  assert.equal(fs.readFileSync(path.join(root, 'lib', 'stock.js'), 'utf8').includes("const BACKORDER_LABEL = '" + label + "'"), true);
  assert.equal(offer.includes('Finns också på Etsy'), true);
  assert.equal(offer.includes('letter-strip'), false);
  assert.equal(offer.includes('quartet'), false);
  assert.equal(offer.includes('nar.jpg'), false);
  assert.equal(offer.includes('photo-slot'), false);
  assert.equal(offer.includes('11_K_katt'), false);
  assert.equal(index.includes('id="alla-rubrik">Hela alfabetet A–Ö'), true);
  assert.equal(index.includes('alla-vit-720.jpg'), true);
  assert.equal(css.includes('.letter-strip'), false);
});

const factorySentence = 'Bokstäverna fräses och trycks hos Artform Design i Västra Frölunda. Djuren trycks i färg på en skiva 6 mm plywood, och sedan fräser en CNC-maskin ut ett helt alfabet i taget. Varje beställning packas för hand.';

function withoutFactorySentence(text) {
  return text.split(factorySentence).join('');
}

test('the shop does not name Artform', function () {
  function walk(dir) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (entry) {
      if (entry.name === 'node_modules' || entry.name === 'test') return;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        return;
      }
      if (!/\.(html|js|json|css|svg|txt|md)$/.test(entry.name)) return;
      const text = fs.readFileSync(full, 'utf8');
      assert.equal(/artform/i.test(withoutFactorySentence(text)), false, full);
      if (full.endsWith(path.join('lib', 'orders.js'))) return;
      assert.equal(/moms/i.test(text), false, full);
    });
  }
  walk(root);
});

test('shop pages do not link the portfolio, Irma, or the podcast', function () {
  const html = ['index.html', 'om.html', 'frakt.html', 'kontakt.html', 'tack.html'].map(function (file) {
    return fs.readFileSync(path.join(root, file), 'utf8');
  }).join('\n');
  assert.equal(html.includes('irma'), false);
  assert.equal(html.includes('podcast'), false);
  assert.equal(html.includes('https://klasholmgren.se'), false);
  assert.equal(/artform/i.test(withoutFactorySentence(html)), false);
  assert.equal(/moms/i.test(html), false);
  assert.equal(html.includes('djuralfabet.es'), false);
  assert.equal(html.includes('djuralfabet.se'), false);
  assert.equal(html.includes('hej@djuralfabetet.se'), true);
  assert.equal(html.includes('https://www.etsy.com/shop/Djuralfabetet'), true);
  assert.equal(html.includes('Finns också på Etsy'), true);
  assert.equal(html.includes('djuralfabet@klasholmgren.se'), false);
  const pages = {
    'index.html': 'https://djuralfabetet.se/',
    'om.html': 'https://djuralfabetet.se/om.html',
    'frakt.html': 'https://djuralfabetet.se/frakt.html',
    'kontakt.html': 'https://djuralfabetet.se/kontakt.html',
    'tack.html': 'https://djuralfabetet.se/tack.html',
    'kopvillkor.html': 'https://djuralfabetet.se/kopvillkor.html',
    'integritetspolicy.html': 'https://djuralfabetet.se/integritetspolicy.html'
  };
  Object.keys(pages).forEach(function (file) {
    const page = fs.readFileSync(path.join(root, file), 'utf8');
    const origin = pages[file];
    assert.equal(page.includes('<link rel="canonical" href="' + origin + '">'), true, file);
    assert.equal(page.includes('<meta property="og:url" content="' + origin + '">'), true, file);
  });
  const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  assert.equal(vercel.redirects, undefined);
  assert.equal(JSON.stringify(vercel).includes('djuralfabetet.se'), false);
});

test('shop pages self-host Fraunces and Outfit and load Google Ads only from the consent script', function () {
  function walk(dir) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (entry) {
      if (entry.name === 'node_modules' || entry.name === 'test' || entry.name === 'fonts') return;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        return;
      }
      if (!/\.(html|js|json|css|svg)$/.test(entry.name)) return;
      const text = fs.readFileSync(full, 'utf8');
      assert.equal(/googleapis|gstatic|google-analytics|fonts\.google/i.test(text), false, full);
      const adsLoader = full.endsWith(path.join('js', 'tracking.js'));
      if (!adsLoader) assert.equal(/googletagmanager/i.test(text), false, full);
    });
  }
  walk(root);
  const fonts = fs.readFileSync(path.join(root, 'css', 'fonts.css'), 'utf8');
  assert.equal(/googleapis|gstatic|fonts\.google/i.test(fonts), false);
  assert.equal(fonts.includes('font-display: swap'), true);
  ['fraunces-latin.woff2', 'fraunces-latin-ext.woff2', 'outfit-latin.woff2', 'outfit-latin-ext.woff2'].forEach(function (file) {
    assert.equal(fonts.includes('/fonts/' + file), true, file);
    const buf = fs.readFileSync(path.join(root, 'fonts', file));
    assert.equal(buf.slice(0, 4).toString('ascii'), 'wOF2', file);
  });
  ['index.html', 'om.html', 'frakt.html', 'kontakt.html', 'tack.html', 'kopvillkor.html', 'integritetspolicy.html'].forEach(function (file) {
    const page = fs.readFileSync(path.join(root, file), 'utf8');
    assert.equal(page.includes('<link rel="stylesheet" href="/css/fonts.css">'), true, file);
  });
});

test('legal pages keep the seller line editable and the cart names both policies', function () {
  const terms = fs.readFileSync(path.join(root, 'kopvillkor.html'), 'utf8');
  const policy = fs.readFileSync(path.join(root, 'integritetspolicy.html'), 'utf8');
  const shop = fs.readFileSync(path.join(root, 'js', 'shop.js'), 'utf8');
  const checkout = fs.readFileSync(path.join(root, 'api', 'checkout.js'), 'utf8');
  assert.equal(terms.includes('<h1>Köpvillkor</h1>'), true);
  assert.equal(terms.includes('Varje beställning görs i ordning för hand. Varor som finns i lager skickar vi inom 1–2 veckor. Beställningsvaror tillverkas när du har beställt och skickas inom 2–3 veckor. Vi skickar inom Sverige och till övriga Europa. Paketet skickas till den adress du anger i kassan. Risken för varan går över på dig när du eller ditt ombud har tagit emot den.'), true);
  assert.equal(terms.includes('och vi skickar den inom 1–2 veckor'), false);
  assert.equal(terms.includes('Djuralfabetet drivs av enskild firma Klas Magnus Holmgren<br>\n      Organisationsnummer: 961117-0631'), true);
  assert.equal(policy.includes('<h1>Integritetspolicy</h1>'), true);
  assert.equal(policy.includes('Organisationsnummer'), false);
  [terms, policy].forEach(function (page) {
    assert.equal(page.includes('https://klasholmgren.se'), false);
    assert.equal(/artform/i.test(page), false);
    assert.equal(/moms/i.test(page), false);
    assert.equal(page.includes('djuralfabet.es'), false);
    assert.equal(page.includes('djuralfabet.se'), false);
    assert.equal(page.includes('podcast'), false);
  });
  assert.equal(shop.includes("terms.href = '/kopvillkor.html'"), true);
  assert.equal(shop.includes("privacy.href = '/integritetspolicy.html'"), true);
  assert.equal(shop.includes('Genom att betala godkänner du våra '), true);
  assert.equal(shop.includes("terms.textContent = 'köpvillkor'"), true);
  assert.equal(shop.includes("privacy.textContent = 'integritetspolicyn'"), true);
  assert.equal(checkout.includes('consent_collection'), false);
  ['index.html', 'om.html', 'frakt.html', 'kontakt.html', 'tack.html', 'lager.html', 'kopvillkor.html', 'integritetspolicy.html'].forEach(function (file) {
    const page = fs.readFileSync(path.join(root, file), 'utf8');
    assert.equal(page.includes('href="/kopvillkor.html"'), true, file);
    assert.equal(page.includes('href="/integritetspolicy.html"'), true, file);
  });
});

test('homepage shows the product photos without lazy-loading the hero', function () {
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const heroAlt = 'Träbokstäver som stavar DJUR ALFABET på vit bakgrund';
  const nameAlt = 'Namnet KLARA lagt med träbokstäver från Djuralfabetet på vit bakgrund';
  const setAlt = 'Alla 29 träbokstäver, A till Ö, på vit bakgrund';
  assert.equal(index.includes('property="og:image" content="https://djuralfabetet.se/images/og-image-v2.jpg"'), true);
  assert.equal(index.includes('name="twitter:image" content="https://djuralfabetet.se/images/og-image-v2.jpg"'), true);
  assert.equal(index.includes('property="og:image:width" content="1200"'), true);
  assert.equal(index.includes('property="og:image:height" content="630"'), true);
  assert.equal(index.includes('property="og:image:alt" content="Namnbokstäver i trä med djur som stavar ALEXANDER"'), true);
  assert.equal(index.includes('alt="' + heroAlt + '"'), true);
  assert.equal(index.includes('alt="' + nameAlt + '"'), true);
  assert.equal(index.includes('alt="' + setAlt + '"'), true);
  assert.equal(index.includes('id="namn-foto-rubrik">Lägg ditt barns namn'), true);
  assert.equal(index.includes('id="alla-rubrik">Hela alfabetet A–Ö'), true);
  assert.equal(index.includes('rel="preload" as="image"'), true);
  const hero = index.slice(index.indexOf('class="frame hero"'), index.indexOf('class="intro"'));
  const name = index.slice(index.indexOf('class="section name-photo"'), index.indexOf('id="byggaren"'));
  const alphabet = index.slice(index.indexOf('class="section alphabet-photo"'), index.indexOf('class="offer"'));
  assert.equal(hero.includes('loading="lazy"'), false);
  assert.equal(hero.includes('fetchpriority="high"'), true);
  assert.equal(hero.includes('type="image/webp"'), true);
  assert.equal(hero.includes('width="2400" height="1350"'), true);
  assert.equal(hero.includes('djuralfabet-vit-2400.webp'), true);
  assert.equal(hero.includes('hero-vit-'), false);
  assert.equal(hero.includes('klara-'), false);
  assert.equal(name.includes('loading="lazy"'), true);
  assert.equal(name.includes('klara-vit-1280.jpg'), true);
  assert.equal(name.includes('width="2400" height="1350"'), true);
  assert.equal(alphabet.includes('loading="lazy"'), true);
  assert.equal(alphabet.includes('type="image/webp"'), true);
  assert.equal(alphabet.includes('width="1500" height="1250"'), true);
  assert.equal(alphabet.includes('alla-vit-720.jpg'), true);
  assert.equal(index.includes('/images/photos/hero-vit-'), false);
  assert.equal(index.includes('/images/photos/djuralfabet-vit-'), true);
  assert.equal(/\/images\/photos\/klara-\d/.test(index), false);
  assert.equal(/\/images\/photos\/alla-\d/.test(index), false);
  ['djuralfabet-vit-640.webp', 'djuralfabet-vit-1800.webp', 'djuralfabet-vit-2400.jpg', 'klara-vit-640.webp', 'alla-vit-480.webp', 'alla-vit-1500.jpg'].forEach(function (file) {
    assert.equal(fs.existsSync(path.join(root, 'images', 'photos', file)), true, file);
  });
  const heroWebp = fs.statSync(path.join(root, 'images', 'photos', 'djuralfabet-vit-1800.webp'));
  assert.equal(heroWebp.size < 250 * 1024, true);
  assert.equal(index.includes('hej@djuralfabetet.se'), true);
  assert.equal(index.includes('1 895 kr'), true);
  assert.equal(index.split('https://www.etsy.com/shop/Djuralfabetet').length - 1, 2);
});

test('crawlers get the public pages and the homepage describes the letters', function () {
  const title = 'Djuralfabetet – namnbokstäver i trä med djur till barnrummet';
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.equal(index.includes('<title>' + title + '</title>'), true);
  assert.equal(index.includes('property="og:title" content="' + title + '"'), true);

  const pages = fs.readdirSync(root).filter(function (name) {
    return name.endsWith('.html') && name !== 'lager.html' && name !== 'tack.html';
  }).sort();
  assert.deepEqual(pages, ['frakt.html', 'index.html', 'integritetspolicy.html', 'kontakt.html', 'kopvillkor.html', 'om.html']);
  pages.forEach(function (file) {
    const page = fs.readFileSync(path.join(root, file), 'utf8');
    assert.equal(/<title>[^<]+<\/title>/.test(page), true, file);
    assert.equal(page.includes('<meta name="description" content="'), true, file);
    assert.equal(page.includes('content=""'), false, file);
  });

  const robots = fs.readFileSync(path.join(root, 'robots.txt'), 'utf8');
  assert.equal(robots.includes('User-agent: *'), true);
  assert.equal(robots.includes('Allow: /'), true);
  assert.equal(/disallow:/i.test(robots), false);
  assert.equal(robots.includes('Sitemap: https://djuralfabetet.se/sitemap.xml'), true);

  const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  const locs = sitemap.match(/<loc>[^<]+<\/loc>/g).map(function (loc) {
    return loc.replace(/<\/?loc>/g, '');
  }).sort();
  assert.deepEqual(locs, pages.map(function (file) {
    return file === 'index.html' ? 'https://djuralfabetet.se/' : 'https://djuralfabetet.se/' + file;
  }).sort());
  assert.equal(/lager|tack|\/api\/|\/namn\//i.test(sitemap), false);

  const block = index.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.equal(Boolean(block), true);
  const data = JSON.parse(block[1]);
  const graph = data['@graph'];
  assert.equal(graph.some(function (node) { return node['@type'] === 'Organization' && node.name === 'Djuralfabetet'; }), true);
  assert.equal(graph.some(function (node) { return node['@type'] === 'WebSite' && node.url === 'https://djuralfabetet.se/'; }), true);
  const product = graph.find(function (node) { return node['@type'] === 'Product'; });
  assert.equal(product.brand.name, 'Djuralfabetet');
  assert.equal(product.category, 'Dekoration');
  assert.equal(/dekoration till barnrummet, inte en leksak/i.test(product.description), true);
  assert.equal(/\btoy\b/i.test(product.description), false);
  assert.equal(/handgjord|handmade|lacker/i.test(JSON.stringify(product)), false);
  assert.equal(/aggregateRating|review/i.test(JSON.stringify(data)), false);
  assert.equal(product['@type'] === 'Toy', false);
  const letter = product.offers.find(function (offer) { return offer.price === '89.00'; });
  const alphabet = product.offers.find(function (offer) { return offer.name === 'Hela alfabetet A–Ö'; });
  assert.equal(letter.priceCurrency, 'SEK');
  assert.equal(letter.availability, 'https://schema.org/InStock');
  assert.equal(letter.eligibleQuantity.minValue, 3);
  assert.equal(alphabet.price, '1895.00');
  assert.equal(alphabet.priceCurrency, 'SEK');
  assert.equal(alphabet.availability, 'https://schema.org/InStock');
  assert.equal(/inte en leksak/i.test(alphabet.description), true);
});

test('factory section sits between the alphabet overview and the offer', function () {
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const alphabetAt = index.indexOf('id="alla-rubrik"');
  const factoryAt = index.indexOf('id="fabrik-rubrik">Så görs bokstäverna');
  const offerAt = index.indexOf('class="offer"');
  assert.equal(alphabetAt > 0 && factoryAt > alphabetAt && offerAt > factoryAt, true);
  const section = index.slice(factoryAt, offerAt);
  assert.equal(index.split(factorySentence).length, 2);
  assert.equal(section.includes(factorySentence), true);
  assert.equal(section.includes('Så tillverkas de'), false);
  assert.equal(section.includes('Bokstäverna tillverkas hos Artform Design.'), false);
  assert.equal(section.includes('Bokstäverna fräses ut ur 6 mm plywood'), false);
  assert.equal(section.includes('CNC-fräsen skär ut alfabetet.'), true);
  assert.equal(section.includes('Fräsen i arbete.'), true);
  assert.equal(section.includes('alt="En CNC-fräs skär ut hela djuralfabetet ur en skiva plywood"'), true);
  assert.equal(section.includes('aria-label="CNC-fräsen arbetar med ett alfabet"'), true);
  assert.equal(section.includes('width="2400" height="1224"'), true);
  assert.equal(section.includes('loading="lazy"'), true);
  assert.equal(section.includes('width="1280" height="720"'), true);
  assert.equal(section.includes('preload="metadata"'), true);
  assert.equal(section.includes('playsinline'), true);
  assert.equal(index.includes('prefers-reduced-motion'), true);
  assert.equal(section.includes('fabrik_fras'), false);
  assert.equal(index.includes('fabrik_fras'), false);
  ['640', '1280', '2400'].forEach(function (size) {
    assert.equal(section.includes('/images/fabrik/fabrik_skarmaskin-' + size + '.webp ' + size + 'w'), true, size);
    assert.equal(section.includes('/images/fabrik/fabrik_skarmaskin-' + size + '.jpg ' + size + 'w'), true, size);
    assert.equal(fs.existsSync(path.join(root, 'images', 'fabrik', 'fabrik_skarmaskin-' + size + '.webp')), true, size);
    assert.equal(fs.existsSync(path.join(root, 'images', 'fabrik', 'fabrik_skarmaskin-' + size + '.jpg')), true, size);
  });
  assert.equal(section.indexOf('fabrik_film-1280.webm') < section.indexOf('fabrik_film-1280.mp4'), true);
  assert.equal(section.includes('poster="/images/fabrik/fabrik_film-poster.jpg"'), true);
  ['fabrik_film-1280.mp4', 'fabrik_film-1280.webm', 'fabrik_film-poster.jpg'].forEach(function (file) {
    assert.equal(fs.existsSync(path.join(root, 'images', 'fabrik', file)), true, file);
    assert.equal(fs.statSync(path.join(root, 'images', 'fabrik', file)).size > 1000, true, file);
  });
});

test('checkout stays closed without the test key and ignores the live key', async function () {
  const previousLive = process.env.STRIPE_SECRET_KEY;
  const previousTest = process.env.STRIPE_SECRET_KEY_TEST;
  const previousEnv = process.env.VERCEL_ENV;
  delete process.env.VERCEL_ENV;
  process.env.STRIPE_SECRET_KEY = 'sk_live_should_not_be_used';
  delete process.env.STRIPE_SECRET_KEY_TEST;
  const handler = require('../api/checkout');
  const res = mock();
  await handler({ method: 'GET', headers: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.open, false);
  assert.equal(res.body.message, 'Kassan öppnar snart');

  process.env.STRIPE_SECRET_KEY_TEST = 'sk_live_also_closed';
  const liveInTestName = mock();
  await handler({ method: 'GET', headers: {} }, liveInTestName);
  assert.equal(liveInTestName.body.open, false);

  const post = mock();
  await handler({ method: 'POST', headers: {}, body: { letters: [{ letter: 'A', qty: 3 }], region: 'sweden', fullSet: false, names: [] } }, post);
  assert.equal(post.statusCode, 503);
  assert.equal(post.body.message, 'Kassan öppnar snart');

  process.env.STRIPE_SECRET_KEY_TEST = 'sk_test_123';
  const open = mock();
  await handler({ method: 'GET', headers: {} }, open);
  assert.equal(open.statusCode, 200);
  assert.equal(open.body.open, true);
  assert.equal(open.body.mode, 'test');

  if (previousLive) process.env.STRIPE_SECRET_KEY = previousLive;
  else delete process.env.STRIPE_SECRET_KEY;
  if (previousTest) process.env.STRIPE_SECRET_KEY_TEST = previousTest;
  else delete process.env.STRIPE_SECRET_KEY_TEST;
  if (previousEnv) process.env.VERCEL_ENV = previousEnv;
  else delete process.env.VERCEL_ENV;
});

test('webhook rejects a bad signature and accepts a pending event', async function () {
  const Stripe = require('stripe');
  const stripe = new Stripe('sk_test_123');
  const secret = 'whsec_test_secret';
  const previousLive = process.env.STRIPE_SECRET_KEY;
  const previousWebhook = process.env.STRIPE_WEBHOOK_SECRET;
  const previousTest = process.env.STRIPE_SECRET_KEY_TEST;
  const previousTestWebhook = process.env.STRIPE_WEBHOOK_SECRET_TEST;
  const previousEnv = process.env.VERCEL_ENV;
  delete process.env.VERCEL_ENV;
  process.env.STRIPE_SECRET_KEY = 'sk_live_should_not_be_used';
  process.env.STRIPE_WEBHOOK_SECRET = secret;
  delete process.env.STRIPE_SECRET_KEY_TEST;
  delete process.env.STRIPE_WEBHOOK_SECRET_TEST;
  const handler = require('../api/webhook');
  const closed = mock();
  await handler({ method: 'POST', headers: {}, rawBody: Buffer.from('{}') }, closed);
  assert.equal(closed.statusCode, 503);

  process.env.STRIPE_SECRET_KEY_TEST = 'sk_test_123';
  process.env.STRIPE_WEBHOOK_SECRET_TEST = secret;

  const bad = mock();
  await handler({
    method: 'POST',
    headers: { 'stripe-signature': 't=1,v1=dead' },
    rawBody: Buffer.from('{}')
  }, bad);
  assert.equal(bad.statusCode, 400);

  const payload = JSON.stringify({
    id: 'evt_test_pending',
    type: 'checkout.session.completed',
    data: { object: { id: 'cs_test_pending', payment_status: 'unpaid' } }
  });
  const header = stripe.webhooks.generateTestHeaderString({ payload: payload, secret: secret });
  const ok = mock();
  await handler({
    method: 'POST',
    headers: { 'stripe-signature': header },
    rawBody: Buffer.from(payload)
  }, ok);
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.body.pending, true);
  if (previousLive) process.env.STRIPE_SECRET_KEY = previousLive;
  else delete process.env.STRIPE_SECRET_KEY;
  if (previousWebhook) process.env.STRIPE_WEBHOOK_SECRET = previousWebhook;
  else delete process.env.STRIPE_WEBHOOK_SECRET;
  if (previousTest) process.env.STRIPE_SECRET_KEY_TEST = previousTest;
  else delete process.env.STRIPE_SECRET_KEY_TEST;
  if (previousTestWebhook) process.env.STRIPE_WEBHOOK_SECRET_TEST = previousTestWebhook;
  else delete process.env.STRIPE_WEBHOOK_SECRET_TEST;
  if (previousEnv) process.env.VERCEL_ENV = previousEnv;
  else delete process.env.VERCEL_ENV;
});

test('paid order is kept when the SMTP password is missing', async function () {
  const previousPassword = process.env.SMTP_PASSWORD;
  const previousDir = process.env.ORDERS_DIR;
  delete process.env.SMTP_PASSWORD;
  process.env.ORDERS_DIR = fs.mkdtempSync(path.join(require('os').tmpdir(), 'djuralfabet-orders-'));
  const { recordPaidOrder } = require('../lib/orders');
  const result = await recordPaidOrder({
    eventId: 'evt_no_smtp',
    sessionId: 'cs_no_smtp',
    email: 'kund@example.com',
    amountOre: 42500
  });
  assert.equal(result.stored, true);
  assert.equal(result.emailed, false);
  if (previousPassword) process.env.SMTP_PASSWORD = previousPassword;
  else delete process.env.SMTP_PASSWORD;
  if (previousDir) process.env.ORDERS_DIR = previousDir;
  else delete process.env.ORDERS_DIR;
});

test('paid order emails the customer and the shop copy', async function () {
  const previousPassword = process.env.SMTP_PASSWORD;
  const previousFrom = process.env.ORDER_FROM_EMAIL;
  process.env.SMTP_PASSWORD = 'not-the-real-password';
  process.env.ORDER_FROM_EMAIL = 'hej@djuralfabetet.se';
  const { sendOrderMail } = require('../lib/orders');
  const ordersSource = fs.readFileSync(path.join(root, 'lib', 'orders.js'), 'utf8');
  assert.equal(ordersSource.includes("const SHOP_ADDRESS = 'hej@djuralfabetet.se'"), true);
  assert.equal(ordersSource.includes('user: SHOP_ADDRESS'), true);
  assert.equal(ordersSource.includes("const SMTP_HOST = 'mailcluster.loopia.se'"), true);
  assert.equal(ordersSource.includes('const SMTP_PORT = 587'), true);
  assert.equal(ordersSource.includes('requireTLS: true'), true);
  assert.equal(ordersSource.includes('djuralfabet@klasholmgren.se'), false);
  const sent = [];
  const ok = await sendOrderMail({
    sessionId: 'cs_test_mail',
    email: 'kund@example.com',
    customerName: 'Test',
    amountOre: 42500,
    lines: 'Bokstav L, lejon × 1',
    summary: 'L',
    address: 'Testgatan 1',
    phone: '',
    shipping: 'sweden'
  }, async function (message) {
    sent.push(message);
    return 'msg-1';
  });
  assert.equal(ok, true);
  assert.equal(sent.length, 2);
  assert.equal(sent[0].from, 'hej@djuralfabetet.se');
  assert.equal(sent[0].replyTo, 'hej@djuralfabetet.se');
  assert.equal(sent[0].to, 'kund@example.com');
  assert.equal(sent[0].subject, 'Tack för din beställning hos Djuralfabetet');
  assert.equal(sent[0].text.includes('425'), true);
  assert.equal(sent[0].text.includes('Frågor: hej@djuralfabetet.se'), true);
  assert.equal(sent[0].text.includes('Momsbefriad enligt småföretagarundantaget'), true);
  assert.equal(sent[1].from, 'hej@djuralfabetet.se');
  assert.equal(sent[1].replyTo, 'hej@djuralfabetet.se');
  assert.equal(sent[1].to, 'hej@djuralfabetet.se');
  assert.equal(sent[1].text.includes('Momsbefriad enligt småföretagarundantaget'), true);
  assert.equal(sent[1].subject, 'Ny beställning cs_test_mail');
  assert.equal(sent[0].text.includes('Beställningsvara'), false);
  assert.equal(sent[1].text.includes('Beställningsvara'), false);
  assert.equal(JSON.stringify(sent).includes('djuralfabet@klasholmgren.se'), false);
  assert.equal(JSON.stringify(sent).includes('not-the-real-password'), false);
  delete process.env.ORDER_FROM_EMAIL;
  const fallback = [];
  await sendOrderMail({
    sessionId: 'cs_test_fallback',
    email: 'kund@example.com',
    amountOre: 8900
  }, async function (message) {
    fallback.push(message);
    return 'msg-fallback';
  });
  assert.equal(fallback[0].from, 'hej@djuralfabetet.se');
  assert.equal(fallback[0].replyTo, 'hej@djuralfabetet.se');
  assert.equal(fallback[1].from, 'hej@djuralfabetet.se');
  assert.equal(fallback[1].replyTo, 'hej@djuralfabetet.se');
  assert.equal(fallback[1].to, 'hej@djuralfabetet.se');
  if (previousPassword) process.env.SMTP_PASSWORD = previousPassword;
  else delete process.env.SMTP_PASSWORD;
  if (previousFrom) process.env.ORDER_FROM_EMAIL = previousFrom;
  else delete process.env.ORDER_FROM_EMAIL;
});

test('stock starts at 3 and a paid session decrements once', function () {
  const stock = require('../lib/stock');
  const state = stock.freshState();
  stock.ALPHABET.forEach(function (letter) {
    assert.equal(state.counts[letter], 3);
  });
  const letters = stock.saleDeltas({ stockQty: 'A:4,B:1', fullSet: false });
  assert.equal(letters.A, 4);
  assert.equal(letters.B, 1);
  assert.equal(letters.C, 0);
  const first = stock.applySale(state, 'cs_one', letters);
  assert.equal(first.applied, true);
  assert.equal(first.state.counts.A, -1);
  assert.equal(first.state.counts.B, 2);
  assert.equal(first.affected.length, 1);
  assert.equal(first.affected[0].letter, 'A');
  assert.equal(first.affected[0].left, -1);
  const again = stock.applySale(first.state, 'cs_one', letters);
  assert.equal(again.applied, false);
  assert.equal(again.state.counts.A, -1);
  assert.equal(again.affected[0].left, -1);

  const set = stock.saleDeltas({ stockQty: 'A:2', summary: 'ignored × 9', fullSet: true });
  assert.equal(set.A, 3);
  assert.equal(set.Ö, 1);
  const fromSummary = stock.saleDeltas({ summary: 'A anka × 2, Ö örn × 1', fullSet: false });
  assert.equal(fromSummary.A, 2);
  assert.equal(fromSummary.Ö, 1);

  assert.equal(stock.letterOnBackorder(3, 0), false);
  assert.equal(stock.letterOnBackorder(3, 3), false);
  assert.equal(stock.letterOnBackorder(3, 4), true);
  assert.equal(stock.letterOnBackorder(0, 0), true);
  const counts = stock.freshState().counts;
  assert.equal(stock.setOnBackorder(counts), false);
  counts.Ö = 0;
  assert.equal(stock.setOnBackorder(counts), true);
  assert.equal(stock.passwordsMatch('right', 'right'), true);
  assert.equal(stock.passwordsMatch('wrong', 'right'), false);
  assert.equal(stock.passwordsMatch('', 'right'), false);
});

test('seller mail lists backorder stock and the customer mail does not', async function () {
  const previousPassword = process.env.SMTP_PASSWORD;
  const previousFrom = process.env.ORDER_FROM_EMAIL;
  process.env.SMTP_PASSWORD = 'not-the-real-password';
  process.env.ORDER_FROM_EMAIL = 'hej@djuralfabetet.se';
  const { sendOrderMail } = require('../lib/orders');
  const sent = [];
  await sendOrderMail({
    sessionId: 'cs_backorder',
    email: 'kund@example.com',
    amountOre: 189500,
    lines: 'Hela djuralfabetet × 1',
    backorder: [{ letter: 'A', ordered: 1, left: -1 }, { letter: 'Ö', ordered: 1, left: 0 }]
  }, async function (message) {
    sent.push(message);
    return 'msg-2';
  });
  assert.equal(sent[0].to, 'kund@example.com');
  assert.equal(sent[0].from, 'hej@djuralfabetet.se');
  assert.equal(sent[0].replyTo, 'hej@djuralfabetet.se');
  assert.equal(sent[0].text.includes('Beställningsvara'), false);
  assert.equal(sent[1].to, 'hej@djuralfabetet.se');
  assert.equal(sent[1].from, 'hej@djuralfabetet.se');
  assert.equal(sent[1].replyTo, 'hej@djuralfabetet.se');
  assert.equal(sent[1].text.includes('Beställningsvara – skickas inom 2–3 veckor'), true);
  assert.equal(sent[1].text.includes('Tillverkas på beställning'), false);
  assert.equal(sent[1].text.includes('längre leveranstid'), false);
  assert.equal(sent[1].text.includes('A: lager kvar -1'), true);
  assert.equal(sent[1].text.includes('Ö: lager kvar 0'), true);
  if (previousPassword) process.env.SMTP_PASSWORD = previousPassword;
  else delete process.env.SMTP_PASSWORD;
  if (previousFrom) process.env.ORDER_FROM_EMAIL = previousFrom;
  else delete process.env.ORDER_FROM_EMAIL;
});

test('admin stock stays closed without ADMIN_PASSWORD', async function () {
  const previous = process.env.ADMIN_PASSWORD;
  delete process.env.ADMIN_PASSWORD;
  const handler = require('../api/lager');
  const closed = mock();
  await handler({ method: 'POST', body: { password: 'anything', counts: { A: 1 } } }, closed);
  assert.equal(closed.statusCode, 503);
  process.env.ADMIN_PASSWORD = 'test-admin';
  const denied = mock();
  await handler({ method: 'POST', body: { password: 'nope' } }, denied);
  assert.equal(denied.statusCode, 401);
  if (previous) process.env.ADMIN_PASSWORD = previous;
  else delete process.env.ADMIN_PASSWORD;
});

test('production uses live Stripe only when the live key and webhook secret are both set', async function () {
  const saved = {
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    STRIPE_SECRET_KEY_TEST: process.env.STRIPE_SECRET_KEY_TEST,
    STRIPE_WEBHOOK_SECRET_TEST: process.env.STRIPE_WEBHOOK_SECRET_TEST,
    VERCEL_ENV: process.env.VERCEL_ENV
  };
  const logs = [];
  const original = console.log;
  console.log = function () {
    logs.push(Array.from(arguments).join(' '));
    original.apply(console, arguments);
  };
  const liveKey = 'sk_live_example_key';
  const liveSecret = 'whsec_live_example';
  const testSecret = 'whsec_test_example';
  try {
    process.env.VERCEL_ENV = 'production';
    process.env.STRIPE_SECRET_KEY = liveKey;
    process.env.STRIPE_WEBHOOK_SECRET = liveSecret;
    process.env.STRIPE_SECRET_KEY_TEST = 'sk_test_123';
    process.env.STRIPE_WEBHOOK_SECRET_TEST = testSecret;
    const checkout = require('../api/checkout');
    const live = mock();
    await checkout({ method: 'GET', headers: {} }, live);
    assert.equal(live.body.open, true);
    assert.equal(live.body.mode, 'live');

    delete process.env.STRIPE_WEBHOOK_SECRET;
    const fallback = mock();
    await checkout({ method: 'GET', headers: {} }, fallback);
    assert.equal(fallback.body.mode, 'test');

    process.env.STRIPE_WEBHOOK_SECRET = liveSecret;
    process.env.VERCEL_ENV = 'preview';
    const preview = mock();
    await checkout({ method: 'GET', headers: {} }, preview);
    assert.equal(preview.body.mode, 'test');

    process.env.VERCEL_ENV = 'production';
    const Stripe = require('stripe');
    const stripe = new Stripe(liveKey);
    const webhook = require('../api/webhook');
    const payload = JSON.stringify({
      id: 'evt_live_pending',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_live_pending', payment_status: 'unpaid' } }
    });
    const liveHeader = stripe.webhooks.generateTestHeaderString({ payload: payload, secret: liveSecret });
    const accepted = mock();
    await webhook({
      method: 'POST',
      headers: { 'stripe-signature': liveHeader },
      rawBody: Buffer.from(payload)
    }, accepted);
    assert.equal(accepted.statusCode, 200);
    assert.equal(accepted.body.pending, true);

    const testHeader = stripe.webhooks.generateTestHeaderString({ payload: payload, secret: testSecret });
    const rejected = mock();
    await webhook({
      method: 'POST',
      headers: { 'stripe-signature': testHeader },
      rawBody: Buffer.from(payload)
    }, rejected);
    assert.equal(rejected.statusCode, 400);

    const joined = logs.join('\n');
    assert.equal(joined.includes('STRIPE_MODE live'), true);
    assert.equal(joined.includes('STRIPE_MODE test'), true);
    assert.equal(joined.includes(liveKey), false);
    assert.equal(joined.includes('whsec'), false);
    assert.equal(joined.includes(liveSecret), false);
    assert.equal(joined.includes(testSecret), false);
  } finally {
    console.log = original;
    Object.keys(saved).forEach(function (name) {
      if (saved[name]) process.env[name] = saved[name];
      else delete process.env[name];
    });
  }
});

test('checkout keeps shipping, phone, and the test banner rule', function () {
  const checkout = fs.readFileSync(path.join(root, 'api', 'checkout.js'), 'utf8');
  const shop = fs.readFileSync(path.join(root, 'js', 'shop.js'), 'utf8');
  const orders = fs.readFileSync(path.join(root, 'lib', 'orders.js'), 'utf8');
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.equal(checkout.includes('shipping_address_collection'), true);
  assert.equal(checkout.includes('phone_number_collection'), true);
  assert.equal(checkout.includes('automatic_tax'), false);
  assert.equal(/moms/i.test(checkout), false);
  assert.equal(checkout.includes('namePackage'), false);
  assert.equal(checkout.includes('packageApplies'), false);
  assert.equal(checkout.includes("package:"), false);
  const logic = fs.readFileSync(path.join(root, 'js', 'shop-logic.js'), 'utf8');
  const site = fs.readFileSync(path.join(root, 'js', 'site.js'), 'utf8');
  const frakt = fs.readFileSync(path.join(root, 'frakt.html'), 'utf8');
  [checkout, logic, site, frakt, orders].forEach(function (source) {
    assert.equal(source.includes('399'), false);
    assert.equal(/namnpaket/i.test(source), false);
  });
  assert.equal(shop.includes('Minst \' + config.minLettersPerOrder + \' bokstäver per beställning. Du har \' + order.count'), true);
  assert.equal(checkout.includes('Minst \' + config.minLettersPerOrder + \' bokstäver per beställning.'), true);
  assert.equal(shop.includes("checkout.mode === 'test'"), true);
  assert.equal(index.includes('id="testlage" hidden'), true);
  assert.equal(orders.includes('Momsbefriad enligt småföretagarundantaget'), true);
});

test('name preview does not wait for checkout or stock', async function () {
  const vm = require('vm');
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const version = (index.match(/\/js\/shop\.js\?v=([^"]+)/) || [])[1];
  assert.equal(version, '20261218a');
  assert.equal(index.includes('src="/js/shop.js"'), false);
  assert.equal(index.includes('src="/js/shop-logic.js"'), false);
  assert.equal(index.includes('/js/shop-logic.js?v=20261208b'), true);
  assert.equal(index.includes('/letters.json?v=20261208b'), true);
  assert.equal(index.includes('src="/js/shop.js?v=' + version + '"'), true);

  const shopSrc = fs.readFileSync(path.join(root, 'js', 'shop.js'), 'utf8');
  const inputAt = shopSrc.indexOf("addEventListener('input'");
  const compositionAt = shopSrc.indexOf("addEventListener('compositionend'");
  const keyupAt = shopSrc.indexOf("addEventListener('keyup'");
  const awaitAt = shopSrc.search(/\bawait\b/);
  assert.equal(inputAt > 0 && inputAt < awaitAt, true);
  assert.equal(compositionAt > 0 && compositionAt < awaitAt, true);
  assert.equal(keyupAt > 0 && keyupAt < awaitAt, true);

  function node() {
    const el = {
      children: [],
      childElementCount: 0,
      hidden: false,
      value: '',
      textContent: '',
      className: '',
      disabled: false,
      style: {},
      classList: { add() {}, remove() {} },
      _listeners: {},
      addEventListener(type, fn) {
        (el._listeners[type] = el._listeners[type] || []).push(fn);
      },
      dispatch(type, event) {
        (el._listeners[type] || []).forEach(function (fn) {
          fn(Object.assign({ preventDefault() {}, target: el, key: '' }, event));
        });
      },
      replaceChildren() {
        el.children.length = 0;
        el.childElementCount = 0;
      },
      appendChild(child) {
        el.children.push(child);
        el.childElementCount = el.children.length;
        return child;
      },
      append() {
        for (let i = 0; i < arguments.length; i++) el.appendChild(arguments[i]);
      },
      setAttribute() {},
      getAttribute() { return null; },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      focus() {}
    };
    return el;
  }

  const known = {};
  ['#namn', '#preview', '#skipped', '#add-name', '#grid', '#korgen', '#cart-body', '#dock-count', '#dock-total', '#open-cart', '#close-cart', '#kassa-status', '#add-set', '#avbruten', '#testlage', '[data-cart-count]'].forEach(function (sel) {
    known[sel] = node();
  });
  const document = {
    body: node(),
    currentScript: { src: 'https://djuralfabetet.se/js/shop.js?v=' + version },
    querySelector(sel) { return known[sel] || null; },
    querySelectorAll() { return []; },
    createElement(tag) {
      const el = node();
      el.tag = tag;
      return el;
    },
    createTextNode(value) {
      const el = node();
      el.textContent = String(value);
      return el;
    },
    addEventListener() {}
  };
  const slots = {};
  function fetch(url) {
    const target = String(url);
    return new Promise(function (resolve) {
      const key = target.indexOf('/api/checkout') !== -1 ? 'checkout'
        : target.indexOf('/api/stock') !== -1 ? 'stock'
        : target.indexOf('letters.json') !== -1 ? 'letters'
        : target.indexOf('shop.config.json') !== -1 ? 'config'
        : '';
      assert.equal(key !== '', true, target);
      slots[key] = { url: target, resolve: resolve };
    });
  }
  const loc = { href: 'https://djuralfabetet.se/', search: '', pathname: '/', hash: '' };
  const sandbox = {
    document: document,
    fetch: fetch,
    AbortController: AbortController,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    URL: URL,
    URLSearchParams: URLSearchParams,
    console: console,
    localStorage: { getItem() { return null; }, setItem() {} },
    location: loc,
    history: { replaceState() {} },
    Shop: Shop
  };
  sandbox.window = sandbox;
  sandbox.JSON = JSON;
  sandbox.Object = Object;
  sandbox.Array = Array;
  sandbox.Error = Error;
  sandbox.Promise = Promise;
  sandbox.encodeURIComponent = encodeURIComponent;
  sandbox.Number = Number;
  sandbox.String = String;
  vm.runInNewContext(shopSrc, sandbox, { filename: 'shop.js' });

  const input = known['#namn'];
  assert.equal(input._listeners.input.length, 1);
  assert.equal(input._listeners.compositionend.length, 1);
  assert.equal(input._listeners.keyup.length, 1);
  assert.equal(Boolean(slots.checkout), true);
  assert.equal(Boolean(slots.stock), true);
  assert.equal(slots.letters.url.includes('/letters.json?v=' + version), true);

  input.value = 'KLARA';
  input.dispatch('input');
  input.dispatch('compositionend');
  input.dispatch('keyup');
  assert.equal(tileLetters().length, 0);

  slots.letters.resolve(jsonResponse(true, { letters: catalog }));
  await flush();
  assert.deepEqual(tileLetters(), ['K', 'L', 'A', 'R', 'A']);
  assert.equal(tilePhotos().every(function (src) { return src.includes('/images/letter-photos/') && src.includes('-600.jpg'); }), true);

  slots.checkout.resolve(jsonResponse(false, {}));
  slots.stock.resolve(jsonResponse(false, {}));
  await flush();
  assert.deepEqual(tileLetters(), ['K', 'L', 'A', 'R', 'A']);

  slots.config.resolve(jsonResponse(true, config));
  await flush();
  assert.deepEqual(tileLetters(), ['K', 'L', 'A', 'R', 'A']);

  function tileLetters() {
    return known['#preview'].children.filter(function (child) {
      return child.className === 'tile';
    }).map(function (tile) {
      const cap = tile.children.filter(function (child) { return child.tag === 'figcaption'; })[0];
      return cap ? cap.textContent : '';
    });
  }

  function tilePhotos() {
    const srcs = [];
    known['#preview'].children.forEach(function (tile) {
      tile.children.forEach(function (child) {
        (child.children || []).forEach(function (inner) {
          if (inner.tag === 'img' && inner.src) srcs.push(inner.src);
        });
        if (child.tag === 'img' && child.src) srcs.push(child.src);
      });
    });
    return srcs;
  }

  function jsonResponse(ok, body) {
    return { ok: ok, status: ok ? 200 : 503, json() { return Promise.resolve(body); } };
  }

  function flush() {
    return new Promise(function (resolve) { setImmediate(resolve); }).then(function () {
      return new Promise(function (resolve) { setImmediate(resolve); });
    }).then(function () {
      return new Promise(function (resolve) { setImmediate(resolve); });
    });
  }
});

test('checkout bar is hidden when empty, blocks under three letters, and starts checkout', async function () {
  const vm = require('vm');
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const shopSrc = fs.readFileSync(path.join(root, 'js', 'shop.js'), 'utf8');
  const deadline = 'Beställ senast 16/12 för leverans före jul (gäller bokstäver i lager)';
  const barAt = index.indexOf('id="kassa-bar"');
  const goAt = index.indexOf('id="kassa-go"');
  const moreAt = index.indexOf('id="kassa-more"');
  const errAt = index.indexOf('id="kassa-bar-status"');
  const drawerAt = index.indexOf('id="korgen"');
  assert.equal(barAt > 0, true);
  assert.equal(index.slice(barAt, barAt + 40).includes('hidden'), true);
  assert.equal(goAt > barAt, true);
  assert.equal(errAt > goAt && errAt < moreAt, true);
  assert.equal(index.slice(errAt, errAt + 80).includes('hidden'), true);
  assert.equal(moreAt > errAt, true);
  assert.equal(drawerAt > moreAt, true);
  assert.equal(index.slice(moreAt, moreAt + 28).includes('hidden'), true);
  assert.equal(index.includes(deadline), false);
  assert.equal(index.slice(barAt, goAt).includes('inkl. frakt'), true);
  assert.equal(index.slice(moreAt).includes('Delsumma'), true);
  assert.equal(index.slice(moreAt, drawerAt).includes('Frakt'), true);
  assert.equal(index.includes('id="kassa-bar-status"'), true);
  assert.equal(shopSrc.includes('config.shipping.europeOre'), true);
  assert.equal(shopSrc.includes('config.shipping.swedenLettersOre'), true);
  assert.equal(shopSrc.includes('config.minLettersPerOrder'), true);
  assert.equal(shopSrc.includes('350 kr'), false);
  assert.equal(shopSrc.includes('69 kr'), false);
  assert.equal(shopSrc.includes('barStatus'), false);
  assert.equal(shopSrc.includes("go.textContent = 'Öppnar kassan…'"), true);
  assert.equal(shopSrc.includes('kassa-bar-status'), true);
  assert.equal(shopSrc.includes('function setBarError'), true);
  assert.equal(/handgjord/i.test(index.slice(barAt, index.indexOf('id="korgen"'))), false);

  function node() {
    const el = {
      children: [],
      childElementCount: 0,
      hidden: false,
      value: '',
      textContent: '',
      className: '',
      disabled: false,
      style: {},
      _classes: {},
      _listeners: {},
      classList: {
        add(name) { el._classes[name] = true; },
        remove(name) { delete el._classes[name]; },
        contains(name) { return Boolean(el._classes[name]); }
      },
      addEventListener(type, fn) {
        (el._listeners[type] = el._listeners[type] || []).push(fn);
      },
      replaceChildren() {
        el.children.length = 0;
        el.childElementCount = 0;
      },
      appendChild(child) {
        el.children.push(child);
        el.childElementCount = el.children.length;
        return child;
      },
      append() {
        for (let i = 0; i < arguments.length; i++) el.appendChild(arguments[i]);
      },
      setAttribute() {},
      getAttribute() { return null; },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      focus() {}
    };
    return el;
  }

  const known = {};
  ['#namn', '#preview', '#skipped', '#add-name', '#grid', '#korgen', '#cart-body', '#dock-count', '#dock-total', '#kassa-subtotal', '#kassa-shipping', '#kassa-ship-note', '#kassa-go', '#kassa-bar', '#kassa-bar-status', '#kassa-more', '#kassa-toggle', '#open-cart', '#close-cart', '#kassa-status', '#add-set', '#avbruten', '#testlage', '[data-cart-count]'].forEach(function (sel) {
    known[sel] = node();
  });
  known['#kassa-bar'].hidden = true;
  known['#kassa-bar-status'].hidden = true;
  known['#korgen'].hidden = true;
  known['#kassa-more'].hidden = true;
  known['#kassa-ship-note'].hidden = true;
  const posts = [];
  const tracks = [];
  const document = {
    body: node(),
    documentElement: { style: { setProperty() {} } },
    currentScript: { src: 'https://djuralfabetet.se/js/shop.js?v=20261218a' },
    querySelector(sel) { return known[sel] || null; },
    querySelectorAll() { return []; },
    createElement() { return node(); },
    createTextNode(value) {
      const el = node();
      el.textContent = String(value);
      return el;
    },
    addEventListener() {}
  };
  const loc = { href: 'https://djuralfabetet.se/', search: '', pathname: '/', hash: '' };
  function fetch(url, opts) {
    const target = String(url);
    const method = opts && opts.method ? opts.method : 'GET';
    if (method === 'POST') {
      posts.push({ url: target, body: JSON.parse(opts.body) });
      return Promise.resolve({
        ok: true,
        status: 200,
        json() { return Promise.resolve({ ok: true, url: 'https://checkout.stripe.com/c/pay/cs_test_bar' }); }
      });
    }
    return Promise.resolve({
      ok: true,
      status: 200,
      json() {
        if (target.indexOf('letters.json') !== -1) return Promise.resolve({ letters: catalog });
        if (target.indexOf('shop.config.json') !== -1) return Promise.resolve(config);
        if (target.indexOf('/api/checkout') !== -1) return Promise.resolve({ ok: true, open: true, mode: 'test' });
        return Promise.resolve({ ok: false });
      }
    });
  }
  const sandbox = {
    document: document,
    fetch: fetch,
    AbortController: AbortController,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    URL: URL,
    URLSearchParams: URLSearchParams,
    console: console,
    localStorage: { getItem() { return null; }, setItem() {} },
    location: loc,
    history: { replaceState() {} },
    Shop: Shop,
    ShopTracking: {
      track(event, params) { tracks.push({ event: event, params: params }); }
    }
  };
  sandbox.window = sandbox;
  sandbox.JSON = JSON;
  sandbox.Object = Object;
  sandbox.Array = Array;
  sandbox.Error = Error;
  sandbox.Promise = Promise;
  sandbox.encodeURIComponent = encodeURIComponent;
  sandbox.Number = Number;
  sandbox.String = String;
  vm.runInNewContext(shopSrc, sandbox, { filename: 'shop.js' });
  await flush();
  await flush();

  const bar = known['#kassa-bar'];
  const go = known['#kassa-go'];
  const note = known['#kassa-ship-note'];
  assert.equal(bar.hidden, true);

  function click(el) {
    (el._listeners.click || []).forEach(function (fn) {
      fn({ preventDefault() {}, target: el });
    });
  }

  click(known['#grid'].children[0]);
  assert.equal(bar.hidden, false);
  assert.equal(go.disabled, true);
  assert.equal(go.textContent, 'Lägg till 2');
  assert.equal(known['#dock-count'].textContent, '1 bokstav');
  assert.equal(known['#kassa-more'].hidden, true);
  click(go);
  await flush();
  assert.equal(posts.length, 0);
  assert.equal(tracks.some(function (item) { return item.event === 'InitiateCheckout'; }), false);

  click(known['#grid'].children[1]);
  click(known['#grid'].children[2]);
  const goods = 3 * config.letterPriceOre;
  const shipping = config.shipping.swedenLettersOre;
  assert.equal(go.disabled, false);
  assert.equal(go.textContent, 'Till kassan');
  assert.equal(known['#dock-count'].textContent, '3 bokstäver');
  assert.equal(plain(known['#kassa-subtotal'].textContent), plain(Shop.formatKr(goods)));
  assert.equal(plain(known['#kassa-shipping'].textContent), plain(Shop.formatKr(shipping)));
  assert.equal(plain(known['#dock-total'].textContent), plain(Shop.formatKr(goods + shipping)));
  assert.equal(note.hidden, false);
  assert.equal(plain(note.textContent), 'Frakt inom Sverige, övriga Europa 350 kr');
  assert.equal(plain(note.textContent).includes(plain(Shop.formatKr(config.shipping.europeOre))), true);

  click(go);
  await flush();
  await flush();
  assert.equal(posts.length, 1);
  assert.equal(posts[0].url, '/api/checkout');
  assert.equal(posts[0].body.region, 'sweden');
  assert.equal(posts[0].body.letters.length, 3);
  const started = tracks.filter(function (item) { return item.event === 'InitiateCheckout'; });
  assert.equal(started.length, 1);
  assert.equal(started[0].params.currency, 'SEK');
  assert.equal(started[0].params.num_items, 3);
  assert.equal(started[0].params.value, (goods + shipping) / 100);
  assert.equal(loc.href, 'https://checkout.stripe.com/c/pay/cs_test_bar');
  assert.equal(known['#kassa-bar-status'].hidden, true);
  assert.equal(known['#kassa-bar-status'].textContent, '');
  assert.equal(known['#korgen'].hidden, true);

  function plain(value) {
    return String(value).replace(/[\u00a0\u202f]/g, ' ');
  }
});

test('checkout return urls stay on djuralfabetet.se', async function () {
  assert.equal(Shop.publicOrigin(config), 'https://djuralfabetet.se');
  const Module = require('module');
  const originalRequire = Module.prototype.require;
  const created = [];
  Module.prototype.require = function (id) {
    if (id === 'stripe') {
      return function Stripe() {
        return {
          checkout: {
            sessions: {
              create: async function (params) {
                created.push(params);
                return { url: 'https://checkout.stripe.com/c/pay/cs_test_origin' };
              }
            }
          }
        };
      };
    }
    return originalRequire.apply(this, arguments);
  };
  const saved = {
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_SECRET_KEY_TEST: process.env.STRIPE_SECRET_KEY_TEST,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    VERCEL_ENV: process.env.VERCEL_ENV
  };
  const success = 'https://djuralfabetet.se/tack.html?session_id={CHECKOUT_SESSION_ID}';
  const cancel = 'https://djuralfabetet.se/?avbruten=1';
  try {
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
    process.env.VERCEL_ENV = 'preview';
    process.env.STRIPE_SECRET_KEY_TEST = 'sk_test_not_a_real_key';
    const checkout = require('../api/checkout');
    const body = {
      letters: [
        { letter: 'A', qty: 1 },
        { letter: 'B', qty: 1 },
        { letter: 'C', qty: 1 }
      ],
      names: ['ABC'],
      fullSet: false,
      region: 'sweden'
    };
    async function post(headers) {
      const res = mock();
      await checkout({ method: 'POST', headers: headers, body: body }, res);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.ok, true);
      assert.equal(res.body.url, 'https://checkout.stripe.com/c/pay/cs_test_origin');
      return created[created.length - 1];
    }
    const canonical = await post({ host: 'djuralfabetet.se' });
    assert.equal(canonical.success_url, success);
    assert.equal(canonical.cancel_url, cancel);
    const forwarded = await post({ 'x-forwarded-host': 'djuralfabetet.se, shop.example', host: 'internal' });
    assert.equal(forwarded.success_url, success);
    assert.equal(forwarded.cancel_url, cancel);
    const www = await post({ 'x-forwarded-host': 'www.djuralfabetet.se', host: 'djuralfabetet.se' });
    assert.equal(www.success_url, 'https://www.djuralfabetet.se/tack.html?session_id={CHECKOUT_SESSION_ID}');
    assert.equal(www.cancel_url, 'https://www.djuralfabetet.se/?avbruten=1');
    const oldHost = await post({ host: 'djuralfabet.klasholmgren.se' });
    assert.equal(oldHost.success_url, success);
    assert.equal(oldHost.cancel_url, cancel);
    assert.equal(JSON.stringify(oldHost).includes('djuralfabet.klasholmgren.se'), false);
    const preview = await post({ host: 'djuralfabetet-git-preview.vercel.app' });
    assert.equal(preview.success_url, 'https://djuralfabetet-git-preview.vercel.app/tack.html?session_id={CHECKOUT_SESSION_ID}');
    assert.equal(preview.cancel_url, 'https://djuralfabetet-git-preview.vercel.app/?avbruten=1');
  } finally {
    Module.prototype.require = originalRequire;
    Object.keys(saved).forEach(function (name) {
      if (saved[name]) process.env[name] = saved[name];
      else delete process.env[name];
    });
  }
});

test('checkout errors from the bottom bar stay visible when the drawer is closed', async function () {
  const vm = require('vm');
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'css', 'shop.css'), 'utf8');
  const shopSrc = fs.readFileSync(path.join(root, 'js', 'shop.js'), 'utf8');
  const barAt = index.indexOf('id="kassa-bar"');
  const errAt = index.indexOf('id="kassa-bar-status"');
  const moreAt = index.indexOf('id="kassa-more"');
  const drawerAt = index.indexOf('id="korgen"');
  const drawerStatus = index.indexOf('id="kassa-status"');
  assert.equal(errAt > barAt && errAt < moreAt, true);
  assert.equal(drawerStatus > drawerAt, true);
  assert.equal(index.slice(barAt, moreAt).includes('class="kassa-error"'), true);
  assert.equal(css.includes('.kassa-error[hidden] { display: none !important; }'), true);
  assert.equal(shopSrc.includes("setBarError('')"), true);

  function node() {
    const el = {
      children: [],
      childElementCount: 0,
      hidden: false,
      value: '',
      textContent: '',
      className: '',
      disabled: false,
      style: {},
      _classes: {},
      _listeners: {},
      classList: {
        add(name) { el._classes[name] = true; },
        remove(name) { delete el._classes[name]; },
        contains(name) { return Boolean(el._classes[name]); }
      },
      addEventListener(type, fn) {
        (el._listeners[type] = el._listeners[type] || []).push(fn);
      },
      replaceChildren() {
        el.children.length = 0;
        el.childElementCount = 0;
      },
      appendChild(child) {
        el.children.push(child);
        el.childElementCount = el.children.length;
        return child;
      },
      append() {
        for (let i = 0; i < arguments.length; i++) el.appendChild(arguments[i]);
      },
      setAttribute() {},
      getAttribute() { return null; },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      focus() {}
    };
    return el;
  }

  const known = {};
  ['#namn', '#preview', '#skipped', '#add-name', '#grid', '#korgen', '#cart-body', '#dock-count', '#dock-total', '#kassa-subtotal', '#kassa-shipping', '#kassa-ship-note', '#kassa-go', '#kassa-bar', '#kassa-bar-status', '#kassa-more', '#kassa-toggle', '#open-cart', '#close-cart', '#kassa-status', '#add-set', '#avbruten', '#testlage', '[data-cart-count]'].forEach(function (sel) {
    known[sel] = node();
  });
  known['#kassa-bar'].hidden = true;
  known['#kassa-bar-status'].hidden = true;
  known['#kassa-more'].hidden = true;
  known['#korgen'].hidden = true;
  const posts = [];
  let nextPost = function () {
    return Promise.resolve({
      ok: false,
      status: 500,
      json() {
        return Promise.resolve({
          ok: false,
          message: 'Betalningen kunde inte startas. Försök igen om en stund.'
        });
      }
    });
  };
  const document = {
    body: node(),
    documentElement: { style: { setProperty() {} } },
    currentScript: { src: 'https://djuralfabetet.se/js/shop.js?v=20261218a' },
    querySelector(sel) { return known[sel] || null; },
    querySelectorAll() { return []; },
    createElement() { return node(); },
    createTextNode(value) {
      const el = node();
      el.textContent = String(value);
      return el;
    },
    addEventListener() {}
  };
  const loc = { href: 'https://djuralfabetet.se/', search: '', pathname: '/', hash: '' };
  function fetch(url, opts) {
    const target = String(url);
    const method = opts && opts.method ? opts.method : 'GET';
    if (method === 'POST') {
      posts.push(target);
      return nextPost();
    }
    return Promise.resolve({
      ok: true,
      status: 200,
      json() {
        if (target.indexOf('letters.json') !== -1) return Promise.resolve({ letters: catalog });
        if (target.indexOf('shop.config.json') !== -1) return Promise.resolve(config);
        if (target.indexOf('/api/checkout') !== -1) return Promise.resolve({ ok: true, open: true, mode: 'test' });
        return Promise.resolve({ ok: false });
      }
    });
  }
  const sandbox = {
    document: document,
    fetch: fetch,
    AbortController: AbortController,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    URL: URL,
    URLSearchParams: URLSearchParams,
    console: console,
    localStorage: { getItem() { return null; }, setItem() {} },
    location: loc,
    history: { replaceState() {} },
    Shop: Shop,
    ShopTracking: { track() {} }
  };
  sandbox.window = sandbox;
  sandbox.JSON = JSON;
  sandbox.Object = Object;
  sandbox.Array = Array;
  sandbox.Error = Error;
  sandbox.Promise = Promise;
  sandbox.encodeURIComponent = encodeURIComponent;
  sandbox.Number = Number;
  sandbox.String = String;
  vm.runInNewContext(shopSrc, sandbox, { filename: 'shop.js' });
  await flush();
  await flush();

  const barError = known['#kassa-bar-status'];
  const drawer = known['#korgen'];
  const go = known['#kassa-go'];
  function click(el) {
    (el._listeners.click || []).forEach(function (fn) {
      fn({ preventDefault() {}, target: el });
    });
  }

  click(known['#grid'].children[0]);
  click(known['#grid'].children[1]);
  click(known['#grid'].children[2]);
  assert.equal(known['#kassa-bar'].hidden, false);
  assert.equal(known['#kassa-more'].hidden, true);
  assert.equal(drawer.hidden, true);
  assert.equal(barError.hidden, true);
  assert.equal(go.textContent, 'Till kassan');

  click(go);
  await flush();
  await flush();
  assert.equal(posts.length, 1);
  assert.equal(drawer.hidden, true);
  assert.equal(known['#kassa-more'].hidden, true);
  assert.equal(barError.hidden, false);
  assert.equal(barError.textContent, 'Betalningen kunde inte startas. Försök igen om en stund.');
  assert.equal(known['#kassa-status'].textContent, 'Betalningen kunde inte startas. Försök igen om en stund.');
  assert.equal(go.textContent, 'Till kassan');
  assert.equal(loc.href, 'https://djuralfabetet.se/');

  click(known['#grid'].children[3]);
  assert.equal(barError.hidden, true);
  assert.equal(barError.textContent, '');
  assert.equal(drawer.hidden, true);

  nextPost = function () {
    return Promise.resolve({
      ok: false,
      status: 400,
      json() { return Promise.resolve({ ok: false, code: 'too_few', message: 'Minst 3 bokstäver per beställning.' }); }
    });
  };
  click(go);
  await flush();
  await flush();
  assert.equal(barError.hidden, false);
  assert.equal(barError.textContent, 'Minst 3 bokstäver per beställning.');
  assert.equal(go.textContent, 'Till kassan');
  assert.equal(drawer.hidden, true);

  let release;
  nextPost = function () {
    return new Promise(function (resolve, reject) { release = reject; });
  };
  click(go);
  assert.equal(barError.hidden, true);
  assert.equal(barError.textContent, '');
  assert.equal(go.textContent, 'Öppnar kassan…');
  release(new Error('offline'));
  await flush();
  await flush();
  assert.equal(drawer.hidden, true);
  assert.equal(known['#kassa-more'].hidden, true);
  assert.equal(barError.hidden, false);
  assert.equal(barError.textContent, 'Kassan svarade inte. Försök igen om en stund.');
  assert.equal(known['#kassa-status'].textContent, 'Kassan svarade inte. Försök igen om en stund.');
  assert.equal(go.textContent, 'Till kassan');
  assert.equal(loc.href, 'https://djuralfabetet.se/');
});

test('thank-you page clears the cart once the checkout session is ok', async function () {
  const tackSrc = fs.readFileSync(path.join(root, 'js', 'tack.js'), 'utf8');
  const checkout = fs.readFileSync(path.join(root, 'api', 'checkout.js'), 'utf8');
  const shopSrc = fs.readFileSync(path.join(root, 'js', 'shop.js'), 'utf8');
  const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.equal(checkout.includes("success_url: origin + '/tack.html?session_id={CHECKOUT_SESSION_ID}'"), true);
  assert.equal(checkout.includes("cancel_url: origin + '/?avbruten=1'"), true);
  assert.equal(shopSrc.includes('removeItem'), false);
  assert.equal(index.includes('Betalningen avbröts. Din korg är kvar.'), true);

  const cart = JSON.stringify({
    letters: { A: 2, M: 1 },
    names: ['MA'],
    fullSet: false,
    region: 'sweden'
  });

  const pending = await runTack(tackSrc, {
    search: '?session_id=cs_test_pending',
    cart: cart,
    response: { ok: true, status: 200, body: { ok: true, paid: false, email: 'kund@example.com', amountOre: 33600 } }
  });
  assert.equal(pending.removed, true);
  assert.equal(pending.stored, null);
  assert.equal(pending.count, '0');
  assert.equal(pending.text, 'Vi väntar på att betalningen ska bli klar. Du får en bekräftelse från Stripe.');
  assert.equal(pending.url, '/api/session?session_id=cs_test_pending');

  const paid = await runTack(tackSrc, {
    search: '?session_id=cs_test_paid',
    cart: cart,
    response: { ok: true, status: 200, body: { ok: true, paid: true, email: 'kund@example.com', amountOre: 33600 } }
  });
  assert.equal(paid.removed, true);
  assert.equal(paid.count, '0');
  assert.equal(paid.text, 'Betalningen är registrerad för kund@example.com. Summa ' + Shop.formatKr(33600) + '.');

  const noSession = await runTack(tackSrc, { search: '', cart: cart });
  assert.equal(noSession.fetched, false);
  assert.equal(noSession.removed, false);
  assert.equal(noSession.stored, cart);
  assert.equal(noSession.count, '3');

  const cancelOnThanks = await runTack(tackSrc, { search: '?avbruten=1', cart: cart });
  assert.equal(cancelOnThanks.fetched, false);
  assert.equal(cancelOnThanks.removed, false);
  assert.equal(cancelOnThanks.stored, cart);

  const missing = await runTack(tackSrc, {
    search: '?session_id=cs_missing',
    cart: cart,
    response: { ok: false, status: 404, body: { ok: false, message: 'Kvittot hittades inte.' } }
  });
  assert.equal(missing.removed, false);
  assert.equal(missing.stored, cart);
  assert.equal(missing.count, '3');
  assert.equal(missing.text, 'Kvittot hittades inte.');

  const closed = await runTack(tackSrc, {
    search: '?session_id=cs_closed',
    cart: cart,
    response: { ok: true, status: 200, body: { ok: false, message: 'Kassan öppnar snart' } }
  });
  assert.equal(closed.removed, false);
  assert.equal(closed.stored, cart);
  assert.equal(closed.text, 'Kassan öppnar snart');

  const offline = await runTack(tackSrc, {
    search: '?session_id=cs_offline',
    cart: cart,
    throwError: true
  });
  assert.equal(offline.removed, false);
  assert.equal(offline.stored, cart);
  assert.equal(offline.count, '3');
  assert.equal(offline.text, 'Kvittot kunde inte hämtas just nu. Om du betalade syns ordern ändå hos oss.');

  const cancelled = await runShopCancel(shopSrc, cart);
  assert.equal(cancelled.hidden, false);
  assert.equal(cancelled.removed, false);
  assert.equal(cancelled.written, false);
  assert.equal(cancelled.stored, cart);
});

test('consent gates Meta Pixel and the Google Ads purchase conversion', async function () {
  const Tracking = require('../js/tracking.js');
  const meta = '123456789012345';
  const aw = 'AW-123456789';
  const label = 'AbC123xyz';
  const metaSrc = 'https://connect.facebook.net/en_US/fbevents.js';
  const gtagSrc = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(aw);
  const pages = ['index.html', 'om.html', 'frakt.html', 'kontakt.html', 'tack.html', 'kopvillkor.html', 'integritetspolicy.html'];
  const verify = 'content="_rjn95bxV8xOaX_T0TtzKXNm-vTLeJDOSxQEibny5b4"';
  pages.forEach(function (file) {
    const page = fs.readFileSync(path.join(root, file), 'utf8');
    assert.equal(page.includes(verify), true, file);
    assert.equal(page.includes('id="cookie-banner"'), true, file);
    assert.equal(page.includes('>Godkänn<'), true, file);
    assert.equal(page.includes('>Neka<'), true, file);
    assert.equal(page.includes('/js/tracking.js?v=20261211a'), true, file);
    assert.equal(/fbevents|connect\.facebook\.net|googletagmanager|fbq\(/.test(page), false, file);
  });
  const policy = fs.readFileSync(path.join(root, 'integritetspolicy.html'), 'utf8');
  assert.equal(policy.includes('Meta Pixel'), true);
  assert.equal(policy.includes('Google Ads'), true);
  assert.equal(policy.includes('Båda laddas bara efter Godkänn.'), true);
  assert.equal(policy.includes('Trycker du Neka laddas de inte'), true);
  const lager = fs.readFileSync(path.join(root, 'lager.html'), 'utf8');
  assert.equal(lager.includes('tracking.js'), false);
  assert.equal(lager.includes('cookie-banner'), false);
  assert.equal(config.metaPixelId, '1094266120331054');
  assert.equal(config.googleAdsId, 'AW-18629067405');
  assert.equal(config.googleAdsPurchaseLabel, 'jul-CO_hj8odEI2FhLNF');
  assert.deepEqual(Tracking.readIds(config), { meta: '1094266120331054', google: 'AW-18629067405', label: 'jul-CO_hj8odEI2FhLNF' });
  assert.deepEqual(Tracking.readIds({ metaPixelId: '   ', googleAdsId: 'AW-XXXXXXXXX', googleAdsPurchaseLabel: '' }), { meta: '', google: '', label: '' });
  const shopSrc = fs.readFileSync(path.join(root, 'js', 'shop.js'), 'utf8');
  const tackSrc = fs.readFileSync(path.join(root, 'js', 'tack.js'), 'utf8');
  assert.equal(shopSrc.includes("trackShop('ViewContent'"), true);
  assert.equal(shopSrc.includes("trackShop('AddToCart'"), true);
  assert.equal(shopSrc.includes("trackShop('InitiateCheckout'"), true);
  assert.equal(tackSrc.includes("track('Purchase'"), true);
  assert.equal(fs.readFileSync(path.join(root, 'index.html'), 'utf8').includes('Beställ senast 16/12 för leverans före jul (gäller bokstäver i lager)'), false);

  const empty = harness(Tracking, { metaPixelId: '', googleAdsId: '', googleAdsPurchaseLabel: '' });
  empty.tracker.track('ViewContent', { value: 89, currency: 'SEK' });
  empty.tracker.track('AddToCart', { value: 89, currency: 'SEK' });
  empty.tracker.track('InitiateCheckout', { value: 336, currency: 'SEK' });
  empty.accept.click();
  await empty.tracker.ready;
  empty.tracker.track('Purchase', { sessionId: 'cs_empty', value: 336, currency: 'SEK' });
  assert.equal(empty.scripts.length, 0);
  assert.equal(empty.fbq.length, 0);
  assert.equal(empty.gtag.length, 0);

  const denied = harness(Tracking, {
    metaPixelId: meta,
    googleAdsId: aw,
    googleAdsPurchaseLabel: label
  });
  denied.tracker.track('AddToCart', { value: 89, currency: 'SEK' });
  denied.tracker.track('Purchase', { sessionId: 'cs_denied', value: 336, currency: 'SEK' });
  denied.deny.click();
  await denied.tracker.ready;
  denied.tracker.track('Purchase', { sessionId: 'cs_denied_late', value: 336, currency: 'SEK' });
  assert.equal(denied.scripts.length, 0);
  assert.equal(denied.fbq.length, 0);
  assert.equal(denied.gtag.length, 0);
  assert.equal(denied.banner.hidden, true);

  const granted = harness(Tracking, { metaPixelId: meta });
  granted.tracker.track('ViewContent', { content_ids: ['letter'], value: 89, currency: 'SEK' });
  granted.tracker.track('AddToCart', { content_ids: ['A'], value: 89, currency: 'SEK' });
  granted.tracker.track('InitiateCheckout', { value: 336, currency: 'SEK', num_items: 4 });
  assert.equal(granted.fbq.length, 0);
  assert.equal(granted.banner.hidden, false);
  granted.accept.click();
  await granted.tracker.ready;
  assert.deepEqual(granted.fbq.map(function (call) { return call[0] + ' ' + call[1]; }), [
    'init ' + meta,
    'track PageView',
    'track ViewContent',
    'track AddToCart',
    'track InitiateCheckout'
  ]);
  assert.deepEqual(granted.scripts, [metaSrc]);
  assert.equal(granted.gtag.length, 0);
  granted.tracker.track('Purchase', { sessionId: 'cs_once', value: 336, currency: 'SEK' });
  granted.tracker.track('Purchase', { sessionId: 'cs_once', value: 336, currency: 'SEK' });
  const purchases = granted.fbq.filter(function (call) { return call[1] === 'Purchase'; });
  assert.equal(purchases.length, 1);
  assert.equal(purchases[0][2].value, 336);
  assert.equal(purchases[0][2].currency, 'SEK');
  assert.equal(purchases[0][3].eventID, 'cs_once');

  const reloaded = harness(Tracking, { metaPixelId: meta }, granted.mem);
  await reloaded.tracker.ready;
  reloaded.tracker.track('Purchase', { sessionId: 'cs_once', value: 336, currency: 'SEK' });
  reloaded.tracker.track('Purchase', { sessionId: 'cs_next', value: 189, currency: 'SEK' });
  const reloadedPurchases = reloaded.fbq.filter(function (call) { return call[1] === 'Purchase'; });
  assert.equal(reloadedPurchases.length, 1);
  assert.equal(reloadedPurchases[0][3].eventID, 'cs_next');

  const noGoogle = harness(Tracking, { googleAdsId: '', googleAdsPurchaseLabel: label });
  noGoogle.accept.click();
  await noGoogle.tracker.ready;
  noGoogle.tracker.track('Purchase', { sessionId: 'cs_label_only', value: 336, currency: 'SEK' });
  assert.equal(noGoogle.scripts.length, 0);
  assert.equal(noGoogle.gtag.length, 0);

  const googleDenied = harness(Tracking, { googleAdsId: aw, googleAdsPurchaseLabel: label });
  googleDenied.deny.click();
  await googleDenied.tracker.ready;
  googleDenied.tracker.track('Purchase', { sessionId: 'cs_g_deny', value: 336, currency: 'SEK' });
  assert.equal(googleDenied.scripts.length, 0);
  assert.equal(googleDenied.gtag.length, 0);

  const google = harness(Tracking, { googleAdsId: aw, googleAdsPurchaseLabel: label });
  assert.equal(google.gtag.length, 0);
  google.accept.click();
  await google.tracker.ready;
  assert.deepEqual(google.scripts, [gtagSrc]);
  assert.equal(google.fbq.length, 0);
  const defaults = google.gtag.filter(function (call) { return call[0] === 'consent' && call[1] === 'default'; });
  const updates = google.gtag.filter(function (call) { return call[0] === 'consent' && call[1] === 'update'; });
  assert.equal(defaults.length, 1);
  assert.equal(defaults[0][2].ad_storage, 'denied');
  assert.equal(defaults[0][2].ad_user_data, 'denied');
  assert.equal(defaults[0][2].ad_personalization, 'denied');
  assert.equal(defaults[0][2].analytics_storage, 'denied');
  assert.equal(updates[0][2].ad_storage, 'granted');
  assert.equal(updates[0][2].ad_user_data, 'granted');
  assert.equal(updates[0][2].ad_personalization, 'granted');
  assert.equal(updates[0][2].analytics_storage, 'granted');
  assert.equal(google.gtag.some(function (call) { return call[0] === 'config' && call[1] === aw; }), true);
  google.tracker.track('Purchase', { sessionId: 'cs_g_once', value: 336, currency: 'SEK' });
  google.tracker.track('Purchase', { sessionId: 'cs_g_once', value: 336, currency: 'SEK' });
  const conversions = google.gtag.filter(function (call) { return call[0] === 'event' && call[1] === 'conversion'; });
  assert.equal(conversions.length, 1);
  assert.equal(conversions[0][2].send_to, aw + '/' + label);
  assert.equal(conversions[0][2].value, 336);
  assert.equal(conversions[0][2].currency, 'SEK');
  assert.equal(conversions[0][2].transaction_id, 'cs_g_once');

  const googleAgain = harness(Tracking, { googleAdsId: aw, googleAdsPurchaseLabel: label }, google.mem);
  await googleAgain.tracker.ready;
  googleAgain.tracker.track('Purchase', { sessionId: 'cs_g_once', value: 336, currency: 'SEK' });
  assert.equal(googleAgain.gtag.filter(function (call) { return call[1] === 'conversion'; }).length, 0);

  const noLabel = harness(Tracking, { googleAdsId: aw, googleAdsPurchaseLabel: '' });
  noLabel.accept.click();
  await noLabel.tracker.ready;
  noLabel.tracker.track('Purchase', { sessionId: 'cs_no_label', value: 336, currency: 'SEK' });
  assert.equal(noLabel.gtag.filter(function (call) { return call[1] === 'conversion'; }).length, 0);
  assert.equal(noLabel.gtag.some(function (call) { return call[0] === 'config' && call[1] === aw; }), true);

  const paid = await runTack(tackSrc, {
    search: '?session_id=cs_test_paid',
    cart: '{}',
    response: { ok: true, status: 200, body: { ok: true, paid: true, email: 'kund@example.com', amountOre: 33600 } },
    tracking: true
  });
  assert.equal(paid.purchases.length, 1);
  assert.equal(paid.purchases[0].sessionId, 'cs_test_paid');
  assert.equal(paid.purchases[0].value, 336);
  assert.equal(paid.purchases[0].currency, 'SEK');
  const pending = await runTack(tackSrc, {
    search: '?session_id=cs_test_pending',
    cart: '{}',
    response: { ok: true, status: 200, body: { ok: true, paid: false, amountOre: 33600 } },
    tracking: true
  });
  assert.equal(pending.purchases.length, 0);
});

function harness(Tracking, config, storage) {
  const scripts = [];
  const fbq = [];
  const gtag = [];
  const mem = {};
  if (storage) Object.keys(storage).forEach(function (key) { mem[key] = storage[key]; });
  const banner = { hidden: true };
  const accept = { click: function () { this._fn(); }, addEventListener: function (type, fn) { this._fn = fn; } };
  const deny = { click: function () { this._fn(); }, addEventListener: function (type, fn) { this._fn = fn; } };
  const tracker = Tracking.install({
    storage: {
      get: function (key) { return Object.prototype.hasOwnProperty.call(mem, key) ? mem[key] : null; },
      set: function (key, value) { mem[key] = String(value); }
    },
    loadConfig: function () { return Promise.resolve(config); },
    loadScript: function (src) { scripts.push(src); },
    fbq: function () { fbq.push(Array.prototype.slice.call(arguments)); },
    gtag: function () { gtag.push(Array.prototype.slice.call(arguments)); },
    now: function () { return new Date('2026-12-11T11:00:00Z'); },
    banner: banner,
    accept: accept,
    deny: deny
  });
  return { tracker: tracker, scripts: scripts, fbq: fbq, gtag: gtag, mem: mem, banner: banner, accept: accept, deny: deny };
}

async function runTack(source, opts) {
  const box = { textContent: 'Om betalningen gick igenom sågar vi bokstäverna och skickar dem. Du får en bekräftelse från Stripe.' };
  const count = { textContent: '3' };
  const purchases = [];
  let stored = opts.cart;
  let removed = false;
  let fetched = false;
  let url = '';
  const document = {
    querySelector(sel) {
      if (sel === '#kvitto') return box;
      if (sel === '[data-cart-count]') return count;
      return null;
    }
  };
  function fetch(target) {
    fetched = true;
    url = String(target);
    if (opts.throwError) return Promise.reject(new Error('network'));
    const res = opts.response;
    return Promise.resolve({
      ok: res.ok,
      status: res.status,
      json() { return Promise.resolve(res.body); }
    });
  }
  const sandbox = {
    document: document,
    fetch: fetch,
    URLSearchParams: URLSearchParams,
    location: { search: opts.search || '' },
    localStorage: {
      getItem() { return stored; },
      removeItem(key) {
        assert.equal(key, 'djuralfabetet.cart.v1');
        removed = true;
        stored = null;
      }
    },
    Shop: Shop,
    console: console,
    Number: Number,
    ShopTracking: opts.tracking ? {
      track: function (event, params) {
        if (event === 'Purchase') purchases.push(params);
      }
    } : undefined
  };
  sandbox.window = sandbox;
  vm.runInNewContext(source, sandbox, { filename: 'tack.js' });
  await flush();
  return {
    removed: removed,
    stored: stored,
    fetched: fetched,
    url: url,
    count: count.textContent,
    text: box.textContent,
    purchases: purchases
  };
}

async function runShopCancel(source, cart) {
  let stored = cart;
  let removed = false;
  let written = false;
  const cancelled = { hidden: true };
  const input = { addEventListener() {} };
  const document = {
    currentScript: null,
    querySelector(sel) {
      if (sel === '#namn') return input;
      if (sel === '#avbruten') return cancelled;
      return null;
    },
    addEventListener() {}
  };
  function fetch() {
    const target = arguments[0];
    if (String(target).indexOf('shop.config.json') !== -1) {
      return Promise.resolve({ ok: true, json() { return Promise.resolve({}); } });
    }
    return Promise.resolve({ ok: false, status: 503, json() { return Promise.resolve({}); } });
  }
  const sandbox = {
    document: document,
    fetch: fetch,
    AbortController: AbortController,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    URL: URL,
    URLSearchParams: URLSearchParams,
    console: console,
    localStorage: {
      getItem() { return stored; },
      setItem() { written = true; },
      removeItem() { removed = true; }
    },
    location: {
      href: 'https://djuralfabetet.se/?avbruten=1',
      search: '?avbruten=1',
      pathname: '/',
      hash: ''
    },
    history: { replaceState() {} },
    Shop: Shop
  };
  sandbox.window = sandbox;
  vm.runInNewContext(source, sandbox, { filename: 'shop.js' });
  await flush();
  return { hidden: cancelled.hidden, removed: removed, written: written, stored: stored };
}

function flush() {
  return new Promise(function (resolve) { setImmediate(resolve); }).then(function () {
    return new Promise(function (resolve) { setImmediate(resolve); });
  }).then(function () {
    return new Promise(function (resolve) { setImmediate(resolve); });
  });
}

function mock() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
    }
  };
}
