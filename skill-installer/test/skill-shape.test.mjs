// Keeps the skill short and its pages reachable. How an agent behaves with it
// is measured by hand with checks/run.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const skill = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'skills');
const pages = fs.readdirSync(path.join(skill, 'references'));
const text = Object.fromEntries([['SKILL.md', path.join(skill, 'SKILL.md')], ...pages.map((p) => [p, path.join(skill, 'references', p)])].map(([k, f]) => [k, fs.readFileSync(f, 'utf8')]));

test('SKILL.md stays under 2,600 words', () => {
  const words = text['SKILL.md'].match(/\S+/g).length;
  assert.ok(words <= 2600, `${words} words: move detail to the page that owns it`);
});

test('the description fits the 1,024 characters agents load', () => {
  const description = /^description: "(.*)"$/m.exec(text['SKILL.md'])[1];
  assert.ok(description.length <= 1024, `${description.length} characters`);
});

test('every reference page named in the skill exists', () => {
  for (const [name, body] of Object.entries(text)) {
    for (const [, page] of body.matchAll(/references\/([a-z-]+\.md)/g)) assert.ok(pages.includes(page), `${name} names references/${page}`);
  }
});

test('every reference page can be reached from SKILL.md', () => {
  const seen = new Set(), todo = ['SKILL.md'];
  while (todo.length) {
    const name = todo.pop();
    if (seen.has(name)) continue;
    seen.add(name);
    todo.push(...pages.filter((p) => text[name].includes(p)));
  }
  assert.deepEqual(pages.filter((p) => !seen.has(p)), []);
});

test('no notes about releases before 0.10', () => {
  for (const [name, body] of Object.entries(text)) assert.doesNotMatch(body, /\b0\.[1-9]\.\d+\+/, name);
});
