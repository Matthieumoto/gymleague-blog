// Réglages : les mêmes que ceux du menu pause (fp/pause-menu.js, createSettingsForm), dans une fenêtre du PC.
import { h } from '../../dom.js';
import { logo } from '../icons.js';

export function createSettings({ settingsForm }) {
  let form = null;
  return {
    draw() { form ??= settingsForm(); return [form.el, h('p', { class: 'pc-about' }, logo(), h('span', {}, 'Fonte, le système du PC de la salle'))]; },
    closed() { form?.cancelCapture(); },
  };
}
