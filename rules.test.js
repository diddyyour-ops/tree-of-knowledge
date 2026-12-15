// Run with:  node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as R from './rules.js';

const { prompts, known } = R.loadPrompts(JSON.parse(readFileSync(new URL('./prompts.json', import.meta.url))));
const get = (id) => prompts.find((p) => p.id === id);
const find = (text, id) => R.findAnswer(text, get(id), known)?.answer.name;

test('the prompt bank is well formed', () => {
  assert.ok(prompts.length >= 40);
  assert.equal(new Set(prompts.map((p) => p.id)).size, prompts.length);
  for (const p of prompts) {
    assert.ok(p.answers.length >= 30 && p.answers.length <= 80, `${p.id}: ${p.answers.length} answers`);
    const spellings = p.answers.flatMap((a) => a.spellings);
    assert.equal(new Set(spellings).size, spellings.length, `${p.id}: repeated spelling`);
    assert.ok(!spellings.includes(''), `${p.id}: empty spelling`);
    assert.ok(p.answers[0].share > 0.1, `${p.id}: needs a common answer`);
    assert.ok(p.answers.at(-1).share <= 0.005, `${p.id}: needs a Seed of Knowledge`);
    // What players type must lead back to the answer it belongs to.
    for (const a of p.answers) for (const s of a.spellings) {
      assert.equal(R.findAnswer(s, p, known).answer, a, `${p.id}: ${s}`);
    }
  }
});

test('answers match through aliases, plurals, punctuation and typos', () => {
  assert.equal(find('  Puma! ', 'fast-animals'), 'cougar');
  assert.equal(find('cheetahs', 'fast-animals'), 'cheetah');
  assert.equal(find('foxes', 'fast-animals'), 'fox');
  assert.equal(find('girafe', 'fast-animals'), 'giraffe');
  assert.equal(find("Côte d'Ivoire", 'africa'), 'ivory coast');
  assert.equal(find('C++', 'programming'), 'c plus plus');
  assert.equal(find('C#', 'programming'), 'c sharp');
  assert.equal(find('The Mt. Fuji', 'mountains'), 'fuji');
});

test('wrong answers are rejected', () => {
  assert.equal(find('australia', 'landlocked'), undefined); // not a typo of austria
  assert.equal(find('sloth', 'fast-animals'), undefined);
  assert.equal(find('', 'fast-animals'), undefined);
  assert.equal(find('!!!', 'fast-animals'), undefined);
});

test('tiers sit on the right side of each threshold', () => {
  const name = (share) => R.tierFor(share).name;
  assert.equal(name(0.21), 'Root');
  assert.equal(name(0.2), 'Sapling');
  assert.equal(name(0.05), 'Canopy');
  assert.equal(name(0.005), 'Seed of Knowledge');
});

test('vine links add the bonus, misses score 0 and cut the vine', () => {
  const p = get('fast-animals');
  const lion = R.scoreTurn('lion', p, known, '');
  assert.equal(lion.letter, 'n');
  assert.equal(lion.linked, false);
  const nilgai = R.scoreTurn('nilgai', p, known, lion.letter);
  assert.equal(nilgai.metres, 1000 + R.VINE_BONUS);
  const miss = R.scoreTurn('teapot', p, known, 'a');
  assert.deepEqual([miss.metres, miss.letter], [0, '']);
});

test('the same seed gives the same prompts', () => {
  const pick = (seed) => R.shuffle(prompts, R.seededRandom(seed)).slice(0, 7).map((p) => p.id);
  assert.deepEqual(pick('2026-12-14'), pick('2026-12-14'));
  assert.notDeepEqual(pick('2026-12-14'), pick('2026-12-15'));
  assert.equal(new Set(pick('K7QX')).size, 7);
});

test('duel codes round-trip and junk is refused', () => {
  assert.deepEqual(R.parseDuelCode(' k7qx-4350 '), { code: 'K7QX', rival: 4350 });
  assert.deepEqual(R.parseDuelCode('K7QX-0'), { code: 'K7QX', rival: 0 });
  assert.deepEqual(R.parseDuelCode(R.newDuelCode()).rival, null);
  assert.equal(R.parseDuelCode('hello'), null);
});

