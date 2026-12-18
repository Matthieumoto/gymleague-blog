// Commentaires d'un article : lecture et envoi vers /api-commentaires/comments.php.
// Tout texte venu du serveur est inséré avec textContent : jamais de HTML.

const API = '/api-commentaires/comments.php';
const MESSAGES = {
  invalid: 'Pseudo (2 à 30 caractères) ou message (5 à 1200 caractères) invalide.',
  links: 'Les liens et les adresses e-mail ne sont pas acceptés.',
  duplicate: 'Ce commentaire existe déjà.',
  rate: 'Trop de commentaires ou envoi trop rapide. Réessaie dans quelques minutes.',
  reserved: 'Ce pseudo est réservé. Choisis-en un autre.',
  full: 'Les commentaires sont complets sur cet article.',
  server: 'Le serveur ne répond pas. Réessaie plus tard.',
};

const section = document.getElementById('commentaires');
if (section) {
  const page = section.dataset.page;
  const list = document.getElementById('gl-comments-list');
  const form = document.getElementById('gl-comment-form');
  const status = document.getElementById('gl-comment-status');
  const shownAt = Date.now();
  const dateFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

  const setStatus = (text, state) => {
    status.textContent = text;
    status.dataset.state = state || '';
  };

  let admin = null; // { csrf } quand Matthieu est connecté (cookie de modération)

  const act = async (payload) => {
    const response = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ page, csrf: admin.csrf, ...payload }),
    });
    if (!response.ok) setStatus('Action refusée. Reconnecte-toi à la modération.', 'error');
    await load();
  };

  const adminControls = (comment) => {
    const bar = document.createElement('div');
    bar.className = 'comment-admin';
    const info = document.createElement('p');
    info.className = 'comment-meta';
    info.textContent = comment.status === 'pending' ? 'À relire' + (comment.why ? ' (' + comment.why + ')' : '') : comment.status === 'hidden' ? 'Masqué' : 'Publié';
    bar.append(info);
    const button = (label, payload) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'comment-admin-btn';
      b.textContent = label;
      b.addEventListener('click', () => act({ id: comment.id, ...payload }));
      return b;
    };
    if (comment.status !== 'published') bar.append(button('Publier', { action: 'approve' }));
    if (comment.status === 'published') bar.append(button('Masquer', { action: 'hide' }));
    bar.append(button('Supprimer', { action: 'delete' }));
    if (comment.reply) bar.append(button('Retirer ma réponse', { action: 'unreply' }));
    const area = document.createElement('textarea');
    area.rows = 2;
    area.maxLength = 1200;
    area.placeholder = 'Répondre (signé Matthieu)';
    const send = document.createElement('button');
    send.type = 'button';
    send.className = 'comment-admin-btn';
    send.textContent = 'Répondre';
    send.addEventListener('click', () => {
      if (area.value.trim()) act({ id: comment.id, action: 'reply', reply: area.value });
    });
    bar.append(area, send);
    return bar;
  };

  const badge = () => {
    const tag = document.createElement('span');
    tag.className = 'comment-badge';
    tag.textContent = 'Auteur du site';
    return tag;
  };

  const render = (comments) => {
    list.replaceChildren();
    if (comments.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'comments-empty';
      empty.textContent = 'Pas encore de commentaire. Sois le premier à écrire.';
      list.append(empty);
      return;
    }
    for (const comment of comments) {
      const item = document.createElement('article');
      item.className = 'comment';
      const meta = document.createElement('p');
      meta.className = 'comment-meta';
      const author = document.createElement('strong');
      author.textContent = comment.name;
      if (comment.owner) item.classList.add('comment-owner');
      meta.append(author);
      if (comment.owner) meta.append(badge());
      meta.append(' · ', dateFormat.format(new Date(comment.at * 1000)));
      const body = document.createElement('p');
      body.className = 'comment-body';
      body.textContent = comment.text;
      item.append(meta, body);
      if (comment.reply) {
        const reply = document.createElement('div');
        reply.className = 'comment-reply';
        const label = document.createElement('p');
        label.className = 'comment-meta';
        const who = document.createElement('strong');
        who.textContent = 'Matthieu';
        label.append(who, badge(), ' · ', dateFormat.format(new Date(comment.reply.at * 1000)));
        const answer = document.createElement('p');
        answer.className = 'comment-body';
        answer.textContent = comment.reply.text;
        reply.append(label, answer);
        item.append(reply);
      }
      if (admin) item.append(adminControls(comment));
      list.append(item);
    }
  };

  const load = async () => {
    try {
      const response = await fetch(`${API}?page=${encodeURIComponent(page)}`, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('http');
      const data = await response.json();
      admin = data.admin ? { csrf: data.csrf } : null;
      form.classList.toggle('comment-form-admin', admin !== null);
      form.elements.name.required = admin === null;
      form.querySelector('.comment-form-title').textContent = admin ? 'Écrire sous le nom de Matthieu' : 'Laisser un commentaire';
      render(data.comments || []);
    } catch {
      list.replaceChildren();
      const error = document.createElement('p');
      error.className = 'comments-empty';
      error.textContent = 'Les commentaires ne se chargent pas pour le moment.';
      list.append(error);
    }
    form.hidden = false;
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    setStatus('Envoi…', '');
    const payload = admin ? { page, csrf: admin.csrf, action: 'post', text: form.elements.text.value } : {
      page,
      name: form.elements.name.value,
      text: form.elements.text.value,
      website: form.elements.website.value,
      elapsed: Date.now() - shownAt,
    };
    try {
      const response = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setStatus(MESSAGES[data.error] || MESSAGES.server, 'error');
        return;
      }
      form.elements.text.value = '';
      if (data.status === 'published') {
        setStatus('Merci, ton commentaire est publié.', 'ok');
        await load();
      } else {
        setStatus('Merci. Ton commentaire sera visible après relecture.', 'ok');
      }
    } catch {
      setStatus(MESSAGES.server, 'error');
    } finally {
      button.disabled = false;
    }
  });

  load();
}
