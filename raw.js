const sharp=require('sharp'),fs=require('fs');const {make}=require('./api/_pcutcore.js');
(async()=>{fs.mkdirSync('raw',{recursive:true});const L=JSON.parse(fs.readFileSync('raw.json'));const log=[];
for(const [id,u] of L){try{const r=await fetch(u,{headers:{'user-agent':'Mozilla/5.0'},signal:AbortSignal.timeout(25000)});if(!r.ok){log.push([id,'http '+r.status]);continue}
const b=Buffer.from(await r.arrayBuffer());const m=await sharp(b).metadata();const k=await make(u);
await sharp(b).rotate().resize(1200,1200,{fit:'inside',withoutEnlargement:true}).webp({quality:92,alphaQuality:100}).toFile('raw/'+id+'.webp');log.push([id,k.why||'ok',m.width,m.height,m.hasAlpha])}catch(e){log.push([id,'err '+e.message])}}
fs.writeFileSync('raw/log.json',JSON.stringify(log))})();
