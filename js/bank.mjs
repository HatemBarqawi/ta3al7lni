import { difficulties } from './engine.mjs';

const bilingual = value => ['en', 'ar'].every(language => typeof value?.[language] === 'string' && value[language].trim());
const key = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(value);
const asset = value => typeof value === 'string'
  && /^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:png|webp|jpe?g)$/i.test(value);
const nonEmpty = value => typeof value === 'string' && Boolean(value.trim());
const numberedPages = value => Array.isArray(value) && value.length > 0
  && value.every(number => Number.isSafeInteger(number) && number > 0)
  && new Set(value).size === value.length;

function validSourceReference(reference) {
  if (!reference || typeof reference !== 'object') return false;
  const { kind, chapterName, slideNumbers, filename, lineNumbers, screenshot } = reference;
  if (kind === 'chapter') return nonEmpty(chapterName) && (slideNumbers === undefined || numberedPages(slideNumbers));
  if (kind === 'code') return nonEmpty(filename) && (lineNumbers === undefined || numberedPages(lineNumbers));
  return kind === 'wireshark' && nonEmpty(screenshot);
}

export function validQuestion(question, subject, chapter) {
  return Boolean(question && key(question.id) && question.subjectId === subject.id && question.chapterId === chapter.id
    && chapter.categories.some(category => category.id === question.category)
    && difficulties.includes(question.difficulty) && bilingual(question.text) && bilingual(question.explanation)
    && Array.isArray(question.options) && question.options.length === (question.category === 'tf' ? 2 : 4)
    && question.options.every(option => key(option?.id) && bilingual(option.text))
    && new Set(question.options.map(option => option.id)).size === question.options.length
    && question.options.some(option => option.id === question.correctOptionId)
    && (question.code === undefined || typeof question.code === 'string')
    && (question.language === undefined || key(question.language))
    && (question.image === undefined || (asset(question.image) && bilingual(question.imageAlt)))
    && (question.sourceReferences === undefined || (Array.isArray(question.sourceReferences)
      && question.sourceReferences.every(validSourceReference)))
    && (question.demo === undefined || typeof question.demo === 'boolean'));
}

async function read(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Content unavailable');
  return response.json();
}

export async function loadBank(readData = path => read(new URL(`../data/${path}`, import.meta.url))) {
  const catalog = await readData('catalog.json');
  if (!Array.isArray(catalog.subjects)) throw new Error('Invalid catalog');
  const subjects = [];
  const questions = new Map();
  const subjectIds = new Set();
  let warnings = false;
  for (const subject of catalog.subjects) {
    if (!key(subject?.id) || subjectIds.has(subject.id) || !bilingual(subject.name) || !Array.isArray(subject.chapters)) {
      warnings = true;
      continue;
    }
    subjectIds.add(subject.id);
    const chapters = [];
    const chapterIds = new Set();
    for (const chapter of subject.chapters) {
      if (!key(chapter?.id) || chapterIds.has(chapter.id) || !bilingual(chapter.name)
        || !Array.isArray(chapter.categories) || !chapter.categories.length
        || !chapter.categories.every(category => key(category?.id) && bilingual(category.name)
          && (category.shortName === undefined || bilingual(category.shortName)))
        || new Set(chapter.categories.map(category => category.id)).size !== chapter.categories.length) {
        warnings = true;
        continue;
      }
      chapterIds.add(chapter.id);
      try {
        const rows = await readData(`${subject.id}/${chapter.id}.json`);
        if (!Array.isArray(rows)) throw new Error('Invalid chapter');
        let available = false;
        for (const question of rows) {
          if (!validQuestion(question, subject, chapter) || questions.has(question.id)) {
            warnings = true;
            continue;
          }
          questions.set(question.id, question);
          available = true;
        }
        if (available) chapters.push(chapter);
        else warnings = true;
      } catch {
        warnings = true;
      }
    }
    if (chapters.length) subjects.push({ ...subject, chapters });
  }
  return { subjects, questions, warnings };
}
