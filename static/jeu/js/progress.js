// Avancement : chapitres, records du monde, succès, quêtes. Une seule fonction pure : advance().
import { barWeight } from './economy.js';
import { chapterFor, recordsFor, recordTitle, recordBeat, CHAPTERS } from './story.js';
import { newlyUnlocked } from './achievements.js';
import { completeQuests, ensureQuests } from './quests.js';
import { LAST_STAGE } from './config.js';
import { recordSample } from './rates.js';

const range = (from, to) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i + 1);

// Renvoie { state, events }. Les valeurs ne reculent jamais (chapitre, records).
export function advance(state, rng = Math.random) {
  const events = [];
  let s = state;
  const stage = Math.max(s.stage, chapterFor(s.totalKg));
  const records = stage >= LAST_STAGE ? Math.max(s.records, recordsFor(s.totalKg)) : s.records;
  range(s.stage, stage).forEach((i) => events.push({ type: 'chapter', index: i, chapter: CHAPTERS[i] }));
  range(s.records, records).forEach((n) => events.push({ type: 'record', n, title: recordTitle(n), text: recordBeat(n) }));
  if (stage !== s.stage || records !== s.records) s = Object.freeze({ ...s, stage, records });

  const ids = newlyUnlocked(s, { bar: barWeight(s) });
  if (ids.length > 0) {
    const achievements = Object.freeze({ ...s.achievements, ...Object.fromEntries(ids.map((id) => [id, true])) });
    s = Object.freeze({ ...s, achievements });
    ids.forEach((id) => events.push({ type: 'achievement', id }));
  }
  s = recordSample(s);
  const quests = completeQuests(ensureQuests(s, rng), rng);
  s = quests.state;
  quests.done.forEach((d) => events.push({ type: 'quest', quest: d.quest, result: d.result }));
  return { state: s, events };
}
