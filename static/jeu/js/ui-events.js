// Traduit les événements de jeu (chapitre, record, rival, succès, quête) en bannières, sons et effets de scène.
import { achievementById } from './achievements.js';
import { questText } from './quests.js';
import { rewardLabel } from './rewards.js';

const STORY_TOAST_MS = 9000;

export function createEventRouter({ banners, scene, synth }) {
  return function route(events) {
    const rivals = events.filter((e) => e.type === 'rival');
    const records = events.filter((e) => e.type === 'record');
    events.forEach((e) => {
      if (e.type === 'chapter') {
        scene.celebrate?.('chapter');
        synth.play('whoosh');
        banners.banner(`Chapitre ${e.index + 1}`, { sub: e.chapter.name, kind: 'chapter' });
        banners.toast(e.chapter.text, { big: true, ms: STORY_TOAST_MS });
      } else if (e.type === 'achievement') {
        const a = achievementById(e.id);
        if (a) { banners.shine(`Succès : ${a.name}`, `${a.description} · +${a.bonus} % de gains`); synth.play('sparkle'); }
      } else if (e.type === 'quest') {
        banners.toast(`Quête terminée : ${questText(e.quest)} (${rewardLabel(e.quest.reward)})`);
        synth.play('coin');
      }
    });
    // Plusieurs rivaux ou records d'un coup : une seule bannière, la plus récente.
    const rival = rivals.at(-1);
    if (rival) {
      banners.banner(`TU AS DÉPASSÉ ${rival.rival.name.toUpperCase()} !`, { sub: rivals.length > 1 ? `et ${rivals.length - 1} autre${rivals.length > 2 ? 's' : ''} rival(aux) PNJ` : 'Rival (PNJ)', kind: 'rival' });
      synth.play('coin');
    }
    const record = records.at(-1);
    if (record) {
      scene.celebrate?.('chapter');
      synth.play('arpeggio');
      banners.banner(record.title, { sub: record.text, kind: 'gold' });
    }
  };
}
