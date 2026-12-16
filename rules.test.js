// Run with:  node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as R from './rules.js';

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url)));
const extras = read('./extras.json');
const { prompts, known } = R.loadPrompts(read('./prompts.json'), extras);
const get = (id) => prompts.find((p) => p.id === id);
const find = (text, id) => R.findAnswer(text, get(id), known)?.answer.name;

test('the prompt bank is well formed', () => {
  assert.ok(prompts.length >= 40);
  assert.equal(new Set(prompts.map((p) => p.id)).size, prompts.length);
  for (const p of prompts) {
    assert.ok(p.answers.length >= 30, `${p.id}: ${p.answers.length} answers`);
    const spellings = p.answers.flatMap((a) => a.spellings);
    assert.equal(new Set(spellings).size, spellings.length, `${p.id}: repeated spelling`);
    assert.ok(!spellings.includes(''), `${p.id}: empty spelling`);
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
  assert.equal(R.normalize('Malmø, Łódź, Ærø, Straße'), 'malmo lodz aero strasse');
  assert.ok(find('Malmø', 'airports') && find('Tromsø', 'airports'));
});

test('wrong answers are rejected', () => {
  assert.equal(find('australia', 'landlocked'), undefined); // not a typo of austria
  assert.equal(find('sloth', 'fast-animals'), undefined);
  assert.equal(find('', 'fast-animals'), undefined);
  assert.equal(find('!!!', 'fast-animals'), undefined);
});

test('swapped letters are forgiven, and near misses are recognised', () => {
  assert.equal(R.editDistance('zues', 'zeus'), 1);
  assert.equal(R.editDistance('kitten', 'sitting'), 3);
  assert.equal(find('zues', 'gods'), 'zeus');
  assert.equal(find('wofl', 'fast-animals'), 'wolf');
  assert.equal(find('bolf', 'fast-animals'), undefined); // a changed letter is too much in 4
  assert.equal(find('tiranosaurus', 'dinosaurs'), 't rex'); // not titanosaurus, which sounds wrong
  assert.ok(R.isPartOfAnswer('whale', get('black-white')));
  assert.ok(!R.isPartOfAnswer('teapot', get('cheese')));
  assert.ok(!R.isPartOfAnswer('', get('cheese')));
});

test('misspellings are matched to what they sound like', () => {
  const meant = (text, id) => R.suggest(text, get(id), known);
  assert.equal(R.soundOf('fenix'), R.soundOf('phoenix'));
  assert.equal(meant('pakisefalosaurus', 'dinosaurs'), 'pachycephalosaurus');
  assert.equal(meant('masachoosits', 'us-states'), 'massachusetts');
  assert.equal(meant('newmonia', 'illnesses'), 'pneumonia');
  assert.equal(meant('freeda kalo', 'artists'), 'frida kahlo');
  assert.equal(meant('dotson', 'dog-breeds'), 'dachshund');        // only the list knows this one
  assert.equal(meant('columbia', 'americas'), 'colombia');         // a real word, but it sounds the same
  assert.equal(meant('australia', 'landlocked'), null);            // a real word that's simply wrong
  assert.equal(meant('1985', 'books'), null);                      // "1984" has no letters to light
  for (const junk of ['teapot', 'zzqqplok', 'ab', '', '!!!', 'constructor']) assert.equal(meant(junk, 'cheese'), null, junk);
});

test('the game learns common misspellings without accepting them', () => {
  const bank = R.loadPrompts([{ id: 'x', text: 'Name a dog', answers: 'dachshund, poodle' }]);
  R.learnAnswers(bank, [{ prompt_id: 'x', guess: 'wiener dawg', accepted_as: '~dachshund' }]);
  assert.equal(R.findAnswer('wiener dawg', bank.prompts[0], bank.known), null);
  assert.equal(R.suggest('wiener dawg', bank.prompts[0], bank.known), 'dachshund');
});

test('every "ends in A" answer ends in A', () => {
  for (const a of get('ends-in-a').answers) for (const s of a.spellings) assert.match(s, /a$/);
});

test('only dark letters lift you, and each counts once', () => {
  assert.equal(R.freshLetters('banana', 'a'), 'bn');
  const p = get('fast-animals');
  const lion = R.scoreTurn('LION', p, known, '');
  assert.deepEqual([lion.answer, lion.fresh, lion.metres, lion.lit], ['lion', 'lion', 400, 'ilno']);
  const fox = R.scoreTurn('foxes', p, known, lion.lit); // "es" is not part of fox
  assert.deepEqual([fox.fresh, fox.metres, fox.lit], ['fx', 800, 'filnox']);
  assert.equal(R.scoreTurn('lion', p, known, lion.lit).metres, 0);
  const miss = R.scoreTurn('teapot', p, known, 'ab');
  assert.deepEqual([miss.answer, miss.metres, miss.lit], [null, 0, 'ab']);
});

test('letters come from the matched spelling, so typos light nothing extra', () => {
  const p = get('fast-animals');
  assert.equal(R.scoreTurn('girqffe', p, known, '').fresh, 'girafe');
  assert.equal(R.scoreTurn('puma', p, known, '').fresh, 'puma'); // the name you used, not "cougar"
});

test('after all 26 letters, daily and endless climbs go on with every letter again', () => {
  for (const order of [R.dailyPrompts(prompts, '2026-12-15'), R.endlessOrder(prompts, [], () => 0.3)]) {
    let lit = '', height = 0;
    const turns = order.slice(0, 7).map((prompt) => {
      const turn = R.scoreTurn(R.bestAnswer(prompt, lit), prompt, known, lit);
      lit = turn.lit;
      height += turn.metres;
      return { ...turn, height };
    });
    const at = turns.findIndex((turn) => turn.full);
    assert.ok(at > 0 && at < 6);
    assert.equal(turns[at].lit, '');
    assert.ok(turns[at + 1].fresh.length > 5); // letters used before count again
    assert.ok(turns[at + 1].height > turns[at].height); // and the same climb carries on
  }
});

test('a full tree pays the bonus and starts over', () => {
  const lit = R.ALPHABET.replace('x', '');
  const turn = R.scoreTurn('fox', get('fast-animals'), known, lit);
  assert.deepEqual([turn.full, turn.metres, turn.lit], [true, 500 + R.FULL_TREE_BONUS, '']);
  // No daily climb can pass this: two resets, then a last answer with all 26 letters. If it
  // changes, also change the limit in leaderboard_submit (supabase/leaderboard.sql).
  assert.equal(2 * (R.metresFor(R.ALPHABET) + R.FULL_TREE_BONUS) + R.metresFor(R.ALPHABET), 20700);
  // Four rarities, and every letter belongs to one of them.
  assert.deepEqual([...new Set([...'ebfq'].map(R.letterValue))], [100, 200, 300, 500]);
});

test('scoring a list matches scoring turn by turn', () => {
  const p = get('fast-animals');
  const { results, height, lit } = R.scoreAll(['lion', '', 'fox'], [p, p, p], known);
  assert.deepEqual(results.map((r) => r.metres), [400, 0, 800]);
  assert.deepEqual([height, lit], [1200, 'filnox']);
});

test('a party is ranked by height, and level players share a place', () => {
  const order = R.standings([{ name: 'a', height: 300 }, { name: 'b', height: 900 }, { name: 'c', height: 300 }, { name: 'd', height: 0 }]);
  assert.deepEqual(order.map(({ name, rank }) => name + rank), ['b1', 'a2', 'c2', 'd4']);
});

test('the best answer really is the best', () => {
  const p = get('fast-animals');
  const best = R.metresFor(R.freshLetters(R.bestAnswer(p, 'aeiou'), 'aeiou'));
  for (const a of p.answers) for (const s of a.spellings) assert.ok(R.metresFor(R.freshLetters(s, 'aeiou')) <= best);
});

test('everyone gets the same daily prompts, even after new ones are added', () => {
  const pick = (date, bank = prompts) => R.dailyPrompts(bank, date).map((p) => p.id);
  assert.deepEqual(pick('2026-12-14'), pick('2026-12-14'));
  assert.notDeepEqual(pick('2026-12-14'), pick('2026-12-15'));
  assert.equal(new Set(pick('2026-12-14')).size, 7);
  // A new prompt at the end of the list changes one place at most, and the other six stay.
  for (let i = 0; i < 50; i++) {
    const after = pick('2026-12-14', [...prompts, { id: `new ${i}` }]);
    assert.ok(pick('2026-12-14').filter((id) => after.includes(id)).length >= 6);
  }
});

test('a daily prompt stays away for at least two weeks', () => {
  const lastSeen = new Map();
  for (let day = 0; day < 400; day++) {
    const today = R.dailyPrompts(prompts, new Date(Date.UTC(2026, 11, 1 + day)).toISOString().slice(0, 10));
    assert.equal(new Set(today).size, 7); // needs at least 147 prompts in the bank
    for (const { id } of today) {
      if (lastSeen.has(id)) assert.ok(day - lastSeen.get(id) > 14, id);
      lastSeen.set(id, day);
    }
  }
  assert.ok(lastSeen.size > 147); // and every group gets its turn
});

test('getting close to a full keyboard is announced once, at the right moment', () => {
  const after = (count, fresh) => R.milestone({ full: false, fresh: 'x'.repeat(fresh), lit: R.ALPHABET.slice(0, count) });
  assert.equal(after(12, 5), '');
  assert.equal(after(13, 1), 'Halfway! 13 letters lit');
  assert.equal(after(15, 2), '');
  assert.equal(after(21, 9), '21 letters lit!'); // passed both marks: only the bigger one
  assert.equal(after(23, 1), 'Only 3 letters left!');
  assert.equal(after(25, 1), 'Only 1 letter left!');
  assert.equal(after(25, 0), ''); // nothing new was lit
  assert.equal(R.milestone({ full: true, fresh: 'x', lit: '' }), '');
});

test('party codes are tidied and junk is refused', () => {
  assert.equal(R.parsePartyCode(' kqxt '), 'KQXT');
  for (const junk of ['', 'KQX', 'KQXTT', 'KAXT', 'K1XT']) assert.equal(R.parsePartyCode(junk), null);
});

test('a new endless climb starts with prompts you have not seen lately', () => {
  let recent = [], last = '';
  for (let game = 0; game < 50; game++) {
    const order = R.endlessOrder(prompts, recent, Math.random).map((p) => p.id);
    assert.equal(new Set(order).size, prompts.length); // every prompt once
    const opening = order.slice(0, 25);
    assert.ok(!opening.some((id) => recent.includes(id)));
    assert.notEqual(opening.join(), last);
    last = opening.join();
    recent = [...recent.filter((id) => !opening.includes(id)), ...opening].slice(-Math.floor(prompts.length / 2));
  }
});

test('practice climbers fill a board and make way for real players', () => {
  const day = '2026-12-14';
  const empty = R.fillBoard({ top: [], me: null }, day);
  assert.equal(empty.top.length, 10);
  assert.ok(empty.top.every((row, i) => row.bot && row.rank === i + 1 && R.parseName(row.name)));
  assert.equal(new Set(empty.top.map((row) => row.name)).size, 10);
  assert.deepEqual(empty, R.fillBoard({ top: [], me: null }, day)); // the same for everyone
  assert.notDeepEqual(empty.top, R.fillBoard({ top: [], me: null }, '2026-12-15').top);

  // Even a low real score gets a place, and a real name is never doubled.
  const real = { rank: 1, name: empty.top[0].name, height: 100 };
  const { top, me } = R.fillBoard({ top: [real], me: real }, day);
  assert.equal(top.length, 10);
  assert.equal(me.rank, 10);
  assert.equal(top.filter((row) => row.name === real.name).length, 1);

  const full = { top: Array.from({ length: 10 }, (_, i) => ({ rank: i + 1, name: `p_${i}`, height: 100 })), me: null };
  assert.deepEqual(R.fillBoard(full, day), full);
});

test('leaderboard names are tidied and odd ones are refused', () => {
  assert.equal(R.parseName('  Fox_99 '), 'Fox_99');
  for (const bad of ['', 'ab', 'two words', 'a'.repeat(17), '<b>hi</b>', 'fóx']) assert.equal(R.parseName(bad), null);
});

test('researched answers join the bank as new answers or as spellings', () => {
  const fresh = R.loadPrompts(JSON.parse(readFileSync(new URL('./prompts.json', import.meta.url))));
  const p = fresh.prompts.find((q) => q.id === 'fast-animals');
  const size = p.answers.length;
  const rows = [
    { prompt_id: 'fast-animals', guess: 'test beast', accepted_as: 'test beast' },
    { prompt_id: 'fast-animals', guess: 'big kitty', accepted_as: 'lion' },
    { prompt_id: 'fast-animals', guess: 'lion', accepted_as: 'cheetah' }, // already known: ignored
    { prompt_id: 'deleted-prompt', guess: 'x', accepted_as: 'x' },
  ];
  R.learnAnswers(fresh, rows);
  const once = structuredClone(p);
  R.learnAnswers(fresh, rows); // every party fetches the list again, which must change nothing
  assert.deepEqual(p, once);
  const named = (text) => R.findAnswer(text, p, fresh.known)?.answer.name;
  assert.equal(p.answers.length, size + 1);
  assert.equal(named('Test Beast'), 'test beast');
  assert.equal(named('big kitty'), 'lion');
  assert.equal(named('lion'), 'lion');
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

test('a prompt noun may be several words', () => {
  assert.equal(find('Zion National Park', 'national-parks'), 'zion');
  assert.equal(find('vanilla ice cream', 'ice-cream'), 'vanilla');
  assert.equal(find('national park', 'national-parks'), undefined);
});

test('zones, timer speed-up and streaks', () => {
  assert.equal(R.ZONES[R.zoneIndex(0, false)].name, 'the roots');
  assert.equal(R.ZONES[R.zoneIndex(2000, false)].name, 'the cloud line');
  assert.equal(R.ZONES[R.zoneIndex(99999, true)].name, 'the starlit heights');
  assert.deepEqual([0, 3, 90].map((t) => R.secondsFor('endless', t)), [25, 24, 12]);
  assert.equal(R.secondsFor('daily', 6), 25);
  assert.equal(R.nextStreak(null, '2026-12-14').count, 1);
  assert.equal(R.nextStreak({ count: 4, date: '2026-12-31' }, '2027-01-01').count, 5);
  assert.equal(R.nextStreak({ count: 4, date: '2026-12-11' }, '2026-12-14').count, 1);
  // One missed day is forgiven, but not again within 7 days.
  let streak = R.nextStreak({ count: 4, date: '2026-12-12' }, '2026-12-14');
  assert.deepEqual([streak.count, streak.forgiven], [5, '2026-12-14']);
  assert.equal(R.streakStatus(streak, '2026-12-15'), 'yes');
  assert.equal(R.nextStreak(streak, '2026-12-16').count, 1);
  streak = { count: 9, date: '2026-12-19', forgiven: '2026-12-14' };
  assert.equal(R.streakStatus(streak, '2026-12-21'), 'forgiven');
  assert.equal(R.streakStatus({ ...streak, forgiven: '2026-12-15' }, '2026-12-21'), null);
  assert.equal(R.streakStatus(null, '2026-12-21'), null);
  assert.equal(R.nextStreak({ count: 4, date: '2026-12-14' }, '2026-12-14').count, 4);
  // The total survives a missed day, starts from an old save's streak, and counts a day once.
  assert.equal(R.nextStreak(null, '2026-12-14').total, 1);
  assert.equal(R.nextStreak({ count: 1, total: 4, date: '2026-12-10' }, '2026-12-14').total, 5);
  assert.equal(R.nextStreak({ count: 3, date: '2026-12-13' }, '2026-12-14').total, 4);
  assert.equal(R.nextStreak({ count: 1, total: 4, date: '2026-12-14' }, '2026-12-14').total, 4);
  // Flying west can make it yesterday again. That must not break the streak.
  assert.equal(R.nextStreak({ count: 10, total: 10, date: '2026-12-15' }, '2026-12-14').count, 10);
});

test('the next reward is the nearest locked one, and two can come together', () => {
  const rewards = [{ id: 'a', climbs: 0 }, { id: 'b', climbs: 3 }, { id: 'c', climbs: 10 }, { id: 'd', climbs: 10 }];
  const next = (done) => { const r = R.nextReward(rewards, done); return r && [r.items.map((i) => i.id).join(''), r.left, r.at]; };
  assert.deepEqual(next(0), ['b', 3, 3]);
  assert.deepEqual(next(3), ['cd', 7, 10]); // the one you just unlocked is not the next one
  assert.deepEqual(next(9), ['cd', 1, 10]);
  assert.equal(next(10), null);
});

test('progress saved online only replaces yours when it is further', () => {
  const mine = { count: 2, total: 6, date: '2026-12-14' };
  assert.equal(R.furthestStreak(mine, { climbs: 6, streak: 6, day: '2026-12-01' }), mine);
  assert.equal(R.furthestStreak(null, { climbs: 0, streak: 0, day: null }), null);
  assert.deepEqual(R.furthestStreak(null, { climbs: 14, streak: 3, day: '2026-12-14' }),
    { count: 3, total: 14, date: '2026-12-14' });
});

test('profile codes may be pasted with dashes, spaces or capitals', () => {
  const code = '0123456789abcdef0123456789abcdef';
  assert.equal(R.parseTicket(` ${code.toUpperCase()}\n`), code);
  assert.equal(R.parseTicket('01234567-89ab-cdef-0123-456789abcdef'), code);
  for (const junk of ['', 'KQXT', code.slice(1), `${code}0`, code.replace('a', 'g')]) assert.equal(R.parseTicket(junk), null);
});

test('rare answers count once they have been added', () => {
  const late = R.loadPrompts(read('./prompts.json'));
  const ask = () => R.findAnswer('Ypsilanti', late.prompts.find((p) => p.id === 'us-cities'), late.known);
  assert.equal(ask(), null);
  R.addExtras(late.prompts, extras);
  assert.ok(ask());
});

test('no file uses a regex that older iPhones cannot read', () => {
  for (const file of ['main', 'rules', 'art', 'mountain', 'city', 'skins', 'pixels', 'sound', 'database']) {
    const code = readFileSync(new URL(`./${file}.js`, import.meta.url), 'utf8').replace(/\/\/.*/g, '');
    assert.doesNotMatch(code, /\(\?<[=!]/, file);
  }
});

test('shared results never contain the answers', () => {
  const results = [{ answer: 'okapi', level: 5, lit: 'aikop' }, { answer: null, lit: 'aikop' }];
  assert.equal(R.shareText('T', results, 1250), 'T\n1,250 m, 5 of 26 letters\n🌟⬛');
  assert.equal(R.lettersLit([{ full: true, lit: '' }]), '1 keyboard reset');
  assert.equal(R.lettersLit([{ full: true, lit: '' }, { full: true, lit: '' }, { lit: 'abc' }]), '2 keyboard resets and 3 of 26 letters');
});

test('small differences in writing, rare answers and describing words all count', () => {
  const answerTo = (id, guess) => R.findAnswer(guess, prompts.find((p) => p.id === id), known)?.typed ?? null;
  const right = {
    'animated-movies': ['Batman Bad Blood', 'peanuts', 'Batman'], 'horror-movies': ['Incantation', 'the conjuring'],
    sandwiches: ['olives', 'salami', 'PB&J'], 'star-wars': ['kenobi'], tools: ['screwbit', 'rusty hammer'],
    jobs: ['zoo animal handler', 'high school teacher'], gods: ['zeus'], 'egg-layers': ['sea horses', 'Red Eyed Treefrog'],
    'us-cities': ['Ypsilanti'], dessert: ['grandmas cherry pie'],
    // These are also answers to other prompts (shoes, pizza toppings), which must not block them here.
    clothing: ['cowboy boots'], vegetables: ['green bell pepper'],
  };
  for (const [id, guesses] of Object.entries(right)) {
    for (const guess of guesses) assert.ok(answerTo(id, guess), `${id}: ${guess}`);
  }
  const wrong = {
    metals: ['krypton', 'neon', 'xenon'], landlocked: ['iran', 'iraq'], 'olympic-cities': ['madrid', 'dubai', 'qatar'],
    'drive-left': ['zebra'], dessert: ['antarctica'], stringless: ['ukulele', 'guitar', 'violin'], mountains: ['rome'],
    'egg-layers': ['dog', 'cow', 'horse'], 'fast-animals': ['sloth', 'snail'], 'tree-fruit': ['teapot', 'strawberry'],
    africa: ['brazil'], presidents: ['sylvester'], reptiles: ['frog', 'eagle'], insects: ['spider'], fish: ['whale', 'dolphin'],
    trees: ['rose'], languages: ['python'], vegetables: ['chicken'], 'no-ball-sports': ['tennis'],
  };
  for (const [id, guesses] of Object.entries(wrong)) {
    for (const guess of guesses) assert.equal(answerTo(id, guess), null, `${id}: ${guess}`);
  }
  // A describing word earns nothing: only the letters of "pie" light up.
  assert.equal(answerTo('dessert', 'zqx wvk cherry pie') !== null, true);
  assert.equal(answerTo('dessert', 'zqx wvk cherry pie').includes('z'), false);
});

test('every list in extras.json belongs to a prompt', () => {
  for (const id of Object.keys(extras)) assert.ok(prompts.some((p) => p.id === id), id);
});
