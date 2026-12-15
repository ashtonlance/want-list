import fs from 'node:fs';
// Read only the public catalog, never the user's collection or uploads.
const cat = JSON.parse(fs.readFileSync(new URL('../catalog.json', import.meta.url), 'utf8'));
const sampled = process.env.IMAGE_AUDIT_SAMPLE === '1';
const cards = sampled ? cat.cards.filter((r, i) => (r[5] === 0 && i % 13 === 0) || i % 127 === 0) : cat.cards;
const rows = [...new Set(cards.map(r => r[0]))];
const log = process.argv[2] ?? '/tmp/poke-audit.ndjson';
const seen = new Set(fs.existsSync(log) ? fs.readFileSync(log,'utf8').trim().split('\n').filter(Boolean).map(x => JSON.parse(x)).filter(([, results]) => !results.at(-1).startsWith('unknown:')).map(([pid]) => pid) : []);
const urls = ['_400w.jpg', '_in_1000x1000.jpg', '_200w.jpg', '.jpg'];
let i=0, done=0, missing=0, fallback=0, unknown=0;
async function check(pid, suffix) {
  for(let k=0;k<2;k++){
    try {
      const r=await fetch('https://tcgplayer-cdn.tcgplayer.com/product/'+pid+suffix,{method:'HEAD',signal:AbortSignal.timeout(9000)});
      if(r.ok && /^image\//.test(r.headers.get('content-type')??''))return 'image';
      if([403,404,410].includes(r.status))return String(r.status);
      if(k===1)return 'unknown:'+r.status;
    }catch(e){if(k===1)return 'unknown:'+e.name}
    await new Promise(r=>setTimeout(r,300));
  }
}
async function worker() {
  while(i<rows.length){
    const pid=rows[i++]; if(seen.has(pid))continue;
    const results=[];
    for(const suffix of urls){
      const s=await check(pid,suffix);results.push(s);
      if(s==='image'||s.startsWith('unknown:'))break;
    }
    if(results.at(-1).startsWith('unknown:'))unknown++;
    else if(results.at(-1)!=='image')missing++;
    else if(results.length>1)fallback++;
    fs.appendFileSync(log,JSON.stringify([pid,results])+'\n');
    done++; if(done%100===0)console.log({done,missing,fallback,unknown,time:new Date().toISOString()});
  }
}
await Promise.all(Array.from({length:12},worker));
console.log({catalog:rows.length,done,missing,fallback,unknown});
