// Textes d'effet des améliorations (pur) : « avant → après », générés depuis les données de config.js.
import { UPGRADES, BAR_WEIGHT, GEAR_ORDER, MAX_BUILD_STAGE } from './config.js';
import { muscleStage } from './economy.js';
import { formatKg, formatMult } from './format.js';

const fr = (n) => String(Number(n.toFixed(1))).replace('.', ',');
const BY_ID = new Map(UPGRADES.map((u) => [u.id, u]));
const GEAR_LABELS = Object.freeze({ shoes: 'chaussures', chalk: 'magnésie', wraps: 'bandes de poignet', belt: 'ceinture', headband: 'bandeau' });

// `step` : nombre de niveaux du lot affiché (1 par défaut). Renvoie '' pour une amélioration inconnue.
export function effectText(id, level, maxed, step = 1) {
  const def = BY_ID.get(id);
  if (!def) return '';
  const next = level + step;
  const arrow = (a, b) => (maxed ? a : `${a} → ${b}`);
  switch (def.kind) {
    case 'bar': {
      const w = (l) => `${formatKg(BAR_WEIGHT + def.per * l)} kg`;
      return arrow(`Barre : ${w(level)}`, w(next));
    }
    case 'rps': {
      const r = (l) => `+${fr(def.per * l)} rep/s`;
      return arrow(r(level), r(next));
    }
    case 'rpsPct': {
      const p = (l) => `+${Math.round(def.per * l * 100)} % de reps auto`;
      return arrow(p(level), p(next));
    }
    case 'gainMult': {
      const m = (l) => `Gains ${formatMult(def.per ** l)}`;
      const gear = id === 'gear' ? ` · ${GEAR_LABELS[GEAR_ORDER[Math.min(GEAR_ORDER.length - 1, level)]]}` : '';
      return `${arrow(m(level), m(next))}${maxed || !gear ? '' : gear}`;
    }
    case 'gainPct': {
      const b = (l) => `+${Math.round(def.per * l * 100)} %`;
      return `${arrow(b(level), b(next))} · physique ${muscleStage(level) + 1}/${MAX_BUILD_STAGE + 1}`;
    }
    case 'offline': {
      const h = (l) => `+${fr(def.per * l / 3600)} h`;
      return arrow(`Plafond d'absence ${h(level)}`, h(next));
    }
    default:
      return '';
  }
}
