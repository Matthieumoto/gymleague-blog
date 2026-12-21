import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { installFakeDocument } from './helpers/fake-dom.mjs';

const R = () => S('fp/radial.js');
const NORA = Object.freeze({ visitId: 'v3', name: 'Nora', need: 'le banc' });

test('choix en cercle : Alterner seulement si canRotate, ordre fixe, état figé', async () => {
  const { openRadial, radialOptions, CLOSED_RADIAL } = await R();
  assert.deepEqual(radialOptions({ canRotate: true }), ['rotate', 'wait', 'defer']);
  assert.deepEqual(radialOptions({ canRotate: false }), ['wait', 'defer']);
  assert.deepEqual(radialOptions(), ['wait', 'defer']);
  const s = openRadial({ ...NORA, canRotate: false });
  assert.equal(s.open, true);
  assert.equal(s.visitId, 'v3');
  assert.deepEqual([...s.options], ['wait', 'defer']);
  assert.equal(s.selected, null);
  assert.equal(s.outcome, null);
  assert.ok(Object.isFrozen(s) && Object.isFrozen(s.options));
  assert.equal(openRadial({ name: 'Sans visite' }), CLOSED_RADIAL, 'sans identifiant de visite : rien ne s’ouvre');
  assert.equal(CLOSED_RADIAL.open, false);
});

test('secteurs : trois (haut, bas droite, bas gauche) ou deux (droite, gauche), dans le sens des aiguilles d’une montre', async () => {
  const { sectorAngle, sectorAt } = await R();
  assert.ok(Math.abs(sectorAngle(0, 3) + Math.PI / 2) < 1e-12, 'haut de l’écran');
  assert.ok(Math.abs(sectorAngle(1, 3) - Math.PI / 6) < 1e-12, 'bas à droite');
  assert.equal(sectorAt(0, -50, 3), 0);
  assert.equal(sectorAt(40, 30, 3), 1);
  assert.equal(sectorAt(-40, 30, 3), 2);
  assert.equal(sectorAngle(0, 2), 0, 'deux secteurs : Attendre à droite, comme en bas à droite à trois');
  assert.equal(sectorAt(50, 5, 2), 0);
  assert.equal(sectorAt(-50, 5, 2), 1);
  assert.equal(sectorAt(10, 10, 0), -1);
});

test('souris : zone morte, puis secteur choisi d’après le cumul ; cumul borné, retour au centre sans perdre le choix', async () => {
  const { openRadial, radialMove, RADIAL_DEAD_ZONE, RADIAL_REACH } = await R();
  let s = openRadial({ ...NORA, canRotate: true });
  s = radialMove(s, 0, -(RADIAL_DEAD_ZONE - 2));
  assert.equal(s.selected, null, 'dans la zone morte : rien de choisi');
  s = radialMove(s, 0, -10);
  assert.equal(s.selected, 'rotate', 'vers le haut : Alterner');
  s = radialMove(s, 500, 400);
  assert.equal(s.selected, 'wait', 'vers le bas à droite : Attendre');
  assert.ok(Math.hypot(s.vx, s.vy) <= RADIAL_REACH + 1e-9, 'le cumul reste borné');
  s = radialMove(s, -2 * RADIAL_REACH, 0);
  assert.equal(s.selected, 'defer', 'un geste court suffit pour changer de secteur');
  s = radialMove(s, -s.vx, -s.vy);
  assert.equal(s.selected, 'defer', 'revenir au centre garde le choix');
  const same = radialMove(s, Number.NaN, undefined);
  assert.equal(same.selected, 'defer', 'mouvement invalide ignoré');
  assert.equal(same.vx, s.vx);
});

test('confirmer : clic ou E valide le secteur choisi ; sans choix, rien ne se passe', async () => {
  const { openRadial, radialMove, radialConfirm, CLOSED_RADIAL } = await R();
  let s = openRadial({ ...NORA, canRotate: true });
  assert.equal(radialConfirm(s), s, 'le E qui a ouvert le cercle ne valide rien');
  s = radialMove(s, 0, -40);
  const done = radialConfirm(s);
  assert.equal(done.open, false);
  assert.deepEqual({ ...done.outcome }, { type: 'choose', choice: 'rotate', visitId: 'v3' });
  assert.equal(radialConfirm(CLOSED_RADIAL), CLOSED_RADIAL);
  assert.equal(radialMove(CLOSED_RADIAL, 10, 10), CLOSED_RADIAL, 'fermé : la souris ne fait rien');
});

