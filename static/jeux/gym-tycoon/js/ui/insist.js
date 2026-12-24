// Redemande un fichier que le serveur a refusé. L'ouverture en demande des centaines d'un coup : l'hébergeur peut répondre « trop de
// demandes » (429) à l'un d'eux. Sans nouvel essai, un seul refus laissait la caisse ou le comptoir en formes simples toute la partie.
export const WAITS = Object.freeze([0.5, 1, 2, 4, 8, 15]);      // s : attente avant chaque nouvel essai
const GONE = Object.freeze([404, 410]);                         // le fichier n'existe pas : insister ne sert à rien
const statusOf = (error) => error?.status ?? error?.response?.status ?? 0;

// run() : une demande, rejetée en cas d'échec. Rend sa réponse, ou rejette avec la dernière erreur, une fois tous les essais faits.
export async function insist(run, { waits = WAITS, timers = globalThis, random = Math.random } = {}) {
  for (let i = 0; ; i += 1) {
    try { return await run(); } catch (error) {
      if (i >= waits.length || GONE.includes(statusOf(error))) throw error;
      const sec = waits[i] * (0.75 + random() / 2);      // un peu de hasard : les fichiers refusés ensemble ne reviennent pas ensemble
      await new Promise((resolve) => { timers.setTimeout(resolve, sec * 1000); });
    }
  }
}

// fetch() qui insiste, et rejette si la réponse n'est pas bonne.
export const fetchOk = (url, options) => insist(async () => {
  const answer = await fetch(url); if (!answer.ok) throw Object.assign(new Error(`réponse ${answer.status}`), { status: answer.status });
  return answer;
}, options);

// Image prête à dessiner. Une balise neuve à chaque essai : une image en erreur ne se relance pas.
export const fetchImage = (url, options) => insist(async () => { const img = new Image(); img.decoding = 'async'; img.src = url; await img.decode(); return img; }, options);
