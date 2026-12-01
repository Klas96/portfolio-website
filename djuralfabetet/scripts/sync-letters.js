#!/usr/bin/env node
// Rebuild letters.json from images/letters.
// Designer files are A.png–Ö.png. Older files may be NN_Letter_animal.png.
// Run: node scripts/sync-letters.js
const fs = require('fs');
const path = require('path');
const Shop = require('../js/shop-logic');

const root = path.join(__dirname, '..');
const dir = path.join(root, 'images', 'letters');
const out = path.join(root, 'letters.json');

const animals = {
  A: 'anka', B: 'björn', C: 'chinchilla', D: 'delfin', E: 'elefant', F: 'fisk',
  G: 'giraff', H: 'häst', I: 'igelkott', J: 'jaguar', K: 'katt', L: 'lejon',
  M: 'mus', N: 'nyckelpiga', O: 'orm', P: 'pingvin', Q: 'quokka', R: 'räv',
  S: 'säl', T: 'tiger', U: 'uggla', V: 'val', W: 'wallaby', X: 'xenopus',
  Y: 'yorkshireterrier', Z: 'zebra', 'Å': 'åsna', 'Ä': 'älg', 'Ö': 'örn'
};

const files = fs.readdirSync(dir).filter(function (file) {
  return file.toLowerCase().endsWith('.png');
});

const letters = [];
files.forEach(function (file) {
  const simple = file.match(/^([A-Za-zÅÄÖåäö])\.png$/);
  const numbered = file.match(/^(\d+)_([A-Za-zÅÄÖåäö])(?:_([^.]+))?\.png$/);
  if (!simple && !numbered) {
    console.error('Okänt filnamn:', file);
    process.exitCode = 1;
    return;
  }
  const letter = (simple ? simple[1] : numbered[2]).toLocaleUpperCase('sv-SE');
  const order = simple ? Shop.ALPHABET.indexOf(letter) + 1 : Number(numbered[1]);
  letters.push({
    order: order,
    letter: letter,
    animal: (numbered && numbered[3]) || animals[letter] || '',
    file: file
  });
});

if (process.exitCode) process.exit(process.exitCode);

letters.sort(function (a, b) { return a.order - b.order; });

if (letters.length !== 29) {
  console.error('Förväntade 29 bokstäver, fick', letters.length);
  process.exit(1);
}

const seen = new Set();
letters.forEach(function (item) {
  if (seen.has(item.letter)) {
    console.error('Dubblett:', item.letter);
    process.exit(1);
  }
  seen.add(item.letter);
});

fs.writeFileSync(out, JSON.stringify({ letters: letters }, null, 2) + '\n');
console.log('Skrev', letters.length, 'bokstäver till letters.json');
