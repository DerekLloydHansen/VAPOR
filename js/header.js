// The header of the Examples, About and icon credits pages: shows the diagrams that are open in the editor, and leads back to them.
{
  const get = (k, or) => { try { return JSON.parse(localStorage.getItem('vapor:' + k)) ?? or; } catch { return or; } };
  const row = document.getElementById('opened');
  const show = () => {
    const tabs = get('tabs', []).filter(x => get('doc:' + x.id, null));
    row.hidden = !tabs.length; document.getElementById('saved').textContent = tabs.length ? 'Saved in this browser' : '';
    row.replaceChildren(...tabs.map(x => {
      const box = document.createElement('div'), a = document.createElement('a');
      a.href = './'; a.dataset.tab = x.id; a.textContent = x.title || 'Untitled diagram'; a.title = `Go back to "${a.textContent}"`;
      a.addEventListener('click', () => { try { localStorage.setItem('vapor:last', JSON.stringify(x.id)); } catch { /* the editor then shows the last diagram */ } });
      box.append(a); return box;
    }));
  };
  show();
  addEventListener('pageshow', e => { if (e.persisted) show(); });
  addEventListener('storage', show);
}
