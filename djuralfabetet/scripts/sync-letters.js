#!/usr/bin/env node
// Rebuild letters.json from images/letters. Replace a PNG by keeping the filename
// NN_Letter_animal.png. Run: node scripts/sync-letters.js
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const dir = path.join(root, 'images', 'letters');
const out = path.join(root, 'letters.json');

// 22_V.png has no animal in the filename. The picture is a whale.
const animalIfMissing = {
  '22_V.png': 'val'
};

const files = fs.readdirSync(dir).filter(function (file) {
  return file.toLowerCase().endsWith('.png');
});

const letters = [];
files.forEach(function (file) {
  const match = file.match(/^(\d+)_([A-Za-zÅÄÖåäö])(?:_([^.]+))?\.png$/);
  if (!match) {
    console.error('Okänt filnamn:', file);
    process.exitCode = 1;
    return;
  }
  const letter = match[2].toLocaleUpperCase('sv-SE');
  letters.push({
    order: Number(match[1]),
    letter: letter,
    animal: match[3] || animalIfMissing[file] || '',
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
