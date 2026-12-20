// Écrans d'entrée du jeu : connexion, reprise, import, comparaison, conflit, session expirée, panne.
// Tout est construit avec h() (jamais de innerHTML sur du texte variable) et reste utilisable au clavier.
import { h } from './dom.js';
import { formatKg, formatInt } from './format.js';
import { loginUrl, registerUrl } from './account-api.js';
import { clockLabel } from './boot-flow.js';

const dateLabel = (ms, tz) => {
  if (!ms) return 'date inconnue';
  const d = new Date(ms);
  const day = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', ...(tz ? { timeZone: tz } : {}) }).format(d);
  return `${day} à ${clockLabel(ms, tz)}`;
};

export function createGate(doc) {
  const root = doc.getElementById('gate');
  let resolve = null;

  function show(title, ...body) {
    doc.querySelectorAll?.('dialog[open]').forEach((d) => d.close()); // une fenêtre modale resterait au-dessus de l'écran d'entrée
    root.replaceChildren(h('div', { class: 'gate-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'gate-title' }, h('h2', { id: 'gate-title' }, title), ...body));
    root.hidden = false;
    doc.body.classList.add('is-gated');
    root.querySelector('button, a')?.focus();
  }
  const hide = () => { root.hidden = true; root.replaceChildren(); doc.body.classList.remove('is-gated'); };
  const choose = (title, ...body) => new Promise((res) => { resolve = res; show(title, ...body); });
  const done = (value) => { const r = resolve; resolve = null; hide(); r?.(value); };
  const btn = (label, value, cls = 'btn-solid') => h('button', { type: 'button', class: cls, onclick: () => done(value) }, label);

  const fiche = (title, f, tz) => h('div', { class: 'gate-fiche' },
    h('h3', {}, title),
    h('dl', {},
      h('dt', {}, 'Dernière activité'), h('dd', {}, dateLabel(f.savedAt, tz)),
      h('dt', {}, 'Rang'), h('dd', {}, f.rank),
      h('dt', {}, 'Kilos à vie'), h('dd', { class: 'num' }, `${formatKg(f.totalKg)} kg`),
      h('dt', {}, 'Trophées'), h('dd', { class: 'num' }, formatInt(f.trophies)),
      h('dt', {}, 'Rebirths'), h('dd', { class: 'num' }, formatInt(f.rebirths))));

  return {
    hide,
    loading: (text = 'Connexion à ton compte…') => show('Bench Clicker', h('p', { role: 'status' }, text)),
    login: () => show('Connecte-toi pour jouer',
      h('p', {}, 'Ta partie est enregistrée sur ton compte Gym League : tu la retrouves sur n’importe quel ordinateur. Une seule connexion sert pour les deux jeux et l’espace membre.'),
      h('div', { class: 'gate-actions' },
        h('a', { class: 'btn-solid', href: loginUrl('bench') }, 'Se connecter'),
        h('a', { class: 'btn-quiet', href: registerUrl('bench') }, 'Créer un compte')),
      h('p', { class: 'muted' }, 'Tu avais déjà une partie dans ce navigateur ? Elle n’est pas touchée : après connexion, on te proposera de l’importer.')),
    retry: (reason) => choose('Impossible de joindre ton compte',
      h('p', {}, reason === 'session' ? 'Le serveur ne répond pas pour l’instant.' : 'Ta partie n’a pas pu être lue. Elle n’est pas perdue, et aucune partie vide n’a été créée.'),
      h('div', { class: 'gate-actions' }, btn('Réessayer', 'retry'))),
    newGame: () => choose('Commencer une partie',
      h('p', {}, 'Commence avec une barre de 20 kg. Fais évoluer ton athlète du garage aux records du monde. Ta partie sera enregistrée sur ton compte.'),
      h('div', { class: 'gate-actions' }, btn('Commencer', 'new'))),
    importChoice: (local, tz) => choose('Une partie existe sur cet appareil',
      h('p', {}, 'Ton compte n’a encore aucune partie de Bench Clicker. Veux-tu y importer celle de ce navigateur ? Rien n’est importé sans ton accord, et la copie locale reste intacte.'),
      local.recovery ? h('p', { class: 'gate-warn' }, 'La sauvegarde la plus récente de ce navigateur est illisible ; on te propose la précédente (version 1).') : null,
      fiche('Partie de cet appareil', local.fiche, tz),
      h('div', { class: 'gate-actions' }, btn('Importer ma partie de cet appareil', 'import'), btn('Démarrer une nouvelle partie', 'new', 'btn-quiet'))),
    compare: (local, server, tz) => choose('Deux parties : laquelle garder ?',
      h('p', {}, 'On garde celle de ton compte par défaut. Tu peux remplacer la partie du compte par celle de cet appareil : l’ancienne sera archivée, rien ne s’additionne.'),
      h('div', { class: 'gate-fiches' }, fiche('Partie du compte', server, tz), fiche('Partie de cet appareil', local.fiche, tz)),
      h('div', { class: 'gate-actions' }, btn('Garder la partie du compte', 'keep'),
        btn('Remplacer par celle de cet appareil', 'replace', 'btn-quiet'))),
    askRemoveLocal: () => choose('Partie importée',
      h('p', {}, 'Ta partie est maintenant sur ton compte. Veux-tu retirer la copie de ce navigateur ? Sur un ordinateur partagé, c’est conseillé.'),
      h('div', { class: 'gate-actions' }, btn('Retirer la copie locale', 'remove'), btn('La garder', 'keep', 'btn-quiet'))),
    conflict: (code) => choose('Partie ouverte ailleurs',
      h('p', {}, code === 'revision_mismatch'
        ? 'Ta partie a été modifiée depuis un autre onglet ou un autre appareil. Pour ne rien écraser, ce jeu est en pause.'
        : 'Ta partie est ouverte sur un autre appareil ou dans un autre onglet. Pour ne rien écraser, ce jeu est en pause.'),
      h('p', { class: 'muted' }, 'Les toutes dernières secondes de cet écran ne sont pas enregistrées.'),
      h('div', { class: 'gate-actions' }, btn('Reprendre sur cet appareil', 'takeover'), h('a', { class: 'btn-quiet', href: 'https://app.gymleague.fr/mes-jeux.php' }, 'Mes jeux'))),
    expired: () => choose('Session expirée',
      h('p', {}, 'Tu as été déconnecté. Ta partie reste ouverte ici et ses changements en attente sont gardés en mémoire.'),
      h('div', { class: 'gate-actions' },
        h('a', { class: 'btn-solid', href: loginUrl('bench'), target: '_blank', rel: 'noopener' }, 'Se reconnecter (nouvel onglet)'),
        btn('J’ai terminé, réessayer', 'retry', 'btn-quiet'))),
    wrongAccount: () => choose('Autre compte détecté',
      h('p', {}, 'Tu t’es reconnecté avec un autre compte. Les changements en attente ne sont pas envoyés à ce compte : ils sont abandonnés.'),
      h('div', { class: 'gate-actions' }, btn('Recharger la page', 'reload'))),
    notice: (title, text) => choose(title, h('p', {}, text), h('div', { class: 'gate-actions' }, btn('OK', 'ok'))),
  };
}
