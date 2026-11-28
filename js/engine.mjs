export const difficulties = ['easy', 'medium', 'hard'];
export const combinedScope = '*';

export function shuffle(items, random = Math.random) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

export function pool(questions, config) {
  return questions.filter(question => question.subjectId === config.subject
    && (config.chapter === combinedScope || (question.chapterId === config.chapter
      && config.categories.includes(question.category)
      && (config.difficulty === 'mixed' || question.difficulty === config.difficulty))));
}

export function createSession(questions, mode, count, minutes, now = Date.now(), random = Math.random) {
  return {
    mode, started: now, deadline: mode === 'exam' && minutes > 0 ? now + minutes * 60000 : null,
    index: 0, entries: shuffle(questions, random).slice(0, count).map(question => ({
      id: question.id, order: shuffle(question.options.map(option => option.id), random),
      selected: null, checked: false, flagged: false
    }))
  };
}

export function remaining(session, now = Date.now()) {
  return session.deadline === null ? null : Math.max(0, Math.ceil((session.deadline - now) / 1000));
}

export function score(session, bank, now = Date.now()) {
  const items = session.entries.map(entry => {
    const selected = session.mode === 'practice' && !entry.checked ? null : entry.selected;
    const outcome = selected === null ? 'unanswered' : selected === bank.get(entry.id).correctOptionId ? 'correct' : 'incorrect';
    return { id: entry.id, selected, outcome };
  });
  const counts = { correct: 0, incorrect: 0, unanswered: 0 };
  for (const item of items) counts[item.outcome]++;
  const ended = session.deadline === null ? now : Math.min(now, session.deadline);
  return {
    mode: session.mode, ended, items, ...counts,
    percent: items.length ? Math.round(counts.correct / items.length * 100) : 0,
    seconds: Math.max(0, Math.floor((ended - session.started) / 1000))
  };
}

export function updateMistakes(ids, items) {
  const mistakes = new Set(ids);
  for (const item of items) {
    if (item.outcome === 'incorrect') mistakes.add(item.id);
    if (item.outcome === 'correct') mistakes.delete(item.id);
  }
  return [...mistakes];
}

export function breakdown(result, bank, field) {
  const groups = new Map();
  for (const item of result.items) {
    const key = bank.get(item.id)[field];
    const group = groups.get(key) ?? { total: 0, correct: 0 };
    group.total++;
    if (item.outcome === 'correct') group.correct++;
    groups.set(key, group);
  }
  return groups;
}

export function validSession(session, bank) {
  return Boolean(session && ['practice', 'exam'].includes(session.mode)
    && Number.isFinite(session.started) && (session.deadline === null || Number.isFinite(session.deadline))
    && Array.isArray(session.entries) && session.entries.length
    && Number.isInteger(session.index) && session.index >= 0 && session.index < session.entries.length
    && session.entries.every(entry => {
      const question = bank.get(entry?.id);
      if (!question || !Array.isArray(entry.order)) return false;
      const ids = question.options.map(option => option.id);
      return entry.order.length === ids.length && new Set(entry.order).size === ids.length
        && entry.order.every(id => ids.includes(id))
        && (entry.selected === null || ids.includes(entry.selected))
        && typeof entry.checked === 'boolean' && typeof entry.flagged === 'boolean';
    }));
}
