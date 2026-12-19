import {summarize} from '../studio-index.js'
import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
const read=path=>execFileSync('git',['show',(process.argv[2]||'HEAD')+':'+path],{encoding:'utf8',maxBuffer:32000000})
const works=JSON.parse(read('works-data.js').match(/=\s*(\[[\s\S]*\]);/)[1])
const index=Object.fromEntries(works.map(({id})=>[id,summarize(read('works/'+id+'.html'))]))
writeFileSync('studio-index.json',JSON.stringify(index,null,2))
console.log(works.length,Object.values(index).filter(x=>x.hasNotes).length)