test('touches 1, 2, 3 (rangée ou pavé) : choix direct, numéro fixe par action ; Entrée valide ; Échap annule', async () => {
  const { openRadial, radialMove, radialKey, radialCancel, CLOSED_RADIAL } = await R();
  const s = openRadial({ ...NORA, canRotate: false });
  assert.equal(radialKey(s, 'Digit1'), s, 'Alterner indisponible : 1 ne fait rien');
  assert.deepEqual({ ...radialKey(s, 'Digit2').outcome }, { type: 'choose', choice: 'wait', visitId: 'v3' });
  assert.equal(radialKey(s, 'Numpad3').outcome.choice, 'defer');
  assert.equal(radialKey(openRadial({ ...NORA, canRotate: true }), 'Numpad1').outcome.choice, 'rotate');
  assert.deepEqual({ ...radialKey(s, 'Escape').outcome }, { type: 'cancel', visitId: 'v3' });
  assert.deepEqual({ ...radialKey(s, 'Backspace').outcome }, { type: 'cancel', visitId: 'v3' }, 'Retour arrière annule sans libérer la souris');
  assert.equal(radialKey(s, 'Enter'), s, 'Entrée sans choix : rien');
  assert.equal(radialKey(radialMove(s, 40, 0), 'Enter').outcome.choice, 'wait');
  assert.equal(radialKey(s, 'KeyQ'), s);
  assert.equal(radialKey(CLOSED_RADIAL, 'Digit2'), CLOSED_RADIAL);
  assert.equal(radialCancel(CLOSED_RADIAL), CLOSED_RADIAL);
});

test('fermeture automatique quand le client n’attend plus ; Alterner suit decisionInfo.canRotate', async () => {
  const { openRadial, radialMove, radialSync, CLOSED_RADIAL } = await R();
  const s = radialMove(openRadial({ ...NORA, canRotate: true }), 0, -40);
  assert.equal(s.selected, 'rotate');
  assert.equal(radialSync(s, { id: 'v3', canRotate: true }), s, 'rien de changé');
  const lost = radialSync(s, { id: 'v3', decisionInfo: { canRotate: false } });
  assert.deepEqual([...lost.options], ['wait', 'defer']);
  assert.equal(lost.selected, null, 'le choix disparu est oublié');
  assert.equal(lost.open, true);
  const kept = radialSync(radialMove(s, 500, 400), { id: 'v3', canRotate: false });
  assert.equal(kept.selected, 'wait', 'un choix encore possible reste choisi');
  assert.deepEqual({ ...radialSync(s, null).outcome }, { type: 'gone', visitId: 'v3' });
  assert.equal(radialSync(s, { id: 'v9', canRotate: true }).outcome.type, 'gone');
  assert.equal(radialSync(CLOSED_RADIAL, null), CLOSED_RADIAL);
});

test('annonce lisible : prénom, poste demandé, numéros et libellés, Échap', async () => {
  const { openRadial, radialAnnouncement, radialTitle } = await R();
  const text = radialAnnouncement(openRadial({ ...NORA, canRotate: true }));
  assert.match(text, /Nora attend le banc/);
  assert.match(text, /1 Alterner/);
  assert.match(text, /2 Attendre/);
  assert.match(text, /3 Reporter/);
  assert.match(text, /Échap/);
  assert.match(text, /Clic droit, Retour arrière ou Échap pour annuler\./, 'les touches qui gardent la souris d’abord');
  assert.equal(radialTitle(openRadial({ visitId: 'v1' })), 'Ce client attend un poste');
  assert.equal(radialAnnouncement(openRadial({})), '');
});

