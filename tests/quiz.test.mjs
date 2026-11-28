import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { validQuestion } from '../js/bank.mjs';
import { breakdown, combinedScope, createSession, pool, remaining, score, updateMistakes, validSession } from '../js/engine.mjs';
import { defaults, load, save } from '../js/storage.mjs';
import { translator } from '../js/i18n.mjs';

const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const { subjects: [subject] } = await read('../data/catalog.json');
const [chapter] = subject.chapters;
const questions = await read('../data/secure-protocols/tls-ssl.json');
const bank = new Map(questions.map(question => [question.id, question]));
const config = { subject: subject.id, chapter: chapter.id, difficulty: 'mixed', categories: chapter.categories.map(item => item.id) };

test('the course bank has valid bilingual questions, references, and resolvable images', async () => {
  assert.ok(questions.length > 0);
  assert.equal(bank.size, questions.length);
  for (const category of config.categories) {
    assert.ok(questions.some(question => question.category === category));
  }
  for (const question of questions) {
    assert.ok(!question.demo && validQuestion(question, subject, chapter), question.id);
    assert.ok(question.sourceReferences?.length, question.id);
    if (question.image) assert.ok((await readFile(new URL('../' + question.image, import.meta.url))).length);
  }
  assert.equal(validQuestion({ ...questions[0], correctOptionId: 'missing' }, subject, chapter), false);
  assert.equal(validQuestion({ ...questions[0], image: '../unsafe.png', imageAlt: questions[0].text }, subject, chapter), false);
});

test('filtering handles mixed categories, difficulty, and an empty selection', () => {
  assert.equal(pool(questions, config).length, questions.length);
  assert.equal(pool(questions, { ...config, categories: [] }).length, 0);
  const expected = questions.filter(question => question.category !== 'wireshark' && question.difficulty === 'medium');
  assert.ok(expected.length > 0);
  assert.deepEqual(pool(questions, { ...config, categories: ['python', 'theory'], difficulty: 'medium' }), expected);
});

test('OSI and TCP/IP questions are chapter-scoped and the combined exam preserves saved quizzes', async () => {
  const osiChapter = subject.chapters.find(item => item.id === 'osi-tcp-ip');
  const osiQuestions = await read('../data/secure-protocols/osi-tcp-ip.json');
  const all = [...questions, ...osiQuestions];
  const combinedBank = new Map(all.map(question => [question.id, question]));
  assert.equal(combinedBank.size, all.length);
  assert.ok(osiQuestions.length);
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
      && reference.slideNumbers?.length && reference.slideNumbers.every(slide => slide <= 55)), question.id);
    assert.ok(question.sourceReferences?.length, question.id);
  }
  assert.deepEqual(pool(all, config), questions);
  assert.deepEqual(pool(all, { ...config, chapter: osiChapter.id, categories: osiChapter.categories.map(item => item.id) }), osiQuestions);
  const combined = pool([...all, { ...questions[0], subjectId: 'other' }],
    { ...config, chapter: combinedScope, categories: [], difficulty: 'hard' });
  assert.deepEqual(combined, all);
  const auditedKeys = await read('./fixtures/legacy-answer-keys.json');
  assert.equal(auditedKeys.length, 97);
  const oldQuiz = {
    mode: 'practice', started: 1, deadline: null, index: 1,
    entries: auditedKeys.map(([id, key]) => ({
      id, order: ['d', 'b', 'a', 'c'], selected: key, checked: true, flagged: false
    }))
  };
  assert.ok(validSession(oldQuiz, combinedBank));
  assert.equal(score(oldQuiz, combinedBank).percent, 100);
  const exam = createSession(combined, 'exam', combined.length, 0);
  assert.ok(validSession(exam, combinedBank));
  for (const entry of exam.entries) entry.selected = combinedBank.get(entry.id).correctOptionId;
  assert.equal(score(exam, combinedBank).percent, 100);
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
  const first = createSession(questions, 'practice', 10, 0, 1000, () => 0);
  const second = createSession(questions, 'practice', 10, 0, 1000, () => 0.99);
  assert.equal(first.entries.length, 10);
  assert.notDeepEqual(first.entries.map(item => item.id), second.entries.map(item => item.id));
  assert.notDeepEqual(first.entries[0].order, second.entries[0].order);
  for (const entry of first.entries) {
    entry.selected = bank.get(entry.id).correctOptionId;
    entry.checked = true;
  }
  assert.equal(score(first, bank, 2000).percent, 100);
});

test('exam grading distinguishes omissions and uses the deadline for elapsed time', () => {
  const session = createSession(questions.slice(0, 3), 'exam', 3, 1, 1000, () => 0.99);
  session.entries[0].selected = bank.get(session.entries[0].id).correctOptionId;
  const second = bank.get(session.entries[1].id);
  session.entries[1].selected = second.options.find(option => option.id !== second.correctOptionId).id;
  session.entries[2].flagged = true;
  assert.equal(remaining(session, 5000), 56);
  assert.equal(remaining(session, 70000), 0);
  const result = score(session, bank, 70000);
  assert.deepEqual([result.correct, result.incorrect, result.unanswered, result.percent, result.seconds], [1, 1, 1, 33, 60]);
  assert.deepEqual(breakdown(result, bank, 'category').get('theory'), { total: 3, correct: 1 });
});

test('storage restores a quiz unchanged across preference updates and rejects stale questions', () => {
  const values = new Map();
  const storage = () => ({ getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) });
  const state = defaults();
  state.active = createSession(questions, 'exam', 15, 2, 1000);
  state.active.index = 4;
  state.active.entries[4].selected = 'b';
  state.active.entries[4].flagged = true;
  state.language = 'ar';
  state.theme = 'dark';
  assert.equal(save(storage, state), true);
  assert.deepEqual(load(storage).state, state);
  assert.ok(validSession(load(storage).state.active, bank));
  assert.equal(validSession(state.active, new Map()), false);
  assert.notEqual(translator('en')('question', { index: 5, total: 15 }), translator('ar')('question', { index: 5, total: 15 }));
  assert.equal(load(() => { throw new Error('Disabled'); }).failed, true);
});

test('correct retries clear active mistakes and preserve earlier scores', () => {
  const question = questions[0];
  const session = createSession([question], 'practice', 1, 0, 1000);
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
