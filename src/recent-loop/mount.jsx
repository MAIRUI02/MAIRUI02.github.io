// Source: https://reactbits.dev/r/LogoLoop-JS-CSS.json (unmodified JS/CSS variant).
import {createRoot} from 'react-dom/client';
import LogoLoop from './LogoLoop';

const shelf = document.querySelector('#room-updates');
const toggle = document.querySelector('#loop-toggle');

let started = false;
function start() {
  if (started || !shelf) return;
  const books = Array.from(shelf.querySelectorAll('a'), link => {
    const image = link.querySelector('img');
    return {
      href: link.getAttribute('href'), title: image.alt.trim(), alt: link.getAttribute("aria-label"),
      details: link.dataset.details,
      src: image.getAttribute('src'),
      ratio:link.style.getPropertyValue('--banner-ratio'),
      offset:link.style.getPropertyValue('--banner-offset')
    };
  });
  if (!books.length || !window.ResizeObserver) return;
  started = true;

  const root = createRoot(shelf);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = motion.matches;
  const renderCover = book => {
    const image = <img src={book.src} alt="" draggable={false} />;
    const artwork = book.ratio ? (
      <span className="phone-banner" style={{'--banner-ratio':book.ratio, '--banner-offset':book.offset}}>
        {image}
      </span>
    ) : image;
    return (
      <span className="recent-card">
        {artwork}
        <span className="recent-caption">
          <strong>{book.title}</strong>
          <span className="recent-reveal"><span>{book.details}</span></span>
        </span>
      </span>
    );
  };
  function render() {
    const width = shelf.clientWidth;
    const gap = Math.round(Math.max(10, width * .017));
    const height = Math.round(Math.min(236, Math.max(138, width * .19)));
    if (toggle) {
      toggle.hidden = motion.matches;
      toggle.setAttribute('aria-label', paused ? '继续滚动' : '暂停滚动');
      toggle.dataset.paused = String(paused);
    }
    root.render(
      <div onClick={event => {
        // Let the component cancel drag clicks first. Keep ordinary visits in this tab.
        const link = event.target.closest('a');
        if (link && !event.defaultPrevented && !event.ctrlKey && !event.metaKey &&
            !event.shiftKey && !event.altKey && event.button === 0) {
          event.preventDefault();
          location.assign(link.href);
        }
      }}>
        <LogoLoop logos={books} speed={paused ? 0 : 50} direction="left"
          logoHeight={height} gap={gap} hoverSpeed={0} edgeHover draggable scaleOnHover
          intro={false} fadeOutWidth={.035} ariaLabel="最近更新的作品"
          renderItem={renderCover} />
      </div>
    );
  }
  if (toggle) toggle.onclick = () => { paused = !paused; render(); };
  motion.addEventListener('change', () => { paused = motion.matches; render(); });
  let lastWidth = shelf.clientWidth;
  new ResizeObserver(() => {
    if (shelf.clientWidth === lastWidth) return;
    lastWidth = shelf.clientWidth;
    render();
  }).observe(shelf);
  render();
}

// 等首页把「最近更新」封面填好（与作品页同步）后再读取，避免快照到旧封面。
if (window.__archiveRoomUpdatesReady) start();
else {
  document.addEventListener('archive:room-updates-ready', start, { once: true });
  setTimeout(start, 5000);
}
