// Branche les boutons de l'interface (menus, dialogues, son, Rebirth, roue, boutique, pubs) sur le contrôleur.
import {
  createDialogs, journalBody, achievementsBody, shopBody,
} from './dialogs.js';
import { openRebirthDialog, openWheelDialog } from './dialog-flow.js';
import { openCratesDialog } from './crates-ui.js';
import { openCalendarDialog, calendarRewardText } from './calendar-ui.js';
import { outfitsBody } from './outfits-ui.js';
import { startPurchase, shopConfigured, MONETIZATION } from './monetization.js';
import { rewardLabel } from './rewards.js';
import { formatKg } from './format.js';

export function bindUi(ctx) {
  const { doc, ctrl, hud, banners, scene, synth, audio, ads, isReduced, save, route, onRebirth, onReset, onReward = () => {} } = ctx;
  const $ = (id) => doc.getElementById(id);
  const dialogs = createDialogs(doc);
  ctx.dialogs = dialogs;

  // Ouvrir Journal ou Succès éteint leur pastille (et la sauvegarde).
  function seen(kind) { ctrl.markSeen(kind); save(); hud.render(ctrl.state); }
  $('journal-btn').addEventListener('click', () => { const body = journalBody(ctrl.state); seen('journal'); dialogs.open({ title: 'Journal', body }); });
  $('achievements-btn').addEventListener('click', () => { const body = achievementsBody(ctrl.state); seen('achievements'); dialogs.open({ title: 'Succès', body }); });

  // Tenues : choisir une tenue la porte tout de suite (scène + sauvegarde) et redessine la fenêtre, le focus reste sur la carte.
  function openOutfits() {
    ctrl.markOutfitsSeen();
    save();
    hud.render(ctrl.state);
    return dialogs.open({ title: 'Tenues', body: outfitsBody(ctrl.state, { onPick: pickOutfit }) });
  }
  function pickOutfit(id) {
    if (!ctrl.chooseOutfit(id)) return;
    scene.setOutfit?.(ctrl.state.outfit);
    synth.play('coin');
    save();
    openOutfits().root.querySelector(`[data-outfit="${id}"]`)?.focus();
  }
  $('outfits-btn')?.addEventListener('click', openOutfits); // absent d'un vieux index.html encore en cache : ne doit pas bloquer le démarrage

  $('rebirth-btn').addEventListener('click', () => {
    if (!ctrl.canRebirth()) {
      banners.toast('Pas encore : continue de soulever pour gagner plus de trophées.');
      return;
    }
    openRebirthDialog(dialogs, ctrl.rebirthPreview(), onRebirth);
  });

  function openCalendar(revealed = 0) {
    const shown = openCalendarDialog(dialogs, ctrl.state, {
      nowMs: Date.now(), tzOffset: new Date().getTimezoneOffset(), revealed,
      onClaim: () => {
        const res = ctrl.calendar(Date.now(), new Date().getTimezoneOffset());
        if (!res) return;
        openCalendar(res.cell.day); // la case se retourne sous les yeux du joueur
        const box = dialogs.open ? doc.querySelector('.cal-cell.is-revealed')?.getBoundingClientRect?.() : null;
        onReward({
          big: res.cell.big, origin: box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null,
          title: `JOUR ${res.cell.day}${res.cell.big ? ' · GROS LOT' : ''}`, sub: res.kg > 0 ? `+${formatKg(res.kg)} kg` : calendarRewardText(res.cell),
        });
        banners.toast(`Calendrier : ${calendarRewardText(res.cell)}`);
        route(res.events);
        save();
      },
    });
    shown.root.setAttribute('tabindex', '-1');
    shown.root.focus(); // pas de contour sur le bouton à l'ouverture ; Tab y mène au clavier
  }
  $('calendar-btn')?.addEventListener('click', () => { audio.unlock(); openCalendar(); });

  const questsDialog = $('quests-dialog');
  $('quests-btn').addEventListener('click', () => {
    audio.unlock();
    hud.questsSeen(ctrl.state);
    questsDialog.showModal();
  });
  $('quests-close').addEventListener('click', () => questsDialog.close());

  $('wheel-btn').addEventListener('click', () => {
    audio.unlock();
    openWheelDialog(dialogs, ctrl.state, {
      reduced: isReduced(),
      onSpin: (free) => {
        const spun = ctrl.spin({ free });
        if (!spun) return null;
        if (spun.won) { onReward({ delay: 4300 }); banners.toast(`Roue : ${rewardLabel(spun.segment.reward)}`); }
        route(spun.events);
        save();
        return spun;
      },
      sound: (name) => synth.play(name),
      adSpin: ads.available('spin') ? () => ads.show('spin') : null,
    });
  });

  $('crates-btn').addEventListener('click', () => {
    audio.unlock();
    openCratesDialog(dialogs, {
      reduced: isReduced(),
      sound: (name) => synth.play(name),
      getState: () => ctrl.state,
      open: (id, count) => {
        const res = ctrl.crate(id, count);
        if (!res) return null;
        const best = res.opened.reduce((a, b) => (b.kg / b.cost > a.kg / a.cost ? b : a));
        // En masse, les feux d'artifice de la fenêtre suffisent : pas de gerbe d'haltères par-dessus les bandeaux.
        if (res.opened.length === 1 && res.opened[0].kg > 0) onReward({ delay: 2300 });
        route(res.events);
        save();
        return res;
      },
    });
  });

  // Petit « clic » sur les boutons des fenêtres, des pastilles et du sélecteur de lot (les achats ont leur propre son).
  doc.addEventListener('pointerdown', (e) => {
    if (e.target.closest?.('#dialog button, .fab, .amount')) synth.play('click');
  });

  const adBoost = $('ad-boost-btn');
  adBoost.addEventListener('click', async () => {
    adBoost.disabled = true;
    const rewarded = await ads.show('boost');
    adBoost.disabled = false;
    if (rewarded) { ctrl.startAdBoost(); banners.toast('Production ×2 pendant 10 minutes de jeu.'); scene.celebrate?.('upgrade'); synth.play('arpeggio'); }
  });

  const shopBtn = $('shop-btn');
  shopBtn.hidden = !shopConfigured(MONETIZATION);
  shopBtn.addEventListener('click', () => {
    const body = shopBody(ctrl.state, {
      onBuy: (id) => {
        const res = startPurchase(id, { config: MONETIZATION, playerId: ctrl.state.playerId, open: (url) => window.open(url, '_blank', 'noopener,noreferrer') });
        banners.toast(res.ok ? 'La page de paiement s\'ouvre dans un nouvel onglet.' : 'La boutique n\'est pas disponible pour le moment.');
      },
    });
    dialogs.open({ title: 'Boutique', body });
  });

  const sound = $('sound');
  const paintSound = () => {
    sound.setAttribute('aria-pressed', String(ctrl.state.muted));
    sound.textContent = ctrl.state.muted ? 'Son coupé' : 'Son activé';
  };
  audio.setMuted(ctrl.state.muted);
  paintSound();
  sound.addEventListener('click', () => {
    ctrl.setMuted(!ctrl.state.muted);
    audio.setMuted(ctrl.state.muted);
    synth.stopAll();
    audio.unlock();
    paintSound();
    save();
  });

  const resetDialog = $('reset-dialog');
  $('reset').addEventListener('click', () => resetDialog.showModal());
  $('reset-cancel').addEventListener('click', () => resetDialog.close());
  $('reset-confirm').addEventListener('click', () => { resetDialog.close(); onReset(); paintSound(); });

  const sheetBtn = $('sheet-toggle');
  sheetBtn.addEventListener('click', () => {
    const open = sheetBtn.getAttribute('aria-expanded') !== 'true';
    sheetBtn.setAttribute('aria-expanded', String(open));
    $('panel').classList.toggle('is-open', open);
  });
  return { dialogs, openCalendar: () => openCalendar(), refreshAds() { adBoost.hidden = !ads.available('boost'); } };
}
