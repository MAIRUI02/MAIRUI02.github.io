document.addEventListener('DOMContentLoaded', () => {
  const buttons = [...document.querySelectorAll('[data-house]')];
  const results = [...document.querySelectorAll('[data-house-results]')];
  const hint = document.getElementById('express-hint');
  const houses = {
    gryffindor: { motto: '勇者无畏 · 心向光明', cloth: '#590d08', trim: '#b76543' },
    hufflepuff: { motto: '忠诚温厚 · 勤勉守正', cloth: '#080705', trim: '#d1a44a' },
    slytherin: { motto: '明哲保身 · 志存高远', cloth: '#263e2d', trim: '#8caa88' },
    ravenclaw: { motto: '博学多思 · 智慧为翼', cloth: '#1a222c', trim: '#778fae' }
  };
  const showHouse = key => {
    buttons.forEach(button => {
      const on = button.dataset.house === key;
      button.classList.toggle('is-selected', on);
      if (on) {
        const crest = button.querySelector('.house-ticket__crest');
        if (crest) { crest.classList.remove('is-stamped'); void crest.offsetWidth; crest.classList.add('is-stamped'); }
      }
    });
    results.forEach(section => section.hidden = section.dataset.houseResults !== key);
    const active = document.querySelector(`[data-house-results="${key}"]`);
    const house = houses[key];
    if (active && house) {
      let motto = active.querySelector('.house-motto');
      if (!motto) { motto = document.createElement('p'); motto.className = 'house-motto'; active.prepend(motto); }
      motto.textContent = house.motto;
      motto.style.setProperty('--cloth', house.cloth);
      motto.style.setProperty('--trim', house.trim);
    }
    document.dispatchEvent(new Event('garden:house'));
    const title = document.querySelector(`[data-house="${key}"] .house-ticket__name`)?.textContent || '';
    if (hint) hint.textContent = `已加入 ${title} 学院。`;
  };
  buttons.forEach(button => button.addEventListener('click', () => showHouse(button.dataset.house)));

  // 入学信折叠展开：默认只露信封口与火漆印，点击火漆印后平滑展开
  const letter = document.querySelector('.admission-letter');
  const seal = letter?.querySelector('.letter-seal');
  if (letter && seal) {
    letter.classList.add('is-collapsed');
    seal.removeAttribute('aria-hidden');
    seal.setAttribute('role', 'button');
    seal.setAttribute('tabindex', '0');
    seal.setAttribute('aria-label', '展开入学信');
    const open = () => { letter.classList.remove('is-collapsed'); letter.classList.add('is-open'); };
    seal.addEventListener('click', open);
    seal.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  }
});
