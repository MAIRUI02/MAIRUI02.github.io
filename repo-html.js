import { load } from 'cheerio';

// Parse fragments on both save paths. Only raster images may use data URLs.
export function safeRepo(html) {
  const $ = load(String(html), null, false);
  const tags = new Set('p div span br strong b i em u s strike del mark small sub sup code pre a img figure figcaption blockquote hr h1 h2 h3 h4 h5 h6 ul ol li aside section details summary font input table tbody thead tr td th caption picture source video audio'.split(' '));
  $('*').each((_, el) => {
    const node = $(el);
    if (!tags.has(el.name)) return void node.remove();
    if (el.name === 'input') {
      if (node.attr('type') !== 'checkbox') return void node.remove();
      node.attr('disabled','');
    }
    for (const [name,value] of Object.entries(el.attribs)) {
      if (!/^(class|title|alt|width|height|style|align|color|face|size|src|href|target|rel|loading|open|checked|disabled|type|start|controls|data-[\w-]+|aria-[\w-]+)$/.test(name)) node.removeAttr(name);
      if (name === 'style' && /url\s*\(|expression|@|\\|\/\*|position\s*:/i.test(value)) node.removeAttr(name);
      if (name === 'src' || name === 'href') {
        const url = value.replace(/[\s\u0000-\u001f]/g,'');
        if (/^[^/?#]+:/.test(url) && !/^https?:/i.test(url) &&
            !(name === 'href' && /^mailto:/i.test(url)) &&
            !(el.name === 'img' && name === 'src' && /^data:image\/(png|jpeg|gif|webp|avif);base64,[\w+/]+=*$/i.test(value))) node.removeAttr(name);
      }
    }
  });
  return $.html();
}
