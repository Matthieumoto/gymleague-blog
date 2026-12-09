// Mise en forme des nombres (français) : pure, sans Intl pour rester déterministe.
// Échelle courte française : k, M, Md (milliard), Bn (billion), Bd (billiard), Tn (trillion), Td (trilliard), puis notation scientifique.
const SUFFIXES = ['', ' k', ' M', ' Md', ' Bn', ' Bd', ' Tn', ' Td'];
const SCIENTIFIC_FROM = 1e24;
const NBSP = ' ';

const safe = (value) => (Number.isFinite(value) && value > 0 ? value : 0);
const decimalComma = (text) => text.replace('.', ',');
const digitsFor = (scaled) => (scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2);

function scientific(n) {
  let exp = Math.floor(Math.log10(n));
  let mantissa = n / 10 ** exp;
  if (mantissa >= 10) { mantissa /= 10; exp += 1; } // erreurs d'arrondi du logarithme
  if (mantissa < 1) { mantissa *= 10; exp -= 1; }
  let text = mantissa.toFixed(2);
  if (Number(text) >= 10) { text = '1.00'; exp += 1; }
  return `${decimalComma(text)}e${exp}`;
}

export function formatKg(value) {
  const n = safe(value);
  if (n < 1000) return n < 100 && n % 1 !== 0 ? decimalComma(n.toFixed(1)) : String(Math.floor(n));
  if (n >= SCIENTIFIC_FROM) return scientific(n);
  let scaled = n;
  let i = 0;
  while (scaled >= 1000 && i < SUFFIXES.length - 1) { scaled /= 1000; i += 1; }
  let text = scaled.toFixed(digitsFor(scaled));
  if (Number(text) >= 1000) { // 999,996 k s'arrondirait en « 1000 k » : on passe à l'unité suivante
    if (i >= SUFFIXES.length - 1) return scientific(n);
    scaled = Number(text) / 1000;
    i += 1;
    text = scaled.toFixed(digitsFor(scaled));
  }
  return decimalComma(text) + SUFFIXES[i];
}

export function formatInt(value) {
  const n = safe(value);
  return n < 10000 ? String(Math.floor(n)) : formatKg(Math.floor(n));
}

// « 1 trophée », « 2 trophées » : en français, 0 et 1 restent au singulier.
export function formatTrophies(value) {
  const n = Math.floor(safe(value));
  return `${formatInt(n)} ${n >= 2 ? 'trophées' : 'trophée'}`;
}

export function formatRate(value) {
  const n = safe(value);
  return n < 10 && n % 1 !== 0 ? decimalComma(n.toFixed(1)) : formatKg(n);
}

// Valeur flottante « +1 234 » : groupes de milliers jusqu'à 99 999, abrégée au-delà.
export function formatFloat(value) {
  const n = Math.floor(safe(value));
  if (n >= 100000) return formatKg(n);
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

// Multiplicateur « ×1,5 » / « ×12 » / « ×3,4 k ».
export function formatMult(value) {
  const n = safe(value);
  if (n < 10) return `×${decimalComma(String(Number(n.toFixed(2))))}`;
  return `×${formatKg(n)}`;
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return m > 0 ? `${h} h ${m} min` : `${h} h`;
  if (m > 0) return `${m} min`;
  return `${s} s`;
}