test('rendu HUD : cercle, secteurs avec numéro et libellé, secteur actif, région annoncée, texte jamais interprété', async () => {
  const env = installFakeDocument();
  try {
    const { createRadialView, openRadial, radialMove, CLOSED_RADIAL } = await R();
    const view = createRadialView();
    view.update(CLOSED_RADIAL);
    assert.equal(view.el.hidden, true);
    let s = openRadial({ visitId: 'v1', name: '<b>Nora</b>', need: 'le banc', canRotate: true });
    view.update(s, { interactLabel: 'E' });
    assert.equal(view.el.hidden, false);
    assert.equal(view.el.getAttribute('role'), 'region');
    assert.match(view.el.getAttribute('aria-label'), /Nora/);
    assert.equal(view.el.querySelector('.fp-radial-title').textContent, '<b>Nora</b> attend le banc');
    assert.equal(view.el.querySelectorAll('b').length, 0, 'texte inséré comme texte');
    const list = view.el.querySelector('[role="listbox"]');
    assert.ok(list, 'liste des choix');
    const sectors = view.el.querySelectorAll('.fp-radial-sector');
    assert.deepEqual(sectors.map((n) => n.dataset.choice), ['rotate', 'wait', 'defer']);
    assert.deepEqual(sectors.map((n) => n.querySelector('kbd').textContent), ['1', '2', '3']);
    assert.deepEqual(sectors.map((n) => n.querySelector('.fp-radial-label').textContent), ['Alterner', 'Attendre', 'Reporter']);
    assert.ok(sectors.every((n) => n.getAttribute('role') === 'option' && n.getAttribute('aria-selected') === 'false'));
    assert.ok(sectors.every((n) => /translate\(/.test(n.style.transform)), 'chaque secteur placé sur le cercle');
    assert.equal(view.live.getAttribute('role'), 'status');
    assert.equal(view.live.getAttribute('aria-live'), 'polite');
    assert.match(view.live.textContent, /attend le banc/);
    assert.match(view.el.querySelector('.fp-radial-hint').textContent, /clic ou E/);
    const pointer = view.el.querySelector('.fp-radial-pointer');
    assert.equal(pointer.hidden, true, 'pas de pointeur sans choix');
    s = radialMove(s, 0, -40);
    view.update(s, { interactLabel: 'F' });
    const again = view.el.querySelectorAll('.fp-radial-sector');
    assert.equal(again[0], sectors[0], 'éléments réutilisés');
    assert.equal(again[0].dataset.active, 'true');
    assert.equal(again[0].getAttribute('aria-selected'), 'true');
    assert.equal(again[1].dataset.active, 'false');
    assert.match(view.live.textContent, /^Alterner/);
    assert.equal(pointer.hidden, false);
    assert.match(pointer.style.transform, /rotate\(-90deg\)/);
    assert.match(view.el.querySelector('.fp-radial-hint').textContent, /clic ou F/);
    view.update(radialMove(s, 500, 400));
    assert.match(view.live.textContent, /^Attendre/);
    const fewer = openRadial({ visitId: 'v1', name: 'Nora', need: 'le banc', canRotate: false });
    view.update(fewer);
    assert.equal(view.el.querySelectorAll('.fp-radial-sector').length, 2, 'secteurs refaits quand les options changent');
    view.update(CLOSED_RADIAL);
    assert.equal(view.el.hidden, true);
  } finally {
    env.restore();
  }
});

test('depuis game.decisionView : libellés et aides des données, options suivies, fermeture quand la vue devient null', async () => {
  const { openRadialFromView, radialSync, radialAnnouncement, radialChoiceText, radialKey, CLOSED_RADIAL } = await R();
  const view = { id: 'v3', name: 'Nora', need: 'bench', label: 'le banc', secondsLeft: 100,
    choices: [{ id: 'rotate', label: 'Alterner', hint: 'Un autre exercice en attendant le banc' }, { id: 'wait', label: 'Attendre', hint: 'Garder sa place pour le banc' }, { id: 'defer', label: 'Reporter', hint: 'Revenir demain pour le banc' }] };
  const s = openRadialFromView(view);
  assert.equal(s.visitId, 'v3');
  assert.deepEqual([...s.options], ['rotate', 'wait', 'defer']);
  assert.equal(radialChoiceText(s, 'wait').hint, 'Garder sa place pour le banc');
  assert.equal(radialChoiceText(s, 'wait').number, 2);
  assert.match(radialAnnouncement(s), /Nora attend le banc/);
  const noRotate = { ...view, choices: view.choices.slice(1) };
  const synced = radialSync(s, noRotate);
  assert.deepEqual([...synced.options], ['wait', 'defer'], 'Alterner retiré quand la vue ne le propose plus');
  assert.equal(radialSync(s, view), s);
  assert.equal(radialSync(s, null).outcome.type, 'gone');
  assert.equal(radialKey(synced, 'Digit1'), synced);
  assert.equal(openRadialFromView(null), CLOSED_RADIAL);
  const odd = openRadialFromView({ id: 'v4', name: 'Sami', choices: [{ id: 'inconnu', label: 'X' }, { id: 'wait', label: 'Patienter', hint: 'h' }] });
  assert.deepEqual([...odd.options], ['wait'], 'choix inconnus ignorés');
  assert.equal(radialChoiceText(odd, 'wait').label, 'Patienter');
  assert.equal(radialChoiceText(odd, 'defer').label, 'Reporter', 'repli sur les libellés par défaut');
});
