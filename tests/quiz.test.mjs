import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { validQuestion } from '../js/bank.mjs';
import { breakdown, combinedScope, createSession, pool, score, updateMistakes, validSession } from '../js/engine.mjs';
import { defaults, load, practiceNotice, save } from '../js/storage.mjs';
import { practiceEncouragement, translator } from '../js/i18n.mjs';

const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const { subjects } = await read('../data/catalog.json');
const [subject] = subjects;
const chapter = subject.chapters.find(item => item.id === "tls-ssl");
const questions = await read('../data/secure-protocols/tls-ssl.json');
const osiQuestions = await read('../data/secure-protocols/osi-tcp-ip.json');
const bank = new Map(questions.map(question => [question.id, question]));
const config = { subject: subject.id, chapter: chapter.id, category: '' };

test('practice feedback rotates through each localized set and stays stable for a restored question', () => {
  const started = 1795851234567;
  for (const language of ['en', 'ar']) {
    for (const [correct, count] of [[true, 20], [false, 10]]) {
      const phrases = Array.from({ length: count }, (_, index) => practiceEncouragement(language, correct, started, index));
      assert.equal(new Set(phrases).size, count);
      assert.ok(phrases.every(phrase => phrase.trim()));
      assert.equal(practiceEncouragement(language, correct, started, count), phrases[0]);
      const restored = JSON.parse(JSON.stringify({ started, index: 2 }));
      assert.equal(practiceEncouragement(language, correct, restored.started, restored.index), phrases[2]);
    }
  }
});

test('the course bank has valid bilingual questions, references, and resolvable images', async () => {
  const all = [];
  for (const [i, item] of subject.chapters.entries()) {
    const rows = await read('../data/' + subject.id + '/' + item.id + '.json');
    assert.equal(rows.length, [20,55,40,45][i]);
    for (const question of rows) {
      assert.ok(validQuestion(question, subject, item), question.id);
      assert.ok(!question.code && !question.demo);
      assert.ok(question.sourceReferences.length);
      for (const ref of question.sourceReferences) {
        assert.equal(ref.kind, 'chapter');
        assert.ok(ref.slideNumbers.every(n => n <= [14,55,47,40][i]));
      }
      if (question.image) assert.ok((await readFile(new URL('../' + question.image, import.meta.url))).length);
      for (const lang of ['ar','en']) {
        assert.equal(new Set(question.options.map(o => o.text[lang])).size, question.options.length);
      }
    }
    all.push(...rows);
  }
  const combined = { ...config, chapter: combinedScope };
  for (const language of ['ar', 'en']) {
    const prompts = all.map(q => q.text[language].trim().toLowerCase());
    assert.equal(new Set(prompts).size, all.length, 'Duplicate prompt in ' + language);
  }
  const fullBank = new Map(all.map(q => [q.id, q]));
  assert.equal(fullBank.size,160);
  for (const [category,count] of [['mcq',96],['tf',64],['diagram',35],['',160]]) {
    const selection = pool(all, { ...combined, category });
    assert.equal(selection.length,count);
    const session = createSession(selection,count);
    for (const entry of session.entries) {
      const q = fullBank.get(entry.id);
      if (q.category === 'tf') assert.deepEqual(entry.order,['a','b']);
      entry.selected = q.correctOptionId;
      entry.checked = true;
    }
    assert.ok(validSession(session,fullBank));
    assert.equal(score(session,fullBank).percent,100);
  }
  assert.equal(validQuestion({ ...questions[0], correctOptionId: 'missing' }, subject, chapter), false);
  assert.equal(validQuestion({ ...questions[0], image: '../unsafe.png', imageAlt: questions[0].text }, subject, chapter), false);
});

test('offline setup precaches every chapter and question image under the site path', async () => {
  const scope = 'https://example.test/ta3al7lni/';
  const listeners = new Map();
  const cached = new Set();
  runInNewContext(await readFile(new URL('../sw.js', import.meta.url), 'utf8'), {
    URL,
    Request,
    self: {
      registration: { scope },
      addEventListener: (event, listener) => listeners.set(event, listener)
    },
    caches: { open: async () => ({ addAll: requests => requests.forEach(request => cached.add(request.url)) }) }
  });

  await new Promise(resolve => listeners.get('install')({ waitUntil: resolve }));
  assert.ok(cached.has(scope + 'data/catalog.json'));
  for (const { id, chapters } of subjects) {
    for (const chapter of chapters) {
      const path = `data/${id}/${chapter.id}.json`;
      assert.ok(cached.has(scope + path), path);
      for (const { image } of await read('../' + path)) {
        if (image) assert.ok(cached.has(scope + image), image);
      }
    }
  }
});

test('practice can filter questions by category', () => {
  assert.deepEqual(pool(questions, config), questions);
  assert.deepEqual(pool(questions, { ...config, category: 'tf' }),
    questions.filter(question => question.category === 'tf'));
  assert.deepEqual(pool(questions, { ...config, category: 'unknown' }), []);
});

