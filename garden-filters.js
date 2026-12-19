// Homepage owns filtering and pagination in reading-home.js.
for (const key of ['platform','status','rating']) {
  const select=document.getElementById(key);
  if(!select)continue;
  select.setAttribute('aria-label',select.options[0].textContent);
  for (const value of [...new Set(WORKS.map(w=>w[key]).filter(Boolean))].sort()) select.add(new Option(value,value));
}

window.storyTerms = item => [item.name,...(item.tags||[]),item.characters,item.platform].join(' ').toLowerCase();