test('real players shift the shares, and the seeds count as 300 players', () => {
  const { prompts: fresh } = R.loadPrompts(JSON.parse(readFileSync(new URL('./prompts.json', import.meta.url))));
  const p = fresh.find((q) => q.id === 'fast-animals');
  const okapi = p.answers.find((a) => a.name === 'okapi');
  const before = okapi.share;
  R.applyCounts(p, { okapi: 100 });
  assert.ok(Math.abs(okapi.share - (before * 300 + 100) / 400) < 1e-9);
  assert.equal(p.answers[0], okapi);
  assert.ok(Math.abs(p.answers.reduce((sum, a) => sum + a.share, 0) - 1) < 1e-9);
  R.applyCounts(p, {}); // counts replace each other, they don't pile up
  assert.ok(Math.abs(okapi.share - before) < 1e-9);
});

test('researched answers join the bank as new answers or as spellings', () => {
  const fresh = R.loadPrompts(JSON.parse(readFileSync(new URL('./prompts.json', import.meta.url))));
  const p = fresh.prompts.find((q) => q.id === 'fast-animals');
  const size = p.answers.length;
  R.learnAnswers(fresh, [
    { prompt_id: 'fast-animals', guess: 'test beast', accepted_as: 'test beast' },
    { prompt_id: 'fast-animals', guess: 'big kitty', accepted_as: 'lion' },
    { prompt_id: 'fast-animals', guess: 'lion', accepted_as: 'cheetah' }, // already known: ignored
    { prompt_id: 'deleted-prompt', guess: 'x', accepted_as: 'x' },
  ]);
  const named = (text) => R.findAnswer(text, p, fresh.known)?.answer.name;
  assert.equal(p.answers.length, size + 1);
  assert.equal(named('Test Beast'), 'test beast');
  assert.equal(named('big kitty'), 'lion');
  assert.equal(named('lion'), 'lion');
  assert.ok(Math.abs(p.answers.reduce((sum, a) => sum + a.share, 0) - 1) < 1e-9);
});

test('the prompt noun may be typed or left out', () => {
  assert.equal(find('Nile River', 'rivers'), 'nile');
  assert.equal(find('the River Thames', 'rivers'), 'thames');
  assert.equal(find('Red Sea', 'seas'), 'red');
  assert.equal(find('oak tree', 'trees'), 'oak');
  assert.equal(find('Mediteranean Sea', 'seas'), 'mediterranean');
  assert.equal(find('Mt. Shasta', 'mountains'), 'shasta');
  assert.equal(find('sea', 'seas'), undefined);
  assert.equal(find('cowboy hat', 'hats'), 'cowboy hat');
});

test('zones, timer speed-up and streaks', () => {
  assert.equal(R.ZONES[R.zoneIndex(0, false)].name, 'the roots');
  assert.equal(R.ZONES[R.zoneIndex(2900, false)].name, 'the cloud line');
  assert.equal(R.ZONES[R.zoneIndex(99999, true)].name, 'the starlit heights');
  assert.deepEqual([0, 3, 90].map((t) => R.secondsFor('endless', t)), [20, 19, 10]);
  assert.equal(R.secondsFor('daily', 6), 20);
  assert.equal(R.nextStreak(null, '2026-12-14').count, 1);
  assert.equal(R.nextStreak({ count: 4, date: '2026-12-31' }, '2027-01-01').count, 5);
  assert.equal(R.nextStreak({ count: 4, date: '2026-12-12' }, '2026-12-14').count, 1);
  assert.equal(R.nextStreak({ count: 4, date: '2026-12-14' }, '2026-12-14').count, 4);
});

test('shared results never contain the answers', () => {
  const text = R.shareText('T', [{ answer: 'okapi', tier: 5, linked: true }, { answer: null }], 1250);
  assert.equal(text, 'T\n1,250 m, 1 Vine Link\n🌟⬛');
});
