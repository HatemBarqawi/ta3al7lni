import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { validQuestion } from '../js/bank.mjs';
import { breakdown, combinedScope, createSession, pool, score, updateMistakes, validSession } from '../js/engine.mjs';
import { defaults, load, practiceNotice, save } from '../js/storage.mjs';
import { practiceEncouragement, translator } from '../js/i18n.mjs';

const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const { subjects: [subject] } = await read('../data/catalog.json');
const [chapter] = subject.chapters;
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
  assert.equal(questions.length, 40);
  assert.equal(bank.size, questions.length);
  for (const [category, count] of [['theory', 30], ['python', 6], ['wireshark', 4]]) {
    assert.equal(questions.filter(question => question.category === category).length, count);
  }
  for (const question of questions) {
    assert.ok(!question.demo && validQuestion(question, subject, chapter), question.id);
    assert.ok(question.sourceReferences?.length, question.id);
    if (question.image) assert.ok((await readFile(new URL('../' + question.image, import.meta.url))).length);
  }
  assert.equal(validQuestion({ ...questions[0], correctOptionId: 'missing' }, subject, chapter), false);
  assert.equal(validQuestion({ ...questions[0], image: '../unsafe.png', imageAlt: questions[0].text }, subject, chapter), false);
});

test('practice can filter questions by category', () => {
  assert.deepEqual(pool(questions, config), questions);
  assert.deepEqual(pool(questions, { ...config, category: 'python' }),
    questions.filter(question => question.category === 'python'));
  assert.deepEqual(pool(questions, { ...config, category: 'unknown' }), []);
});

test('each chapter has valid questions and combined practice contains exactly 60', async () => {
  const osiChapter = subject.chapters.find(item => item.id === 'osi-tcp-ip');
  const all = [...questions, ...osiQuestions];
  const combinedBank = new Map(all.map(question => [question.id, question]));
  assert.equal(combinedBank.size, all.length);
  assert.equal(osiQuestions.length, 20);
  for (const language of ['en', 'ar']) {
    const normalize = value => value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
    assert.equal(new Set(all.map(question => normalize(question.text[language]))).size, all.length);
    for (const question of all) {
      assert.equal(new Set(question.options.map(option => normalize(option.text[language]))).size, 4, question.id);
    }
  }
  for (const question of osiQuestions) {
    assert.ok(validQuestion(question, subject, osiChapter), question.id);
    assert.ok(question.sourceReferences?.every(reference => reference.kind === 'chapter'
      && reference.chapterName === 'OSI Model and TCP/IP Model'
      && reference.slideNumbers?.length && reference.slideNumbers.every(slide => slide <= 55)), question.id);
    assert.ok(question.sourceReferences?.length, question.id);
    assert.ok(!question.code && !question.image, question.id);
  }
  assert.deepEqual(pool(all, config), questions);
  assert.deepEqual(pool(all, { ...config, chapter: osiChapter.id }), osiQuestions);
  const combined = pool([...all, { ...questions[0], subjectId: 'other' }],
    { ...config, chapter: combinedScope });
  assert.deepEqual(combined, all);
  const auditedKeys = await read('./fixtures/legacy-answer-keys.json');
  assert.equal(auditedKeys.length, 97);
  for (const [id, key] of auditedKeys) {
    if (combinedBank.has(id)) assert.equal(combinedBank.get(id).correctOptionId, key, id);
  }
  const practice = createSession(combined, 60);
  assert.ok(validSession(practice, combinedBank));
  assert.equal(practice.entries.length, 60);

});

test('the OSI revision keeps compatible saved answers and rejects sessions with retired questions', () => {
  const revisedBank = new Map([...questions, ...osiQuestions].map(question => [question.id, question]));
  const retainedId = 'osi-tcp-ip-encapsulation';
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
  assert.deepEqual(breakdown(result, bank, 'category').get('theory'), { total: 3, correct: 1 });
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
