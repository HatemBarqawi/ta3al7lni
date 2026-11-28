import { validSession } from './engine.mjs';

const key = 'ta3al7lni.v1';

export function practiceNotice(active, questions, incompleteBank) {
  if (!active || validSession(active, questions)) return null;
  if (active.mode === 'exam') return 'retiredExam';
  return incompleteBank ? 'partialSession' : 'expiredBank';
}

export function defaults() {
  return { language: 'en', theme: 'light', active: null, history: [], mistakes: [], best: {}, latest: null };
}

export function load(storage) {
  try {
    const data = JSON.parse(storage().getItem(key));
    if (!data || typeof data !== 'object') return { state: defaults(), failed: false };
    return {
      failed: false,
      state: {
        ...defaults(),
        language: data.language === 'ar' ? 'ar' : 'en',
        theme: data.theme === 'dark' ? 'dark' : 'light',
        active: data.active ?? null,
        history: Array.isArray(data.history) ? data.history.filter(item => Number.isFinite(item?.percent)) : [],
        mistakes: Array.isArray(data.mistakes) ? data.mistakes.filter(id => typeof id === 'string') : [],
        best: data.best && typeof data.best === 'object' && !Array.isArray(data.best) ? data.best : {},
        latest: data.latest ?? null
      }
    };
  } catch {
    return { state: defaults(), failed: true };
  }
}

export function save(storage, state) {
  try {
    storage().setItem(key, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
