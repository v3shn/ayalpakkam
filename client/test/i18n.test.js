import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import bn from '../src/i18n/bn.js';
import en from '../src/i18n/en.js';
import hi from '../src/i18n/hi.js';
import ml from '../src/i18n/ml.js';

const src = fileURLToPath(new URL('../src', import.meta.url));
const files = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? files(path) : [path];
});
const gaps = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test('Malayalam has every text', () => {
  assert.deepEqual(Object.keys(ml).sort(), Object.keys(en).sort());
});

test('Hindi and Bengali have every text outside the coordinator pages', () => {
  const needed = Object.keys(en).filter((key) => !key.startsWith('ward.')).sort();
  assert.deepEqual(Object.keys(hi).sort(), needed);
  assert.deepEqual(Object.keys(bn).sort(), needed);
});

test('translations keep the same gaps to fill', () => {
  for (const [name, texts] of Object.entries({ ml, hi, bn })) {
    for (const [key, text] of Object.entries(texts)) assert.deepEqual(gaps(text), gaps(en[key]), `${name} ${key}`);
  }
});

test('every text used in the code exists', () => {
  for (const file of files(src).filter((path) => /\.jsx?$/.test(path) && !path.includes('i18n'))) {
    for (const [, key] of readFileSync(file, 'utf8').matchAll(/\bt\('([\w.]+)'/g)) assert.ok(key in en, `${key} in ${file}`);
  }
});

test('there are no emojis anywhere in the app', () => {
  for (const file of files(src).filter((path) => /\.(jsx?|css)$/.test(path))) {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /\p{Extended_Pictographic}/u, file);
  }
});
