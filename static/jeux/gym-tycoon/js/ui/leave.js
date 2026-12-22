// Page quittée ou onglet caché : le geste en cours est fini d'abord (un sol balayé à 32 % garde ses 32 %), puis la partie part au serveur. Dans cet
// ordre : un seul envoi peut être en vol, le suivant serait ignoré. leaving : pendant ce temps, l'enregistrement ordinaire se tait ; son envoi, sans la
// priorité de départ, prendrait la place du bon.
export function bindLeave({ doc = document, win = window, finish, flush }) {
  let leaving = false;
  function leave() { leaving = true; try { finish(); } finally { leaving = false; } flush(); }
  doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'hidden') leave(); });
  win.addEventListener('pagehide', leave);
  return { get leaving() { return leaving; } };
}
