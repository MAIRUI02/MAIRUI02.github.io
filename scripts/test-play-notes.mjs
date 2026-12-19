import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const test=fs.mkdtempSync('./notes-test-');
for(const f of ['admin-service.js','studio-editor-service.js','repo-html.js'])fs.copyFileSync(f,test+'/'+f);
fs.mkdirSync(test+'/works');
for(const f of ['index.html','works.html','celebrity.html'])fs.writeFileSync(test+'/'+f,'<html><body></body></html>');
const a=await import('../'+test+'/admin-service.js'),b=await import('../'+test+'/studio-editor-service.js');
const html='<div class="pn" data-version="1"><h1>这是标题</h1><aside class="pn-call" data-tone="2"><span style="color:#526e85">字色</span></aside><details open=""><summary>折叠</summary>内容</details><input type="checkbox" checked="" disabled=""><figure data-size="75"><img src="data:image/png;base64,YQ=="><figcaption>图</figcaption></figure><span class="pn-tag">强强</span><img src="../assets/test.jpg"></div>';
try{
 const r=a.createNewWork({name:'Test',repoHtml:html,tags:['test'],playStatus:'在读'});
 const id=r.work.id;
 assert.equal(b.readEditableWork(id).repoHtml,html);
 const edited=html.replace('这是标题','第二稿');
 assert.ok(b.editExistingWork(id,{repoHtml:edited}).success);
 assert.equal(b.readEditableWork(id).repoHtml,edited);
 assert.ok(b.editExistingWork(id,{playTime:'10h'}).success);
 assert.equal(b.readEditableWork(id).repoHtml,edited);
 assert.equal(b.readEditableWork(id).playTime,'10h');
 const old=a.createNewWork({name:'Legacy',repoContent:'旧版正文'});
 assert.match(b.readEditableWork(old.work.id).repoHtml,/旧版正文/);
 const {safeRepo}=await import('../'+test+'/repo-html.js');
 assert.doesNotMatch(safeRepo('<img onerror="bad()" src="data:text/html,abc"><script>bad()</script>'),/bad|data:text/);
 console.log('PASS: create, edit, metadata-only update, legacy text and sanitization');
}finally{fs.rmSync(test,{recursive:true})}

