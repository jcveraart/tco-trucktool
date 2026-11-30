const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),cp=require('node:child_process');
const ROOT=path.join(__dirname,'..'),site='https://stekkerofdiesel.nl',source=fs.readFileSync(path.join(ROOT,'_src/index.html'),'utf8'),routes=JSON.parse(source.match(/<script type="application\/json" id="seo">([\s\S]*?)<\/script>/)[1]).routes;
const file=p=>path.join(ROOT,p,'index.html'),read=p=>fs.readFileSync(file(p),'utf8');
const attr=(h,tag,a)=>h.match(new RegExp('<'+tag+'[^>]*'+a+'="([^"]+)"'))?.[1];
test('every language route has static localized metadata, a self-canonical and reciprocal alternates',()=>{
 const titles=new Set();for(const r of Object.values(routes))for(const l of ['nl','en']){const p=l==='en'?r.enPath:r.path,h=read(p),c=l==='en'?r.en:r;
 assert.match(h,new RegExp('<html lang="'+l+'"'));assert.ok(h.includes('<title>'+c.title.replace(/&/g,'&amp;')+'</title>'),p);assert.ok(h.includes('<link rel="canonical" href="'+site+p+'">'),p);
 for(const x of ['nl','en','x-default'])assert.ok(h.includes('hreflang="'+x+'" href="'+site+(x==='en'?r.enPath:r.path)+'"'),p+' alternate '+x);
 assert.ok(h.includes('<meta name="twitter:image" content="'+site+'/og.png">'),p+' twitter:image');// Google toont de sitenaam apart; het merk valt weg als de titel anders wordt afgekapt.
 assert.ok(c.title.includes('| Stekker of Diesel')||c.title.length>=40||p==='/privacy/'||p==='/en/privacy/','Title zonder merk: '+p+' '+c.title);
 assert.ok(!titles.has(c.title),'Duplicate title '+c.title);titles.add(c.title);
 const data=JSON.parse(h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);const page=data['@graph'].find(x=>x['@id']===site+p);assert.ok(page);assert.equal(page.inLanguage,l==='nl'?'nl-NL':'en');
 assert.ok(h.includes('href="'+r.path+'" data-lang="nl"'));assert.ok(h.includes('href="'+r.enPath+'" data-lang="en"'));
 }});
