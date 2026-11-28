import { loadBank } from './bank.mjs';
import { breakdown, combinedScope, createSession, difficulties, pool, remaining, score, updateMistakes, validSession } from './engine.mjs';
import { translator } from './i18n.mjs';
import { defaults, load, save } from './storage.mjs';

const byId = id => document.getElementById(id);
const main = byId('main');
const dialog = byId('dialog');
const local = () => window.localStorage;
let { state, failed: storageFailed } = load(local);
let bank;
let screen = 'loading';
let notice;
let modal;
let setupStep = 1;
let config = { mode: 'practice', difficulty: 'mixed', count: 'all', minutes: '', categories: [] };

const escape = text => String(text).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[character]));
const t = (key, values) => escape(translator(state.language)(key, values));
const localized = value => escape(value[state.language]);
// Keep calls, assignments, paths and consecutive English terms in the same LTR run.
const englishRun = /([A-Za-z0-9_]+(?:[./:+-][A-Za-z0-9_]+)*(?:\([^()\p{Script=Arabic}]*\)|=(?:"[^"]*"|[A-Za-z0-9_.-]*))?(?: +[A-Za-z0-9_]+(?:[./:+-][A-Za-z0-9_]+)*(?:\([^()\p{Script=Arabic}]*\))?)*)/u;
const ltr = value => '<bdi dir="ltr">' + escape(value) + '</bdi>';
function text(value) {
  const content = value[state.language];
  if (state.language !== 'ar' || !/\p{Script=Arabic}/u.test(content)) return ltr(content);
  return '<bdi dir="rtl">' + content.split(englishRun)
    .map((part, index) => index % 2 ? ltr(part) : escape(part)).join('') + '</bdi>';
}
const checked = value => value ? ' checked' : '';
const disabled = value => value ? ' disabled' : '';
const button = (id, label, attributes = '') => '<button type="button" id="' + id + '" ' + attributes + '>' + t(label) + '</button>';
const formatTime = seconds => [Math.floor(seconds / 60), seconds % 60].map(value => String(value).padStart(2, '0')).join(':');
const stats = entries => '<dl class="stats">' + entries.map(([label, value]) => '<div><dt>' + t(label) + '</dt><dd>' + value + '</dd></div>').join('') + '</dl>';
const currentSubject = () => bank.subjects.find(subject => subject.id === config.subject);
const currentChapter = () => currentSubject().chapters.find(chapter => chapter.id === config.chapter);
const currentEntry = () => state.active.entries[state.active.index];
const categoryOf = question => bank.subjects.find(subject => subject.id === question.subjectId)
  .chapters.find(chapter => chapter.id === question.chapterId).categories.find(category => category.id === question.category);
const mistakes = () => {
  const checkedAnswers = state.active?.mode === 'practice' ? score(state.active, bank.questions).items : [];
  return updateMistakes(state.mistakes, checkedAnswers).filter(id => bank.questions.has(id));
};
const availableQuestions = () => pool([...bank.questions.values()], config);
const questionCount = available => [10, 20, 30].includes(Number(config.count)) && Number(config.count) <= available
  ? Number(config.count) : available;

function persist() {
  storageFailed = !save(local, state);
  byId('storage-warning').hidden = !storageFailed;
  byId('storage-warning').innerHTML = t('storage');
}

function setSubject(id) {
  config.subject = id;
  setChapter(currentSubject().chapters[0].id);
}

function setChapter(id) {
  config.chapter = id;
  config.categories = currentChapter()?.categories.map(category => category.id) ?? [];
  setupStep = 1;
}

function changeScreen(next) {
  screen = next;
  render();
  (byId('screen-title') ?? main).focus();
}

function render() {
  document.documentElement.lang = state.language === 'ar' ? 'ar-JO' : 'en';
  document.documentElement.dir = state.language === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.dataset.theme = state.theme;
  byId('language').textContent = state.language === 'en' ? 'عربي' : 'English';
  byId('language').lang = state.language === 'en' ? 'ar-JO' : 'en';
  const themeLabel = translator(state.language)(state.theme === 'dark' ? 'light' : 'dark');
  byId('theme').setAttribute('aria-label', themeLabel);
  byId('theme').title = themeLabel;
  byId('theme').innerHTML = state.theme === 'dark'
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 14.2A9 9 0 0 1 9.8 3.2a9 9 0 1 0 11 11Z"/></svg>';
  byId('home').setAttribute('aria-label', translator(state.language)('home') + ' · ' + (state.language === 'ar' ? 'تعال حلني' : 'ta3al7lni.'));
  byId('skip').innerHTML = t('skip');
  byId('footer').innerHTML = t('footer');
  byId('storage-warning').hidden = !storageFailed;
  byId('storage-warning').innerHTML = t('storage');
  const focused = main.contains(document.activeElement) ? document.activeElement.id : null;
  const openReviews = [...main.querySelectorAll('details[open]')].map(detail => detail.id);
  main.setAttribute('aria-busy', String(screen === 'loading'));
  const view = { home, quiz, results, reviewMistakes }[screen];
  main.innerHTML = view ? view() : '<section class="card"><h1 id="screen-title" tabindex="-1">' + t(screen === 'loading' ? 'loading' : 'loadError') + '</h1></section>';
  for (const id of openReviews) if (byId(id)) byId(id).open = true;
  for (const image of main.querySelectorAll('img')) {
    const onError = () => {
      image.hidden = true;
      image.alt = '';
      image.parentElement.insertAdjacentHTML('afterbegin', '<span>' + t('imageError') + '</span> ');
    };
    if (image.complete && !image.naturalWidth) onError();
    else image.addEventListener('error', onError, { once: true });
  }
  if (focused && byId(focused)) byId(focused).focus({ preventScroll: true });
  refreshTimer();
}

function options(entries, selected) {
  return entries.map(([id, label]) => '<option value="' + id + '"' + (id === selected ? ' selected' : '') + '>' + label + '</option>').join('');
}

function setup(chapter) {
  const available = availableQuestions().length;
  const stages = ['categories', 'mode', 'count'];
  const categories = chapter.categories;
  const preset = config.categories.length === categories.length ? 'all'
    : config.categories.length === 1 ? 'one-' + config.categories[0] : 'custom';
  const radio = (name, id, label, selected) => '<label class="choice tile"><input type="radio" name="' + name
    + '" id="' + name + '-' + id + '" value="' + id + '"' + checked(id === selected) + '>' + label + '</label>';
  const counts = [10, 20, 30].filter(count => count <= available).map(count => [String(count), count]);
  const countChoice = counts.some(([id]) => id === config.count) ? config.count : 'all';
  if (available) counts.push(['all', t('all', { count: available })]);
  const fields = [
    categories.map(category => radio('preset', 'one-' + category.id, text(category.shortName ?? category.name), preset)).join('')
      + radio('preset', 'all', t('allCategories'), preset)
      + (preset === 'custom' ? '<span class="small">' + t('customSelected') + '</span>' : ''),
    ['practice', 'exam'].map(mode => radio('mode', mode, t(mode), config.mode)).join(''),
    counts.map(([id, label]) => radio('count', id, label, countChoice)).join('')
  ];
  return '<section class="card"><h2>' + t('setup') + '</h2><form id="setup-form" novalidate>'
    + '<ol class="steps" aria-label="' + t('setupProgress') + '">' + stages.map((key, i) =>
      '<li' + (i + 1 === setupStep ? ' aria-current="step"' : '') + '><span aria-hidden="true">' + (i + 1) + '</span>' + t(key) + '</li>').join('') + '</ol>'
    + '<fieldset class="wizard-step"><legend id="step-title" tabindex="-1">' + t(['chooseCategory', 'chooseMode', 'chooseCount'][setupStep - 1]) + '</legend>'
    + '<div class="wizard-options">' + fields[setupStep - 1] + '</div></fieldset>'
    + '<details id="advanced"><summary id="advanced-label">' + t('advanced') + '</summary><div class="stack advanced-fields">'
    + '<label class="field">' + t('difficulty') + '<select id="difficulty">' + options(['mixed', ...difficulties].map(id => [id, t(id)]), config.difficulty) + '</select></label>'
    + '<fieldset><legend>' + t('customCategories') + '</legend><div class="row">'
    + categories.map(category => '<label class="choice"><input type="checkbox" id="category-' + category.id + '" data-category="' + category.id + '"'
      + checked(config.categories.includes(category.id)) + '>' + text(category.shortName ?? category.name) + '</label>').join('') + '</div></fieldset>'
    + (config.mode === 'exam' ? '<label class="field">' + t('timer') + '<input id="minutes" type="number" min="1" max="240" step="1" value="'
      + escape(config.minutes) + '"></label><p class="small">' + t('timerAway') + '</p>' : '')
    + '</div></details><p class="small availability" role="status">' + (available ? t('available', { count: available }) : t('empty')) + '</p>'
    + '<div class="actions">' + (setupStep > 1 ? button('setup-back', 'back') : '')
    + '<button class="primary" id="setup-forward" type="submit"' + disabled(!available) + '>'
    + t(setupStep === 3 ? 'start' : 'continueSetup') + '</button></div></form></section>';
}

function home() {
  const subject = currentSubject();
  const chapterOptions = subject.chapters.map(item => [item.id, localized(item.name)]);
  if (subject.chapters.length > 1) chapterOptions.push([combinedScope, t('combinedExam')]);
  const best = state.history.reduce((highest, item) => Math.max(highest, item.percent), -1);
  const showDemo = [...bank.questions.values()].some(question => question.demo);
  return '<section class="hero"><div>' + (showDemo ? '<span class="badge">' + t('demo') + '</span>' : '')
    + '<h1 id="screen-title" tabindex="-1">' + t('welcome') + '</h1><p>' + t('intro') + '</p></div><div class="hero-art" aria-hidden="true"><span>?</span></div></section>'
    + (bank.warnings ? '<p role="status">' + t('partial') + '</p>' : '')
    + (notice === 'expiredBank' ? '<p role="status">' + t(notice) + '</p>' : '')
    + '<div class="layout"><div class="stack"><section class="card course"><div><h2>' + t('subject') + '</h2><div class="row">'
    + bank.subjects.map(item => '<button type="button" id="subject-' + item.id + '" data-subject="' + item.id
      + '" aria-pressed="' + (item.id === subject.id) + '" class="' + (item.id === subject.id ? 'primary' : '') + '"><bdi lang="en" dir="ltr">' + escape(item.name.en) + '</bdi></button>').join('')
    + '</div></div><label class="field">' + t('chapter') + '<select id="chapter">' + options(chapterOptions, config.chapter) + '</select></label>'
    + '</section>' + (config.chapter === combinedScope
      ? '<section class="card"><h2>' + t('combinedExam') + '</h2><p class="small">' + t('available', { count: availableQuestions().length }) + '</p>'
        + button('start-combined', 'start', 'class="primary"') + '</section>'
      : setup(currentChapter())) + '</div>'
    + '<aside class="stack">' + (state.active ? '<section class="card"><h2>' + t('saved') + '</h2>'
      + (state.active.deadline === null ? '' : '<p class="small">' + t('timerAway') + '</p>')
      + button('resume', 'resume', 'class="primary"') + '</section>' : '')
    + '<section class="card"><h2>' + t('progress') + '</h2>' + stats([['history', state.history.length], ['best', best < 0 ? '—' : '<bdi dir="ltr">' + best + '%</bdi>'], ['mistakes', mistakes().length]])
    + '<p class="small">' + t('local') + '</p><div class="actions">' + button('mistakes', 'reviewMistakes') + button('reset', 'reset') + '</div></section></aside></div>';
}

function highlight(code) {
  const tokens = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[^\n]*|\b(?:import|from|with|as|if|not|while|break|return|def|print|len|True|False|None)\b)/g;
  return code.split(tokens).map((part, index) => index % 2
    ? '<span class="' + (/^["']/.test(part) ? 'string' : 'token') + '">' + escape(part) + '</span>'
    : escape(part)).join('');
}

function resources(question, id) {
  return (question.code ? '<pre tabindex="0" dir="ltr"><code>' + (question.language === 'python' ? highlight(question.code) : escape(question.code)) + '</code></pre>' : '')
    + (question.image ? '<button type="button" class="capture" id="image-' + id + '" data-image="' + question.id + '">'
      + '<img src="./' + escape(question.image) + '" alt="' + localized(question.imageAlt) + '"><span>'
      + (question.demo ? t('capture') + ' · ' : '') + t('enlarge') + '</span></button>' : '');
}

function quiz() {
  const active = state.active;
  const entry = currentEntry();
  const question = bank.questions.get(entry.id);
  const practice = active.mode === 'practice';
  const total = active.entries.length;
  const index = active.index + 1;
  const answered = active.entries.filter(item => item.selected !== null).length;
  const correct = entry.selected === question.correctOptionId;
  const navigator = practice ? '' : '<p class="small">' + t('answered') + ' ' + answered + ' · ' + t('unanswered') + ' ' + (total - answered) + '</p>'
    + '<nav class="navigator" aria-label="' + t('question', { index, total }) + '">'
    + active.entries.map((item, i) => '<button type="button" id="nav-' + i + '" data-index="' + i + '" data-answered="' + Boolean(item.selected)
      + '" aria-current="' + (i === active.index) + '" aria-label="' + (i + 1) + ' · ' + t(item.selected ? 'answered' : 'unanswered')
      + (item.flagged ? ' · ' + t('flagged') : '') + '">' + (i + 1) + (item.flagged ? ' ⚑' : '') + '</button>').join('') + '</nav>';
  return '<section class="card quiz"><div class="row spread"><span class="small">' + t(active.mode) + ' · ' + t('question', { index, total }) + '</span>'
    + '<div class="row">' + (active.deadline === null ? '' : '<span id="timer" role="timer" aria-label="' + t('timerLabel') + '" dir="ltr"></span>')
    + button('exit-quiz', 'exitQuiz') + '</div></div>'
    + '<progress value="' + (practice ? active.entries.filter(item => item.checked).length : answered) + '" max="' + total + '" aria-label="' + t('progress') + '"></progress>'
    + navigator + '<div class="row">' + (question.demo ? '<span class="badge">' + t('demo') + '</span>' : '') + '<span class="small">'
    + text(categoryOf(question).name) + ' · ' + t(question.difficulty) + '</span></div>'
    + '<h1 id="screen-title" tabindex="-1">' + text(question.text) + '</h1>' + resources(question, 'quiz')
    + '<fieldset class="answers"><legend>' + t('answers') + '</legend>'
    + entry.order.map(id => '<label class="choice"><input type="radio" id="answer-' + id + '" name="answer" value="' + id + '"'
      + checked(entry.selected === id) + disabled(practice && entry.checked) + '>' + text(question.options.find(option => option.id === id).text) + '</label>').join('')
    + '</fieldset>' + (practice && entry.checked ? '<div tabindex="-1" id="feedback" role="status"><h2 class="' + (correct ? 'good' : 'bad') + '">'
      + t(correct ? 'correctFeedback' : 'incorrectFeedback') + '</h2>' + answerLine('rightAnswer', question, question.correctOptionId)
      + explanation(question) + '</div>' : '')
    + '<div class="actions">' + (practice ? entry.checked ? button('next', index === total ? 'finish' : 'next', 'class="primary"')
      : button('check', 'check', 'class="primary"' + disabled(entry.selected === null))
      : button('previous', 'previous', disabled(index === 1)) + button('next', 'next', disabled(index === total))
      + '<button type="button" id="flag" aria-pressed="' + entry.flagged + '">' + t(entry.flagged ? 'unflag' : 'flag') + '</button>'
      + button('submit', 'submit', 'class="primary"')) + '</div></section>';
}

function answerLine(label, question, id) {
  const option = question.options.find(item => item.id === id);
  return '<p><strong>' + t(label) + '</strong> · ' + (option ? text(option.text) : t('unanswered')) + '</p>';
}

function explanation(question) {
  const paragraph = '<p>' + text(question.explanation) + '</p>';
  if (!question.sourceReferences?.length) return paragraph;

  const references = question.sourceReferences.map(reference => {
    const name = reference.chapterName ?? reference.filename ?? reference.screenshot;
    const numbers = reference.slideNumbers ?? reference.lineNumbers;
    const kind = reference.kind === 'chapter' ? 'sourceSlides' : 'sourceLines';
    return '<li>' + ltr(name) + (numbers ? ' · ' + t(kind) + ' ' + ltr(numbers.join(', ')) : '') + '</li>';
  });
  return paragraph + '<div class="sources small"><strong>' + t('sources')
    + '</strong><ul>' + references.join('') + '</ul></div>';
}

function answersReview(items) {
  return items.map((item, i) => {
    const question = bank.questions.get(item.id);
    return '<details class="review" id="review-' + i + '"><summary>' + (i + 1) + '. ' + text(question.text)
      + (item.outcome ? ' · ' + t(item.outcome) : '') + '</summary>' + (question.demo ? '<span class="badge">' + t('demo') + '</span>' : '')
      + resources(question, 'review-' + i) + (item.outcome ? answerLine('yourAnswer', question, item.selected) : '')
      + answerLine('rightAnswer', question, question.correctOptionId) + explanation(question) + '</details>';
  }).join('');
}

function results() {
  const result = state.latest;
  const category = new Map();
  for (const item of result.items) {
    const question = bank.questions.get(item.id);
    const key = [question.subjectId, question.chapterId, question.category].join('/');
    const group = category.get(key) ?? { label: text(categoryOf(question).name), total: 0, correct: 0 };
    group.total++;
    group.correct += Number(item.outcome === 'correct');
    category.set(key, group);
  }
  const difficulty = [...breakdown(result, bank.questions, 'difficulty')].map(([key, counts]) => ({ label: t(key), ...counts }));
  const list = groups => '<ul>' + [...groups].map(group => '<li>' + group.label + ' · <bdi dir="ltr">' + group.correct + ' / ' + group.total + '</bdi></li>').join('') + '</ul>';
  const feedback = result.percent === 100 ? 'perfect' : result.percent >= 80 ? 'strong' : result.percent >= 50 ? 'fair' : 'keepGoing';
  return '<section class="card quiz"><h1 id="screen-title" tabindex="-1">' + t('results') + '</h1>'
    + (notice === 'timeUp' ? '<p role="status">' + t(notice) + '</p>' : '')
    + '<h2 class="accent"><bdi dir="ltr">' + result.correct + ' / ' + result.items.length + ' · ' + result.percent + '%</bdi></h2><p>' + t(feedback) + '</p>'
    + stats([['correct', result.correct], ['incorrect', result.incorrect], ['unanswered', result.unanswered], ['time', '<bdi dir="ltr">' + formatTime(result.seconds) + '</bdi>']])
    + '<div class="fields"><div><h2>' + t('byCategory') + '</h2>' + list(category.values()) + '</div><div><h2>' + t('byDifficulty') + '</h2>' + list(difficulty) + '</div></div>'
    + '<div class="actions">' + (result.incorrect ? button('retry', 'retry', 'class="primary"') : '') + button('another', 'another') + '</div>'
    + '<h2>' + t('review') + '</h2>' + answersReview(result.items) + '</section>';
}

function reviewMistakes() {
  const ids = mistakes();
  return '<section class="card quiz"><h1 id="screen-title" tabindex="-1">' + t('mistakesTitle') + '</h1>'
    + (ids.length ? button('retry-all', 'retryAll', 'class="primary"') + answersReview(ids.map(id => ({ id }))) : '<p>' + t('noMistakes') + '</p>')
    + button('another', 'home') + '</section>';
}

function showModal({ image, key, values, actions = {}, description = [] }) {
  modal = actions;
  dialog.classList.toggle('image-dialog', Boolean(image));
  if (description.length) dialog.setAttribute('aria-describedby', 'dialog-description');
  else dialog.removeAttribute('aria-describedby');
  dialog.innerHTML = image
    ? '<h2 id="dialog-title">' + t('enlarge') + '</h2><div class="image-scroll" tabindex="0"><img src="./' + escape(image.image)
      + '" alt="' + localized(image.imageAlt) + '"></div>' + button('dismiss', 'close')
    : '<h2 id="dialog-title">' + t(key, values) + '</h2>'
      + (description.length ? '<div id="dialog-description">' + description.map(item => '<p>' + t(item) + '</p>').join('') + '</div>' : '')
      + '<div class="actions">' + Object.entries(modal).map(([id, action]) => button(id, action.label, action.attributes)).join('') + '</div>';
  dialog.showModal();
  byId('dismiss').focus();
}

function confirmAction(key, run, values) {
  showModal({ key, values, actions: {
    dismiss: { label: 'cancel' },
    confirm: { label: 'confirm', attributes: 'class="primary"', run }
  } });
}

function exitQuiz() {
  if (expireIfDue()) return;
  showModal({
    key: 'exitPrompt',
    description: state.active.deadline === null ? ['exitDescription'] : ['exitDescription', 'timerAway'],
    actions: {
      'save-exit': { label: 'saveExit', attributes: 'class="primary"', run: () => {
        if (expireIfDue()) return;
        persist();
        goHome();
      } },
      dismiss: { label: 'continueQuiz' },
      'discard-exit': { label: 'discardExit', attributes: 'class="danger"', run: () => {
        if (expireIfDue()) return;
        state.active = null;
        persist();
        goHome();
      } }
    }
  });
}

function start(questions, mode, count, minutes) {
  const run = () => {
    state.active = createSession(questions, mode, count, minutes);
    setupStep = 1;
    notice = null;
    persist();
    changeScreen('quiz');
  };
  if (state.active) confirmAction('replace', run);
  else run();
}

function finish(expired = false) {
  if (!state.active) return;
  if (dialog.open) dialog.close();
  const result = score(state.active, bank.questions);
  state.mistakes = updateMistakes(state.mistakes, result.items);
  state.history.push(result);
  state.best[result.mode] = Math.max(state.best[result.mode] ?? 0, result.percent);
  state.latest = result;
  state.active = null;
  notice = expired ? 'timeUp' : null;
  persist();
  changeScreen('results');
}

function refreshTimer() {
  const timer = byId('timer');
  if (!timer || !state.active) return;
  const seconds = remaining(state.active);
  const value = formatTime(seconds);
  if (timer.textContent !== value) timer.textContent = value;
}

function expireIfDue() {
  if (state.active && remaining(state.active) === 0) {
    finish(true);
    return true;
  }
  return false;
}

function moveTo(index) {
  state.active.index = index;
  persist();
  changeScreen('quiz');
}

function goHome() {
  notice = null;
  if (bank?.subjects.length) changeScreen('home');
}

byId('home').onclick = () => screen === 'quiz' ? exitQuiz() : goHome();
byId('language').onclick = () => {
  state.language = state.language === 'en' ? 'ar' : 'en';
  persist();
  render();
};
byId('theme').onclick = () => {
  state.theme = state.theme === 'light' ? 'dark' : 'light';
  persist();
  render();
};

function changeStep(step) {
  setupStep = step;
  render();
  byId('step-title').focus();
}

main.addEventListener('submit', event => {
  if (event.target.id !== 'setup-form') return;
  event.preventDefault();
  const questions = availableQuestions();
  if (!questions.length) return;
  if (setupStep < 3) {
    changeStep(setupStep + 1);
    return;
  }
  const timer = byId('minutes');
  if (timer && !timer.validity.valid) {
    byId('advanced').open = true;
    timer.reportValidity();
    return;
  }
  start(questions, config.mode, questionCount(questions.length), Number(config.minutes));
});

main.addEventListener('input', event => {
  if (event.target.id === 'minutes') config.minutes = event.target.value;
});

main.addEventListener('change', event => {
  const { target } = event;
  if (screen === 'quiz') {
    if (expireIfDue() || target.name !== 'answer') return;
    currentEntry().selected = target.value;
    persist();
    render();
    return;
  }
  if (screen !== 'home') return;
  if (target.id === 'chapter') setChapter(target.value);
  if (target.id === 'difficulty') config.difficulty = target.value;
  if (['mode', 'count'].includes(target.name)) config[target.name] = target.value;
  if (target.name === 'preset') config.categories = target.value === 'all'
    ? currentChapter().categories.map(item => item.id) : [target.value.slice(4)];
  if (target.dataset.category) config.categories = [...main.querySelectorAll('[data-category]:checked')].map(input => input.dataset.category);
  if (target.id !== 'minutes') render();
});

main.addEventListener('click', event => {
  const target = event.target.closest('button');
  if (!target || (screen === 'quiz' && expireIfDue())) return;
  if (screen === 'home' && target.id === 'start-combined' && config.chapter === combinedScope) {
    const questions = availableQuestions();
    start(questions, 'exam', questions.length, 0);
    return;
  }
  if (target.dataset.image) {
    showModal({ image: bank.questions.get(target.dataset.image) });
    return;
  }
  if (target.dataset.subject) {
    if (target.dataset.subject !== config.subject) {
      setSubject(target.dataset.subject);
      render();
    }
    return;
  }
  if (target.dataset.index !== undefined) {
    moveTo(Number(target.dataset.index));
    return;
  }
  const actions = {
    'setup-back': () => changeStep(setupStep - 1),
    'exit-quiz': exitQuiz,
    resume: () => { if (!expireIfDue()) changeScreen('quiz'); },
    mistakes: () => changeScreen('reviewMistakes'),
    reset: () => confirmAction('resetPrompt', () => {
      state = { ...defaults(), language: state.language, theme: state.theme };
      persist();
      changeScreen('home');
    }),
    check: () => {
      const entry = currentEntry();
      entry.checked = true;
      persist();
      render();
      byId('feedback').focus();
    },
    next: () => {
      if (state.active.index + 1 === state.active.entries.length) finish();
      else moveTo(state.active.index + 1);
    },
    previous: () => moveTo(state.active.index - 1),
    flag: () => {
      currentEntry().flagged = !currentEntry().flagged;
      persist();
      render();
    },
    submit: () => {
      const count = state.active.entries.filter(entry => entry.selected === null).length;
      if (count) confirmAction('submitPrompt', () => { if (!expireIfDue()) finish(); }, { count });
      else finish();
    },
    another: goHome,
    retry: () => retry(state.latest.items.filter(item => item.outcome === 'incorrect').map(item => item.id)),
    'retry-all': () => retry(mistakes())
  };
  actions[target.id]?.();
});

function retry(ids) {
  start(ids.map(id => bank.questions.get(id)), 'practice', ids.length, 0);
}

dialog.addEventListener('click', event => {
  const id = event.target.closest('button')?.id;
  if (id !== 'dismiss' && !Object.hasOwn(modal, id)) return;
  const run = modal[id]?.run;
  dialog.close();
  run?.();
});

const tick = () => { if (!expireIfDue()) refreshTimer(); };

render();
try {
  bank = await loadBank();
  if (!bank.subjects.length) throw new Error('No available questions');
  setSubject(bank.subjects[0].id);
  if (state.active && !validSession(state.active, bank.questions)) {
    state.active = null;
    notice = 'expiredBank';
    persist();
  }
  if (!expireIfDue()) {
    screen = 'home';
    render();
  }
  setInterval(tick, 250);
  document.addEventListener('visibilitychange', tick);
} catch {
  screen = 'error';
  render();
}
