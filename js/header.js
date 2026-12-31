// The header of the Examples, About and icon credits pages says whether this browser holds any diagrams.
{
  let any = false; try { any = Object.keys(localStorage).some(k => k.startsWith('vapor:doc:')); } catch { /* storage is blocked */ }
  if (any) document.getElementById('saved').textContent = 'Saved in this browser';
}