test('current answers resume while retired questions expire', () => {
  const revisedBank = new Map([...questions, ...osiQuestions].map(question => [question.id, question]));
  const retainedId = questions[0].id;
  const retiredId = 'osi-tcp-ip-data-direction';
  const saved = JSON.parse(JSON.stringify({
    mode: 'practice', started: 1000, deadline: null, index: 0,
    entries: [{ id: retainedId, order: ['c', 'a', 'd', 'b'], selected: 'a', checked: true }]
  }));
  assert.equal(practiceNotice(saved, revisedBank, false), null);
  assert.equal(score(saved, revisedBank, 2000).percent, 100);

  const stale = structuredClone(saved);
  stale.entries.push({ id: retiredId, order: ['b', 'd', 'a', 'c'], selected: 'a', checked: true });
  assert.equal(validSession(stale, revisedBank), false);
  assert.equal(practiceNotice(stale, revisedBank, false), 'expiredBank');
});

test('optional source references accept chapters, source files, and Wireshark screenshots', () => {
  const question = { ...questions[0], sourceReferences: [
    { kind: 'chapter', chapterName: 'Example title', slideNumbers: [2, 7] },
    { kind: 'code', filename: 'example.py', lineNumbers: [10, 11] },
    { kind: 'wireshark', screenshot: 'example.png' }
  ] };
  assert.equal(validQuestion(question, subject, chapter), true);
  for (const reference of [
    { kind: 'chapter', chapterName: ' ', slideNumbers: [2] },
    { kind: 'chapter', chapterName: 'Example', slideNumbers: [0] },
    { kind: 'code', filename: 'example.py', lineNumbers: [1, 1] },
    { kind: 'wireshark', screenshot: '' },
    { kind: 'other' },
    null
  ]) {
    assert.equal(validQuestion({ ...question, sourceReferences: [reference] }, subject, chapter), false);
  }
  assert.equal(validQuestion({ ...question, sourceReferences: 'example.png' }, subject, chapter), false);
});

test('new quizzes randomize questions and answer order while retaining correct IDs', () => {
  const first = createSession(questions, 10, 1000, () => 0);
  const second = createSession(questions, 10, 1000, () => 0.99);
  assert.equal(first.entries.length, 10);
  assert.notDeepEqual(first.entries.map(item => item.id), second.entries.map(item => item.id));
  assert.notDeepEqual(first.entries[0].order, second.entries[0].order);
  for (const entry of first.entries) {
    entry.selected = bank.get(entry.id).correctOptionId;
    entry.checked = true;
  }
  assert.equal(score(first, bank, 2000).percent, 100);
});

test('practice scores checked answers and treats unchecked choices as unanswered', () => {
  const session = createSession(questions.slice(0, 3), 3, 1000, () => 0.99);
  const [first, second, third] = session.entries;
  Object.assign(first, { selected: bank.get(first.id).correctOptionId, checked: true });
  second.selected = bank.get(second.id).options.find(option => option.id !== bank.get(second.id).correctOptionId).id;
  second.checked = true;
  third.selected = bank.get(third.id).correctOptionId;
  const result = score(session, bank, 70000);
  assert.deepEqual([result.correct, result.incorrect, result.unanswered, result.percent], [1, 1, 1, 33]);
  assert.deepEqual(breakdown(result, bank, 'category').get('mcq'), { total: 3, correct: 1 });
});

test('storage restores a quiz unchanged across preference updates and rejects stale questions', () => {
  const values = new Map();
  const storage = () => ({ getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) });
  const state = defaults();
  state.active = createSession(questions, 15, 1000);
  state.active.index = 4;
  state.active.entries[4].selected = 'b';
  state.active.entries[4].flagged = false; // Older practice sessions include this field.
  state.history.push({ mode: 'exam', percent: 75, correct: 3 });
  state.language = 'ar';
  state.theme = 'dark';
  assert.equal(save(storage, state), true);
  assert.deepEqual(load(storage).state, state);
  assert.ok(validSession(load(storage).state.active, bank));
  assert.equal(practiceNotice(state.active, bank, false), null);
  const stale = structuredClone(state.active);
  stale.entries[0].id = 'removed-question';
  assert.equal(practiceNotice(stale, bank, false), 'expiredBank');
  assert.equal(practiceNotice(stale, bank, true), 'partialSession');
  const oldExam = { ...state.active, mode: 'exam', deadline: 2000 };
  assert.equal(practiceNotice(oldExam, bank, false), 'retiredExam');
  assert.equal(validSession(oldExam, bank), false);
  assert.deepEqual(load(storage).state.history, [{ mode: 'exam', percent: 75, correct: 3 }]);
  assert.notEqual(translator('en')('question', { index: 5, total: 15 }), translator('ar')('question', { index: 5, total: 15 }));
  assert.equal(load(() => { throw new Error('Disabled'); }).failed, true);
});

test('correct retries clear active mistakes and preserve earlier scores', () => {
  const question = questions[0];
  const session = createSession([question], 1, 1000);
  const [entry] = session.entries;
  entry.selected = question.options.find(option => option.id !== question.correctOptionId).id;
  assert.equal(score(session, bank, 2000).unanswered, 1);
  entry.checked = true;
  const history = [score(session, bank, 2000)];
  const mistakes = updateMistakes([], history[0].items);
  assert.deepEqual(mistakes, [question.id]);
  entry.selected = question.correctOptionId;
  assert.deepEqual(updateMistakes(mistakes, score(session, bank, 3000).items), []);
  assert.equal(history[0].incorrect, 1);
});
