// Encre commune des écrans de la salle : couleurs, texte, montants.
const FONT = '-apple-system, "Helvetica Neue", Arial, sans-serif';
export const INK = Object.freeze({ back: '#0b0d10', soft: '#8d939b', text: '#f4f5f6', accent: '#ff7a2b', good: '#3ddc84', line: '#262a30' });
export const fontOf = (weight, size) => `${weight} ${size}px ${FONT}`;
export const euros = (cents) => `${(cents / 100).toFixed(2).replace('.', ',')} €`;
export const text = (g, value, x, y, size, color = INK.text, weight = 600, align = 'left') => { g.font = fontOf(weight, size); g.fillStyle = color; g.textAlign = align; g.fillText(value, x, y); };