const modelGroups=(()=>{const models=JSON.parse(source.match(/const MODELS=(\[[\s\S]*?\]);/)[1]),slug=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''),G=new Map();for(const m of models){m.id=slug(m.b+' '+m.m);const k=m.fam?slug(m.c+' '+m.b+' '+m.fam):m.id;if(!G.has(k))G.set(k,[]);G.get(k).push(m)}return[...G.values()].map(vs=>({vs,top:vs[0],slug:vs[0].fam?slug(vs[0].b+' '+vs[0].fam):vs[0].id}))})();
const zones=[...source.match(/const ZES=\[([\s\S]*?)\]\];/)[1].matchAll(/\[(['"])(.+?)\1,\d/g)].map(m=>m[2].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''));
test('sitemap contains exactly the indexable canonical routes and all language pairs',()=>{
 const sm=fs.readFileSync(path.join(ROOT,'sitemap.xml'),'utf8'),urls=[...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);assert.equal(urls.length,Object.values(routes).filter(r=>!r.noindex).length*2+modelGroups.length*2+zones.length*2);
 assert.ok(zones.length>=25&&zones.every(z=>urls.includes(site+'/zero-emissiezone/'+z+'/')&&urls.includes(site+'/en/zero-emission-zone/'+z+'/')),'zero-emissiezone per gemeente');
 for(const g of modelGroups)for(const p of [routes['modellen/'+g.top.c].path+g.slug+'/',routes['modellen/'+g.top.c].enPath+g.slug+'/'])assert.ok(urls.includes(site+p),'sitemap mist voertuig '+p);assert.equal(new Set(urls).size,urls.length);assert.match(sm,/xmlns:xhtml="http:\/\/www.w3.org\/1999\/xhtml"/);
 for(const r of Object.values(routes))for(const p of [r.path,r.enPath]){assert.equal(urls.includes(site+p),!r.noindex);if(r.noindex)assert.match(read(p),/name="robots" content="noindex,follow"/);}assert.doesNotMatch(sm,/\?s=|\?lang=|#/);
});
test('category pages contain the actual model cards before JavaScript and matching structured data',()=>{
 for(const r of Object.values(routes).filter(r=>r.category))for(const l of ['nl','en']){const p=l==='en'?r.enPath:r.path,h=read(p),visible=h.match(/<section class="page" data-page="modellen">([\s\S]*?)\n<\/section>/)[1],n=(visible.match(/<article class="mc/g)||[]).length;assert.ok(n>=8,p);const json=JSON.parse(h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);assert.equal(json['@graph'].find(x=>x['@type']==='CollectionPage').mainEntity.numberOfItems,n);assert.ok(visible.includes(l==='en'?r.en.name:r.name));assert.ok(visible.includes(l==='en'?r.en.advice:r.advice),p+' initial advice');}
});
test('every vehicle family has its own indexable page linked from the category cards',()=>{
 assert.ok(modelGroups.length>=60);
 for(const g of modelGroups)for(const l of ['nl','en']){const route=routes['modellen/'+g.top.c],p=(l==='en'?route.enPath:route.path)+g.slug+'/',h=read(p),name=g.top.b+' '+(g.top.fam||g.top.m),shown=l==='en'?name.replace(/\b([RSLP])-serie elektrisch\b/g,'$1-series Electric').replace(/nieuwe generatie/g,'next generation').replace('(Europa)','(Europe)'):name;
  assert.ok(h.includes('<link rel="canonical" href="'+site+p+'">'),p);
  assert.ok(h.includes('>'+shown+'</h1>'),p+' h1');
  assert.match(h,/class="vwrap"><table class="vspec"/,p+' specificaties in scrollbare tabel');
  assert.ok(h.includes(g.top.s[1]),p+' bron');
  const json=JSON.parse(h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);assert.ok(json['@graph'].some(x=>x['@type']==='Thing'&&x.name===name),p+' model-schema (geen Product)');}
 const cat=read(routes['modellen/bestel'].path);for(const g of modelGroups.filter(g=>g.top.c==='bestel'))assert.ok(cat.includes('href="'+routes['modellen/bestel'].path+g.slug+'/"'),'kaart linkt niet naar '+g.slug);
});
test('first paint contains the homepage, local fonts and no unused advertising download',()=>{
 const explainer=read('/en/').match(/<div class="wrap home uv"[\s\S]*?<div class="wrap">/)[0];
 assert.match(explainer,/What Stekker of Diesel does/);assert.match(explainer,/Free, no account and no sales pitch/);assert.match(explainer,/Is an electric truck cheaper than a diesel/);assert.match(explainer,/href="\/en\/switching-guide\/zero-emission-zones\/"/);assert.doesNotMatch(explainer,/Wie een trekker|Gratis, zonder|Wat er verandert|Bij gemiddeld gebruik|Voor trekkers|Dat hangt af/);
 assert.match(source,/<html[^>]*class="fresh"/);assert.match(source,/<div class="home" id="home"><div class="wrap hA">/);assert.match(read("/en/"),/Diesel or electric: what will your commercial vehicle cost/);assert.doesNotMatch(source,/<(?:link|script)[^>]*(?:fonts\.googleapis\.com|fonts\.gstatic\.com|pagead2\.googlesyndication\.com)/);
 for(const m of source.matchAll(/url\((\/assets\/fonts\/[^)]+)\)/g))assert.ok(fs.existsSync(path.join(ROOT,m[1])),m[1]);
});
test('all executable scripts compile on both language entry points',()=>{
 for(const p of ['/','/en/','/modellen/bestelbussen/','/en/models/vans/'])for(const m of read(p).matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)){if(/type="application\//.test(m[1]))continue;assert.doesNotThrow(()=>new vm.Script(m[2]),p);}
});
test('glossary explains jargon, is linked from the guide index and old terms are gone',()=>{
 const r=routes['gids/begrippen'];assert.ok(r,'begrippen route ontbreekt');assert.equal(r.path,'/overstapgids/begrippen/');assert.equal(r.enPath,'/en/switching-guide/glossary/');
 const h=read(r.path);for(const t of ['WLTP','MCS','AanZET','SPRILA','restwaarde','laadvermogen'])assert.ok(h.includes(t),'begrip ontbreekt: '+t);
 assert.ok(read('/overstapgids/').includes('href="/overstapgids/begrippen/"'),'gidsindex linkt niet naar begrippen');
 assert.doesNotMatch(source,/card\('Break-even|modellen gekozen|aria-label="Zoek een model"|"excl\. BTW"/);
 assert.match(source,/card\('Elektrisch goedkoper vanaf'/);
});
test('a rebuild preserves dates and produces identical sitemap and canonical entry files',()=>{
 const paths=['sitemap.xml','index.html','en/index.html','modellen/bestelbussen/index.html'],before=paths.map(p=>fs.readFileSync(path.join(ROOT,p),'utf8'));cp.execFileSync(process.execPath,[path.join(ROOT,'scripts/seo.mjs')],{env:{...process.env,SOD_BUILD_DATE:'2099-01-01'}});paths.forEach((p,i)=>assert.equal(fs.readFileSync(path.join(ROOT,p),'utf8'),before[i],p));
});
test('vehicle and zone pages link onwards: energy costs, similar models, nearby zones and the cheapest-vans list',()=>{
 for(const g of modelGroups){const route=routes['modellen/'+g.top.c],h=read(route.path+g.slug+'/');assert.match(h,/<h2 class="vh2">Energiekosten per 100 km<\/h2>/,g.slug);const sim=h.match(/<h2 class="vh2">Vergelijkbare [\s\S]*?<\/table>/);assert.ok(sim&&(sim[0].match(new RegExp('href="'+route.path+'[a-z0-9-]+/"','g'))||[]).length>=3,g.slug+' vergelijkbare modellen');}
 for(const z of zones){const h=read('/zero-emissiezone/'+z+'/'),n=(h.match(/<th><a href="\/zero-emissiezone\/[a-z0-9-]+\/">/g)||[]).length;assert.equal(n,6,z);assert.ok(!h.includes('<th><a href="/zero-emissiezone/'+z+'/">'),z+' linkt naar zichzelf');assert.ok(h.includes('href="/modellen/bestelbussen/"'),z);}
 const r=routes['modellen/bestel-goedkoopste'],h=read(r.path),prices=[...h.match(/<section class="page" data-page="modellen">([\s\S]*?)\n<\/section>/)[1].matchAll(/<article class="mc[\s\S]*?<\/article>/g)].map(a=>a[0].match(/€\s?([\d.]+)/)).filter(Boolean).map(m=>+m[1].replace(/\./g,''));
 assert.ok(prices.length>=8);assert.ok(prices[0]<=prices[prices.length-1],'goedkoopste eerst');assert.ok(read(routes['modellen/bestel'].path).includes('href="'+r.path+'"'));
 assert.doesNotMatch(read('/en/'),/One overzicht|Vul One geldig/);
});
