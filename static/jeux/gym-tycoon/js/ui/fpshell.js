// Enveloppe de la première personne : réglages (lus et enregistrés dans le navigateur, jamais dans la partie), HUD et menu
// pause, son. Un réglage changé s'applique tout de suite (volume, sous-titres, champ de vision lu à chaque image).
import { createHud } from '../fp/hud.js';
import { createSettingsForm } from '../fp/pause-menu.js';
import { createAudio } from '../fp/audio.js';
import { loadSettings, saveSettings, updateSetting, sanitizeSettings, effectiveSettings } from '../fp/settings.js';
import { DEFAULT_KEYS, rebindKey, keyLabel, learnKeyLabel, readLayoutMap } from '../fp/keys.js';

// Stockage du navigateur ; null s'il est bloqué (navigation privée stricte, réglages de confidentialité).
function browserStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

// onResume() : clic sur « Reprendre » ou sur le voile (geste de l'utilisateur : la capture de la souris y est permise).
// menuActions : [{ id, label, onClick, key?, foot? }] du menu pause ; face, machine : images rendues (ui/thumbs.js) ;
// layers : vues ajoutées sous le voile ; still() : animations réduites.
export function createFpShell({ root = document.body, onResume, menuActions = [], onSaveError = () => {}, face, machine, layers = [], still }) {
  const storage = browserStorage();
  let settings = loadSettings(storage);
  // Ce que le jeu applique et que les réglages montrent : le choix du joueur, moins le balancement si le système le refuse.
  const applied = () => effectiveSettings(settings, { still: Boolean(still?.()) });
  let learned = Object.freeze({}); let layoutMap = null;
  const languages = globalThis.navigator?.languages ?? [];
  const labelOf = (code) => keyLabel(code, { layoutMap, learned, languages });
  let hud = null; let forms = [];
  const audio = createAudio({ volume: settings.volume, onCaption: (c) => hud?.caption(c) }); const tune = () => { audio.setVolume(settings.volume); audio.setVoice({ on: settings.voices, volume: settings.voice }); }; tune();

  function apply(next) {
    settings = next;
    const saved = saveSettings(storage, settings);
    if (!saved.ok) onSaveError(saved.message);
    tune(); hud.setSettings(applied()); refreshForms();
  }
  const refreshForms = () => forms.forEach((f) => f.update(applied(), labelOf));
  const handlers = {
    onSettingChange: (name, value) => apply(updateSetting(settings, name, value)),
    onRebind: (action, code) => {
      const r = rebindKey(settings.keys, action, code);
      if (r.ok) apply(sanitizeSettings({ ...settings, keys: r.keys }));
      return r;
    },
    onResetKeys: () => apply(sanitizeSettings({ ...settings, keys: DEFAULT_KEYS })),
  };
  hud = createHud({ root, settings: applied(), keyLabel: labelOf, onResume, menuActions, face, machine, layers, still, ...handlers });
  const relabel = () => { hud.setKeyLabel(labelOf); refreshForms(); };
  readLayoutMap().then((m) => { if (m) { layoutMap = m; relabel(); } }).catch(() => {});

  return {
    get settings() { return applied(); },
    hud, audio,
    // Change un réglage hors du menu (« Écriture simple », dans le carnet).
    set(name, value) { apply(updateSetting(settings, name, value)); },
    // Retient, dans ce navigateur, qu'une chose a été vue une fois (réglage booléen hors du menu).
    remember(name) { apply(updateSetting(settings, name, true)); },
    // Les mêmes réglages ailleurs que dans le menu pause (fenêtre Réglages du PC) ; prefix : identifiants distincts dans la page.
    settingsForm(prefix = 'pc') { const f = createSettingsForm({ settings: applied(), keyLabel: labelOf, prefix, ...handlers }); forms = [...forms, f]; return f; },
    // Libellé lisible d'une touche (code → « T », « Tab », touche réelle du clavier de l'utilisateur).
    keyLabel: (code) => labelOf(code),
    // Touche vue : apprend son libellé réel (clavier AZERTY sans getLayoutMap, Firefox et Safari).
    onKeySeen(e) { const next = learnKeyLabel(learned, e); if (next !== learned) { learned = next; relabel(); } },
  };
}
