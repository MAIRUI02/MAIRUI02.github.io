function mountNotes(host, profile=false) {
  host.innerHTML = `
    <div class="pn-bar"></div>
    <div class="pn-room">
      <div class="pn" id="${profile?'profile-body':'pn-body'}" aria-labelledby="${profile?'profileLabel':'notesLabel'}"></div>
      <div class="pn-tools"><button type="button" draggable="true" title="拖动排序">⠿</button><button type="button" title="复制块">＋</button><button type="button" title="删除块">×</button></div>
    </div>
    <div class="pn-preview" hidden></div>
    <div class="pn-foot"><span></span><small></small><button type="button">预览前台效果</button></div>
    <div class="pn-menu" hidden></div>
    <input hidden type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/avif">`;
  const q = s => host.querySelector(s);
  const bar=q('.pn-bar'), room=q('.pn-room'), body=q('.pn'), tools=q('.pn-tools'),
    preview=q('.pn-preview'), menu=q('.pn-menu'), file=q('input'), status=q('small'), toggle=q('.pn-foot button');
  const blank='<p><br></p>';
  const inks=['#38332e','#815839','#923f39','#405f50','#526e85','#88756a'];
  const tints=['#efe4ce','#f5dfb6','#eed4d1','#dae5ce','#d8e3eb','#e4e1de'];
  const calls=['🌹 剧透','✨ 安利','☕ 碎碎念','📖 札记'];
  const rules=['细实线','虚线','菱形星芒线'];
  let key, initial, timer, dirty, current, hover, savedRange, dragging, generation=0;
  let history=[], pos=0, lastInput=0;
  const selection=()=>window.getSelection();
  const top=node=>{
    while(node && node.parentNode!==body) node=node.parentNode;
    return node;
  };
  function remember(){
    const sel=selection();
    if (!sel.rangeCount || !body.contains(sel.anchorNode) || !body.contains(sel.focusNode)) return;
    savedRange=sel.getRangeAt(0).cloneRange();
    current=top(savedRange.startContainer)||current;
  }
  document.addEventListener('selectionchange',remember);
  function select(range){
    selection().removeAllRanges();
    selection().addRange(range);
    remember();
  }
  function focus(block,end=false){
    if (!block?.isConnected) return;
    current=top(block);
    const field=block.isContentEditable?block:block.querySelector('[contenteditable=true]');
    if (!field) return;
    field.focus();
    const range=document.createRange();
    range.selectNodeContents(field);
    range.collapse(!end);
    select(range);
  }
  function restore(){
    if(savedRange && body.contains(savedRange.startContainer)) select(savedRange);
    else focus(current||body.lastElementChild,true);
  }
  function hydrate(block){
    if(block.matches('figure.repo-figure') && block.querySelector('img')){
      block.classList.add('pn-photo');
      if(!block.querySelector('figcaption'))block.append(document.createElement('figcaption'));
    }
    const fields=block.matches('.pn-call,.pn-cols,.pn-toggle,.pn-photo,.pn-check')
      ? block.querySelectorAll(':scope > .pn-text,:scope > summary,:scope > figcaption')
      : block.matches('hr,img')?[]:[block];
    for(const field of fields) field.contentEditable='true';
    block.querySelectorAll('img').forEach(img=>img.draggable=false);
    block.querySelectorAll('[src],a[href]').forEach(el=>{
      const attr=el.hasAttribute('src')?'src':'href', raw=el.getAttribute(attr);
      if(!raw || /^(https?:|data:image\/|\/)/i.test(raw)) return;
      try {
        const url=new URL(raw,location.origin+(profile?'/profile.html':'/works/work.html'));
        if(['http:','https:','mailto:'].includes(url.protocol)){
          el.dataset.pnOriginal=raw;
          el.setAttribute(attr,url.href);
        } else el.removeAttribute(attr);
      } catch { el.removeAttribute(attr); }
    });
  }
  function render(html){
    savedRange=current=null;
    tools.style.display='none';
    menu.hidden=true;
    body.innerHTML=html||blank;
    for(const n of [...body.childNodes]){
      if(n.nodeType===3 && n.textContent.trim()){
        const p=document.createElement('p'); n.replaceWith(p); p.append(n);
      } else if(n.nodeType!==1) n.remove();
    }
    if(!body.children.length) body.innerHTML=blank;
    [...body.children].forEach(hydrate);
    count();
  }
  function serialize(forPreview=false){
    const clone=body.cloneNode(true);
    clone.querySelectorAll('[contenteditable],[draggable],[data-pn-original]').forEach(el=>{
      el.removeAttribute('contenteditable'); el.removeAttribute('draggable');
      if(el.dataset.pnOriginal!==undefined){
        if(!forPreview) el.setAttribute(el.hasAttribute('src')?'src':'href',el.dataset.pnOriginal);
        delete el.dataset.pnOriginal;
      }
    });
    clone.querySelectorAll('details.pn-toggle').forEach(n=>n.removeAttribute('open'));
    return clone.innerHTML;
  }
  function count(){
    const n=Array.from(body.textContent.replace(/\s/g,'')).length;
    q('.pn-foot span').textContent=n+' 字 · 约 '+Math.ceil(n/400)+' 分钟';
  }
  function draft(){
    clearTimeout(timer);
    if(!dirty)return;
    try {
      localStorage.setItem(key,serialize());
      status.textContent='草稿已暂存';
      dirty=false;
    } catch {status.textContent='草稿空间不足，请先保存作品';}
  }
  window.addEventListener('pagehide',draft);
  function change(typing=false){
    const html=serialize();
    if(history[pos]===html)return;
    const now=Date.now();
    history.length=pos+1;
    if(typing && now-lastInput<650 && pos>0) history[pos]=html;
    else {history.push(html);while(history.length>2 && (history.length>60 || history.length*html.length>32000000)) history.shift();pos=history.length-1;}
    lastInput=typing?now:0;
    schedule();
  }
  function schedule(){
    host.dispatchEvent(new Event('notes-change',{bubbles:true}));
    count(); dirty=true; status.textContent='待暂存';
    clearTimeout(timer); timer=setTimeout(draft,3000);
  }
  function undo(step){
    if(history[pos+step]===undefined)return;
    const index=[...body.children].indexOf(current);
    render(history[pos+=step]); lastInput=0;
    focus(body.children[index]||body.lastElementChild,true);
    schedule();
  }
  function saved(){
    dirty=false;clearTimeout(timer);
    try {localStorage.removeItem(key);} catch {}
    status.textContent='';
  }
  function open(id,html=''){
    draft(); generation++;
    if(!preview.hidden) toggle.click();
    key='play-notes:v1:'+id;

    const t=document.createElement('template');t.innerHTML=html.trim();
    render((t.content.firstElementChild?.matches('.pn') ? t.content.firstElementChild.innerHTML : html));
    initial=serialize();history=[initial];pos=lastInput=0;dirty=false;status.textContent='';
    let local;
    try {local=localStorage.getItem(key);} catch {}
    if(local && local!==initial){
      status.innerHTML='<button type="button">恢复草稿</button> <button type="button">舍弃</button>';
      status.firstChild.onclick=()=>{render(local);change();};
      status.lastChild.onclick=saved;
    }
  }
  function value(){
    const html=serialize();
    if(html===initial)return undefined;
    return '<div class="pn" data-version="1">'+html+'</div>';
  }
  toggle.onclick=()=>{
    menu.hidden=true;
    preview.hidden=!preview.hidden; room.hidden=bar.hidden=!preview.hidden;
    preview.innerHTML=preview.hidden?'':'<div class="pn">'+serialize(true)+'</div>';
    toggle.textContent=preview.hidden?'预览前台效果':'返回编辑';
  };
  function button(container,label,fn,title=label){
    const b=document.createElement('button');
    b.type='button';b.textContent=label;b.title=title;
    b.onmousedown=e=>e.preventDefault();
    b.onclick=()=>{menu.hidden=true;fn(b);};
    container.append(b);return b;
  }
  function popup(anchor,labels,fn,colors=[]){
    menu.replaceChildren();
    labels.forEach((label,i)=>{
      const b=button(menu,label,()=>fn(i));
      if(colors[i])b.style.setProperty('--chip',colors[i]);
    });
    menu.hidden=false;
    const r=anchor.getBoundingClientRect();
    menu.style.left=Math.max(6,Math.min(r.left,innerWidth-menu.offsetWidth-8))+'px';
    menu.style.top=(r.bottom+menu.offsetHeight<innerHeight?r.bottom+4:Math.max(4,r.top-menu.offsetHeight-4))+'px';
  }
  document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))menu.hidden=true;});
  window.addEventListener('resize',()=>menu.hidden=true);
  document.addEventListener('keydown',e=>{
    if(menu.hidden || !host.getClientRects().length)return;
    if(e.key==='Escape')menu.hidden=true;
    if(['ArrowDown','ArrowUp','Enter'].includes(e.key)){
      e.preventDefault();
      const items=[...menu.children], i=items.indexOf(document.activeElement);
      if(e.key==='Enter')items[Math.max(0,i)].click();
      else items[(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();
    }
  });
  function cmd(name,arg){
    restore();
    if(!body.contains(selection().anchorNode))return;
    document.execCommand('styleWithCSS',false,true);
    document.execCommand(name,false,arg);
    remember();change();
  }
  function make(html){
    const t=document.createElement('template');t.innerHTML=html;
    return t.content.firstElementChild;
  }
  function insert(html,target=current,replace=false){
    const block=make(html);
    tools.style.display='none';
    if(!body.contains(target))target=body.lastElementChild;
    if(replace || (target.matches('p,div:not([class])') && !target.textContent.trim() && !target.querySelector('img,input,hr')))target.replaceWith(block);
    else target.after(block);
    hydrate(block);
    if(block.matches('hr,.pn-photo')){
      const p=make(blank);block.after(p);hydrate(p);
      focus(block.matches('hr')?p:block);
    } else focus(block);
    change();return block;
  }
  function format(tag){
    const b=current||body.lastElementChild;
    if(!b.matches('p,h1,h2,h3,blockquote,ul,ol,div:not([class])'))return insert('<'+tag+'><br></'+tag+'>');
    tools.style.display='none';
    const el=document.createElement(tag);
    el.style.textAlign=b.style.textAlign;
    el.innerHTML=b.matches('ul,ol')?[...b.children].map(li=>li.innerHTML).join('<br>'):b.innerHTML;
    if(tag==='ul'||tag==='ol')el.innerHTML=b.matches('ul,ol')?b.innerHTML:'<li>'+el.innerHTML+'</li>';
    b.replaceWith(el);hydrate(el);focus(el.querySelector('li')||el,true);change();
  }
  function callout(i){
    insert('<aside class="pn-call" data-tone="'+i+'"><span class="pn-icon">'+calls[i].split(' ')[0]+'</span><div class="pn-text"><br></div></aside>');
  }
  const rule=i=>insert('<hr class="pn-line pn-line'+i+'">');
  const quote=()=>format('blockquote');
  const fold=()=>insert('<details open class="pn-toggle"><summary>展开剧透</summary><div class="pn-text"><br></div></details>');
  const cols=()=>insert('<div class="pn-cols"><div class="pn-text"><br></div><div class="pn-text"><br></div></div>');
  function check(){
    const b=current||body.lastElementChild;
    const text=b.matches('p,h1,h2,h3,blockquote')?b.innerHTML:null;
    insert('<div class="pn-check"><input type="checkbox" disabled><div class="pn-text">'+(text||'<br>')+'</div></div>',b,text!==null);
  }
  function tags(){
    restore();
    const parts=selection().toString().split('/').map(x=>x.trim()).filter(Boolean);
    if(!parts.length){status.textContent='请先选中标签文字';return;}
    const tags=parts.map(s=>{const tag=make('<span class="pn-tag"></span>');tag.textContent=s;return tag.outerHTML;});
    cmd('insertHTML',tags.join(' ')+'&nbsp;');
  }
  // Freeze the caret before the native file picker or URL prompt takes focus.
  function photoPosition(){
    remember();
    const block=current || body.firstElementChild;
    const range=savedRange && block.contains(savedRange.startContainer)
      ? savedRange.cloneRange() : null;
    range?.collapse(true);
    return {block,range,epoch:generation};
  }
  function photo(src,{block,range,epoch}){
    if(epoch!==generation)return;
    if(block.parentNode!==body || (range && !block.contains(range.startContainer))){
      status.textContent='插入位置已变化，请重新选择位置';
      return;
    }
    const figure=make('<figure class="pn-photo" data-size="100" data-center="true"><img alt=""><figcaption></figcaption></figure>');
    figure.firstChild.src=src;
    const plain=block.matches('p,h1,h2,h3,blockquote,div:not([class])');
    if(plain && !block.textContent && !block.querySelector('img,hr,input,video') && block.querySelectorAll('br').length<=1){
      block.replaceWith(figure);
    } else if(plain && range){
      const left=document.createRange(),right=document.createRange();
      left.selectNodeContents(block);right.selectNodeContents(block);
      left.setEnd(range.startContainer,range.startOffset);
      right.setStart(range.startContainer,range.startOffset);
      const hasContent=r=>r.toString().length || r.cloneContents().querySelector('img,br,hr,video,input');
      if(!hasContent(left))block.before(figure);
      else if(!hasContent(right))block.after(figure);
      else {
        const tail=block.cloneNode(false);
        tail.removeAttribute('id');
        tail.append(right.extractContents());
        block.after(figure,tail);
      }
    } else block.after(figure);
    hydrate(figure);
    if(!figure.nextElementSibling){
      const next=make(blank);figure.after(next);hydrate(next);
    }
    tools.style.display='none';
    figure.querySelector('img').onload=()=>{
      if(current===figure)figure.scrollIntoView({block:'nearest'});
    };
    focus(figure);change();return figure;
  }
  function upload(f,b){
    if(!f)return;
    if(!/^image\/(jpeg|png|gif|webp|avif)$/.test(f.type))return alert('请使用 PNG、JPEG、GIF、WebP 或 AVIF 图片');
    const epoch=generation, reader=new FileReader();
    reader.onload=()=>{if(epoch===generation)photo(reader.result,b);};
    reader.onerror=()=>alert('图片读取失败');
    reader.readAsDataURL(f);
  }
  function pictures(anchor){
    const b=photoPosition();
    popup(anchor,['本地图片','图片网址'],i=>{
      if(!i){file.value='';file.onchange=()=>upload(file.files[0],b);file.click();return;}
      const url=prompt('输入图片网址（https://…）')?.trim();
      if(!url)return;
      if(!/^https?:\/\//i.test(url))return alert('请使用 HTTP 或 HTTPS 网址');
      photo(url,b);
    });
  }
  function slash(b){
    const options={'小标题 H2':()=>format('h2'),'提示框 ›':()=>popup(b,calls,callout),'引用':quote,'折叠剧透':fold,'图片 ›':()=>pictures(b),'分割线 ›':()=>popup(b,rules,rule),'双栏对比':cols,'待办':check};
    popup(b,Object.keys(options),i=>{
      current=b;b.innerHTML='<br>';focus(b);
      Object.values(options)[i]();change();
    });
  }
  const add=(label,fn,title)=>button(bar,label,fn,title);
  for(const [label,name,title] of [['𝐁','bold','加粗'],['𝐼','italic','斜体'],['U̲','underline','下划线'],['S̶','strikeThrough','删除线'],['T×','removeFormat','清除格式']])add(label,()=>cmd(name),title);
  add('字色 ▾',b=>popup(b,['墨黑','茶褐','暗红','墨绿','雾蓝','灰棕'],i=>cmd('foreColor',inks[i]),inks));
  add('高亮 ▾',b=>popup(b,['羊皮纸米','淡琥珀','干枯玫瑰','淡豆绿','灰雾蓝','浅烟灰'],i=>cmd('hiliteColor',tints[i]),tints));
  add('Tag',tags,'按 / 拆分为标签');
  add('正文 ▾',b=>popup(b,['正文','H1','H2','H3'],i=>format(['p','h1','h2','h3'][i])));
  for(const [title,align] of [['左对齐','left'],['居中','center']])add(title,()=>{if(current){current.style.textAlign=align;change();}});
  add('• 列表',()=>format('ul'));add('1. 列表',()=>format('ol'));add('☐ 待办',check);
  add('分割 ▾',b=>popup(b,rules,rule));add('图片 ▾',pictures);
  add('提示 ▾',b=>popup(b,calls,callout));add('引用',quote);add('折叠',fold);add('双栏',cols);
  add('↶',()=>undo(-1),'撤销');add('↷',()=>undo(1),'重做');
  body.addEventListener('paste',e=>{
    e.preventDefault();remember();
    const img=[...e.clipboardData.files].find(f=>f.type.startsWith('image/'));
    if(img)return upload(img,photoPosition());
    cmd('insertText',e.clipboardData.getData('text/plain'));
  });
  body.addEventListener('input',e=>{
    remember();
    if(e.isComposing)return;
    const b=top(e.target);
    if(b?.matches('p,div:not([class])')){
      const s=b.textContent.replace(/\u00a0/g,' ');
      if(s==='/')slash(b);
      else {
        menu.hidden=true;
        const tag={'# ':'h1','## ':'h2','### ':'h3','> ':'blockquote','- ':'ul'}[s];
        if(typeof tag==='string'||s==='---'){
          current=b;b.innerHTML='<br>';
          return s==='---'?rule(0):format(tag);
        }
      }
    }
    change(true);
  });
  body.addEventListener('compositionend',()=>change(true));
  body.addEventListener('keydown',e=>{
    if(e.isComposing)return;
    const b=top(e.target);if(!b)return;
    if((e.ctrlKey||e.metaKey)&&/^[zy]$/i.test(e.key)){
      e.preventDefault();undo(e.shiftKey||e.key.toLowerCase()==='y'?1:-1);return;
    }
    if(!menu.hidden && ['Enter','ArrowDown','ArrowUp'].includes(e.key))return;
    if(e.key==='Backspace' && !b.textContent && b.matches('p,h1,h2,h3,blockquote') && b.previousElementSibling){
      e.preventDefault();const prev=b.previousElementSibling;b.remove();focus(prev,true);change();return;
    }
    if(e.key!=='Enter'||e.shiftKey)return;
    if(!e.ctrlKey && b.matches('ul,ol') && b.lastElementChild?.textContent)return;
    if(!e.ctrlKey && e.target.matches('.pn-cols .pn-text,.pn-call .pn-text,.pn-toggle .pn-text'))return;
    e.preventDefault();
    if(e.target.matches('summary')&&!e.ctrlKey){b.open=true;focus(b.lastElementChild);return;}
    const next=make(blank);
    if(!e.ctrlKey && b.matches('p,h1,h2,h3,blockquote')){
      const r=selection().getRangeAt(0);r.deleteContents();
      r.setEnd(b,b.childNodes.length);
      next.replaceChildren(r.extractContents());
      if(!next.innerHTML)next.innerHTML='<br>';
      if(!b.innerHTML)b.innerHTML='<br>';
    }
    if(b.matches('ul,ol')&&!b.lastElementChild?.textContent)b.lastElementChild?.remove();
    if(b.matches('ul,ol')&&!b.children.length)b.replaceWith(next);else b.after(next);
    hydrate(next);focus(next);change();
  });
  // Margins between old screenshot blocks are valid insertion points too.
  function focusGap(y){
    const next=[...body.children].find(el=>{
      const rect=el.getBoundingClientRect();
      return y<rect.top+rect.height/2;
    });
    const prev=next?next.previousElementSibling:body.lastElementChild;
    const empty=[prev,next].find(el=>el?.matches('p') && !el.textContent && !el.querySelector('img,video'));
    if(empty)return focus(empty);
    const p=make(blank);
    if(next)next.before(p);else body.append(p);
    hydrate(p);focus(p);change();
  }
  room.addEventListener('click',e=>{
    if(e.target===room)focusGap(e.clientY);
  });
  body.addEventListener('click',e=>{
    const el=e.target,b=top(el);
    if(!b){focusGap(e.clientY);return;}
    if(el.matches('a,img'))e.preventDefault();
    if(el.matches('summary') && e.clientX < el.getBoundingClientRect().left + 22){
      e.preventDefault();b.open=!b.open;change();
    }else if(el.matches('.pn-icon')){
      popup(el,[...calls,'自选 Emoji'],i=>{
        if(i===4)el.textContent=prompt('输入图标',el.textContent)||el.textContent;
        else {b.dataset.tone=i;el.textContent=calls[i].split(' ')[0];}
        change();
      });
    }else if(el.matches('img')){
      selection().removeAllRanges();savedRange=null;current=b;
      const figure=el.closest('.pn-photo')||el;
      popup(el,['50%','75%','100%','居中 / 靠左'],i=>{
        if(i<3)figure.dataset.size=[50,75,100][i];
        else figure.dataset.center=String(figure.dataset.center!=='true');
        change();
      });
    }
  });
  body.addEventListener('toggle',()=>change(),true);
  body.addEventListener('pointerdown',e=>{
    const b=top(e.target);
    if(b?.matches('.pn-check') && e.clientX<b.firstElementChild.getBoundingClientRect().right+5){
      e.preventDefault();b.firstElementChild.toggleAttribute('checked');change();
    }
  });
  function show(b){
    if(!b)return;
    hover=b;tools.style.display='flex';
    tools.style.top=(b.getBoundingClientRect().top-room.getBoundingClientRect().top+room.scrollTop)+'px';
  }
  body.onpointermove=e=>{
    if(dragging)return;
    const block=top(e.target) || [...body.children].find(item=>{
      const r=item.getBoundingClientRect();
      return e.clientY>=r.top-8 && e.clientY<=r.bottom+8;
    });
    show(block);
  };
  room.onmouseleave=()=>{if(!dragging)tools.style.display='none';};
  tools.children[1].onclick=()=>{
    const clone=hover.cloneNode(true);hover.after(clone);focus(clone);show(clone);change();
  };
  tools.children[2].onclick=()=>{
    hover.remove();tools.style.display='none';
    if(!body.children.length)render(blank);
    focus(body.lastElementChild,true);change();
  };
  tools.firstChild.ondragstart=e=>{
    dragging=hover;e.dataTransfer.setData('text/plain','');e.dataTransfer.effectAllowed='move';
  };
  function clearDrop(){delete body.dataset.drag;body.querySelectorAll('[data-drop]').forEach(n=>delete n.dataset.drop);}
  tools.firstChild.ondragend=()=>{clearDrop();dragging=null;};
  body.ondragover=e=>{
    e.preventDefault();clearDrop();
    const b=top(e.target);
    if(!dragging||!b||b===dragging)return;
    const r=b.getBoundingClientRect();b.dataset.drop=e.clientY<r.top+r.height/2?'before':'after';
  };
  body.ondrop=e=>{
    e.preventDefault();
    const b=body.querySelector('[data-drop]');
    if(b&&dragging){b[b.dataset.drop](dragging);show(dragging);}
    clearDrop();dragging=null;change();
  };
  async function compressed(f){
    if(!/^image\/(jpeg|png|gif|webp|avif)$/.test(f.type))throw Error('图片格式不支持')
    const raw=await new Promise((resolve,reject)=>{
      const reader=new FileReader()
      reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(f)
    })
    if(f.type==='image/gif')return raw
    const img=new Image();img.src=raw;await img.decode()
    const canvas=document.createElement('canvas')
    const scale=Math.min(1,1920/Math.max(img.width,img.height))
    canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale))
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
    const src=canvas.toDataURL('image/webp',.84)
    return src.length<raw.length?src:raw
  }
  const photos=()=>[...body.querySelectorAll('img')]
  const photoBlock=img=>img.closest('figure')||img
  function movePhoto(i,j){
    const items=photos().map(photoBlock)
    if(!items[i]||!items[j]||i===j)return
    items[j][i<j?'after':'before'](items[i]);change()
  }
  function deletePhoto(img){
    photoBlock(img).remove()
    if(!body.children.length)render(blank)
    change()
  }
  async function replacePhoto(img,f){
    const src=await compressed(f)
    if(!body.contains(img))return
    const link=img.closest('a')
    if(link&&link.href===img.src){delete link.dataset.pnOriginal;link.href=src}
    delete img.dataset.pnOriginal;img.src=src;change()
  }
  async function addPhotos(files){
    let point=photoPosition()
    for(const f of files){
      const src=await compressed(f)
      if(generation!==point.epoch)return
      const figure=photo(src,point)
      if(!figure)return
      point={block:figure,range:null,epoch:generation}
    }
  }
  if(!profile) open('new');
  function template(title){
    const head=make('<h2></h2>');head.textContent=title
    const para=make(blank)
    body.append(head,para);hydrate(head);hydrate(para);focus(para);change()
  }
  return {template,fold,restoreVersion(html){
    const t=document.createElement('template');t.innerHTML=html.trim();
    render(t.content.firstElementChild?.matches('.pn')?t.content.firstElementChild.innerHTML:html);change();
  },photos,movePhoto,deletePhoto,replacePhoto,addPhotos,open,value,saved,restore(html){render(html);change();},snapshot:serialize,reset(){saved();open('new');}};
}
