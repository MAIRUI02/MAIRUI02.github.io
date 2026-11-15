document.addEventListener('DOMContentLoaded', () => {
  const isReadingHome = document.body.classList.contains('reading-home');
  const applyTag = value => {
    const input = document.getElementById('search');
    if (!input) return;
    document.getElementById('room-clear')?.click();
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles:true }));
    document.getElementById('works')?.scrollIntoView({ behavior:'smooth', block:'start' });
  };
  const selected = new URLSearchParams(location.search).get('tag');
  if (selected && isReadingHome) applyTag(selected);
  document.addEventListener('click', event => {
    const chip = event.target.closest('.card .chips span, .card .chips a');
    if (!chip || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    const value = chip.textContent.trim();
    const target = `index.html?tag=${encodeURIComponent(value)}#works`;
    if (isReadingHome) {
      const url = new URL(location.href);
      url.searchParams.set('tag', value);
      url.hash = 'works';
      history.pushState(null, '', url);
      applyTag(value);
    } else location.href = target;
  });
  window.addEventListener('popstate', () => {
    if (isReadingHome) applyTag(new URLSearchParams(location.search).get('tag') || '');
  });
});
