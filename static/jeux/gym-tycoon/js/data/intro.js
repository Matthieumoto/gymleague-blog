// Textes de l'intro, à la seconde près. who : 'un' | 'autre' | 'toi' (une parole) ou null (un son, un lieu). Contrôlé par respect.test.mjs.
const line = (t, d, text, who = null) => Object.freeze({ t, d, text, who });
export const WHO = Object.freeze({ un: 'L’un', autre: 'L’autre', toi: 'Toi' });
export const LINES = Object.freeze([
  line(1.2, 3.6, 'Un soir d’octobre. Tu rentres chez toi.'),
  line(5.6, 2.2, '(Tes pas sur le trottoir.)'),
  line(17, 2.4, '(On siffle trois notes.)'),
  line(22, 2.6, '« Tu t’es trompé de trottoir. »', 'un'),
  line(25.2, 2.4, '« Je veux juste passer. »', 'toi'),
  line(28.4, 2.2, '« Eh ben, passe. »', 'un'),
  line(31.7, 2.4, '(On te pousse. Ton bonnet tombe.)'),
  line(35.6, 2.1, '(Une chaussure se pose dessus.)'),
  line(38, 1.9, '« Vas-y, prends-le. »', 'un'),
  line(40.2, 1.7, '« Laisse. Viens. »', 'autre'),
  line(42, 2.2, '(Le bonnet file sous une voiture.)'),
  line(45.4, 2.3, '« Mais cours pas, on rigole ! »', 'un'),
  line(48.6, 2, '(Tu pleures.)'),
  line(54, 2.3, '(Le bruit de la rue s’étouffe.)'),
  line(59.4, 2.5, '(Des pas, dehors. On siffle trois notes.)'),
  line(62.4, 2.8, '(Deux notes. Le sifflement s’arrête.)'),
  line(65.6, 1.9, '« Il est passé où ? »', 'un'),
  line(67.8, 1.7, '« Laisse. Viens. »', 'autre'),
  line(69.6, 1.7, '(Les pas s’éloignent.)'),
  line(75.6, 2.6, '(Plus rien.)'),
]);
export const GESTURES = Object.freeze({ bonnet: 'Ramasser ton bonnet', rideau: 'Baisser le rideau', yeux: 'Essuyer tes yeux' });
// Textes autour de l'intro et de la première nuit. {toi} : comme dans data/calls.js.
export const COPY = Object.freeze({
  warn: 'L’histoire commence par une bousculade et des mots blessants, dans la rue.', start: 'Commencer', skip: 'Passer l’intro', skipShort: 'Passer', paused: 'Clique pour reprendre', replay: 'Revoir l’intro',
  skipped: 'Un soir d’octobre, deux garçons t’ont barré le trottoir. Ton bonnet est resté sous une voiture. Tu t’es caché ici.',
  notYet: 'Pas tout de suite.', next: 'Le lendemain. Tu as dormi dans le bureau.', cap: 'Ramasser ton bonnet',
  keys: '(Dedans, des clés et un mot : « Ouvre ce soir si tu veux{toi}. Tu me diras combien il reste. Marc. »)',
  note: 'Le carnet : une page de plus.', later: 'Tu gardes la suite pour plus tard.',
});
