// The header of the Examples, About and icon credits pages says whether this browser holds any diagrams.
{
  const show = () => {
    let any = false; try { any = Object.keys(localStorage).some(k => k.startsWith('vapor:doc:')); } catch { /* storage is blocked */ }
    document.getElementById('saved').textContent = any ? Account.note() || 'Saved in this browser' : '';
  };
  show(); addEventListener('account-note', show);
}
