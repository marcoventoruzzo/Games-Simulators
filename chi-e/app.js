'use strict';
const $=id=>document.getElementById(id);
const levels=['Elementare · fino a 12 anni','Liceo · 12–20 anni','PhD · difficile','Professorone · difficilissimo'];
const cats={storia:'Personaggi storici',scienza:'Scienziati',arte:'Pittori e artisti',letteratura:'Scrittori e poeti',musica:'Musica e spettacolo'};
const eras={antica:'Fino al 1400',moderna:'1400–1850',contemporanea:'Dal 1850 a oggi'};
let players=[1,1,3,4].map((level,i)=>({name:'Giocatore '+(i+1),level,score:0}));
let people=[],seen=new Set(),blocked=new Set(),turn=0,round=0,phase='boot',question=null,py=null;
let dynamicTried=new Map(), cohorts=[], optionHistory=[];
const spin=$('spin'), feedback=$('feedback'), frame=$('frame'), canvas=$('canvas'), answers=$('answers');
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const nameKey=name=>name.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
function parseCohorts(text){
 return text.trim().split(/\r?\n/).flatMap(row=>{
  const [category,era,gender,year,cohort,names]=row.split('|');
  return names.split(';').map(name=>({name:name.trim(),category,era,gender,year:Number(year),cohort}));
 });
}
function compatible(c,p){return c.gender===p.gender&&c.category===p.category&&c.era===p.era}
function selectOptions(p){
 const c=p.correct, counts=new Map(), recent=new Map(), pool=new Map();
 if(!['M','F'].includes(c.gender))throw Error('Metadati insufficienti');
 const levels=new Map(p.people.map(x=>[nameKey(x.name),x.level]));
 [...(p.history||[])].reverse().forEach((names,age)=>names.forEach(name=>{
  const k=nameKey(name);counts.set(k,(counts.get(k)||0)+1);recent.set(k,(recent.get(k)||0)+Math.max(0,18-3*age));
 }));
 for(const x of [...p.cohorts,...p.people]){const k=nameKey(x.name);if(k!==nameKey(c.name)&&compatible(c,x)&&!pool.has(k))pool.set(k,x)}
 const close=[...pool.values()].filter(x=>x.cohort===c.cohort);
 const eligible=close.length>=6?close:[...pool.values()];
 if(eligible.length<3)throw Error('Alternative compatibili insufficienti');
 const score=x=>{const k=nameKey(x.name);return (x.cohort===c.cohort?0:16)+Math.min(Math.abs(x.year-c.year)/22,30)+Math.min((counts.get(k)||0)*4,32)+(recent.get(k)||0)+2*Math.abs((levels.get(k)??(c.level<=2?2:3))-c.level)+Math.random()*6};
 const names=eligible.map(x=>[score(x),x.name]).sort((a,b)=>a[0]-b[0]).slice(0,3).map(x=>x[1]);
 return shuffle([c.name,...names]);
}
function fallback(action,p){
 if(action==='parse')return p.text.trim().split('\n').flatMap(row=>{const [category,era,...groups]=row.split('|');return groups.flatMap((g,i)=>g.split(';').map(name=>({name:name.trim(),title:name.trim(),category,era,level:i+1})).filter(x=>x.name))});
 if(action==='candidates')return shuffle(p.people.filter(x=>!p.seen.includes(x.name)&&!p.blocked.includes(x.name)&&(p.category==='all'||x.category===p.category)&&(p.era==='all'||x.era===p.era)&&x.level===p.level));
 if(action==='options')return selectOptions(p);
}
function engine(action,p){
 if(py){try{py.globals.set('action_arg',action);py.globals.set('payload_arg',JSON.stringify(p));return JSON.parse(py.runPython('dispatch(action_arg, payload_arg)'))}catch(e){console.warn('Motore Python, fallback',e)}}
 return fallback(action,p);
}
async function json(url,ms=6000){const controller=new AbortController();const t=setTimeout(()=>controller.abort(),ms);try{let r=await fetch(url,{signal:controller.signal});if(!r.ok)throw Error('HTTP '+r.status);return await r.json()}finally{clearTimeout(t)}}
function wikiUrl(lang,params){return 'https://'+lang+'.wikipedia.org/w/api.php?'+new URLSearchParams({action:'query',format:'json',formatversion:'2',origin:'*',...params})}
async function wikiPortrait(person){
 if(person.image)return person;
 let langs=person.lang?[person.lang]:['it','en'];
 for(const lang of langs){
  try{
   const d=await json(wikiUrl(lang,{titles:person.title,redirects:'1',prop:'pageimages|pageprops|info|extracts',inprop:'url',piprop:'thumbnail|name',pithumbsize:'500',pilicense:'free',exintro:'1',explaintext:'1',exsentences:'2'}),4500);
   const p=d.query?.pages?.[0];
   if(!p||p.missing||p.pageprops?.disambiguation!==undefined||!p.thumbnail?.source)continue;
   if(/\.(svg|gif)(\/|$)/i.test(p.pageimage||''))continue;
   return {...person,image:p.thumbnail.source,article:p.fullurl||'https://'+lang+'.wikipedia.org/wiki/'+encodeURIComponent(p.title.replaceAll(' ','_')),file:p.pageimage,description:lang==='it'?(p.extract||''):''};
  }catch(e){console.debug('Wikipedia non disponibile',lang)}
 }
 return null;
}
function preload(url){return new Promise(resolve=>{let im=new Image(),done=false;im.referrerPolicy='no-referrer';const finish=v=>{if(done)return;done=true;clearTimeout(t);im.onload=im.onerror=null;resolve(v)};const t=setTimeout(()=>finish(false),6500);im.onload=()=>finish(im.naturalWidth>0);im.onerror=()=>finish(false);im.src=url;})}
const occupations={storia:['Q82955','Q116','Q47064'],scienza:['Q901','Q169470','Q170790','Q593644'],arte:['Q1028181','Q1281618','Q15296811'],letteratura:['Q36180','Q49757','Q214917'],musica:['Q36834','Q639669','Q33999','Q177220']};
async function fresh(category,era,level){
 const key=[category,era,level].join(':');
 const count=dynamicTried.get(key)||0;dynamicTried.set(key,count+1);
 const bands={1:[65,10000],2:[35,90],3:[15,45],4:[7,27]};
 const [min,max]=bands[level], roles=occupations[category].map(q=>'wd:'+q).join(' ');
 // Birth year is a proxy for period for the live discovery pool; curated figures use their career/impact.
 const time=era==='antica'?'?year < 1380':era==='moderna'?'?year >= 1380 && ?year < 1820':'?year >= 1820';
 const query=`SELECT DISTINCT ?person ?personLabel ?article ?links ?gender ?year WHERE {
 VALUES ?occupation { ${roles} }
 VALUES ?gender { wd:Q6581097 wd:Q6581072 }
 ?person wdt:P31 wd:Q5; wdt:P106 ?occupation; wdt:P569 ?birth; wdt:P21 ?gender; wdt:P18 ?portrait; wikibase:sitelinks ?links .
 BIND(YEAR(?birth) AS ?year) FILTER(${time}) FILTER(?links >= ${min} && ?links < ${max})
 ?article schema:about ?person; schema:isPartOf <https://it.wikipedia.org/> .
 SERVICE wikibase:label { bd:serviceParam wikibase:language "it,en". }
 } LIMIT 45 OFFSET ${(count%8)*45}`;
 try{
  const d=await json('https://query.wikidata.org/sparql?'+new URLSearchParams({query,format:'json'}),6500);
  const known=new Set(people.map(p=>nameKey(p.name)));
  const incoming=shuffle(d.results.bindings).flatMap(x=>{
   const title=decodeURIComponent(x.article.value.split('/wiki/')[1]).replaceAll('_',' ');
   const name=x.personLabel.value, gender=x.gender.value.endsWith('/Q6581097')?'M':'F', year=Number(x.year.value);
   const person={name,title,category,era,level,gender,year,lang:'it',discovered:true};
   if(!name||/^Q\d+$/.test(name)||known.has(nameKey(name))||people.some(p=>p.title===title)||!Number.isFinite(year))return [];
   const matched=cohorts.filter(p=>compatible(person,p)&&nameKey(p.name)!==nameKey(name));
   if(matched.length<3)return [];
   const exact=cohorts.find(p=>compatible(person,p)&&(nameKey(p.name)===nameKey(title)||nameKey(p.name)===nameKey(name)));
   const nearest=exact||[...matched].sort((a,b)=>Math.abs(a.year-year)-Math.abs(b.year-year))[0];
   person.cohort=nearest.cohort;known.add(nameKey(name));return [person];
  });
  people.push(...incoming);return incoming;
 }catch(e){console.debug('Wikidata ricerca non disponibile',e);return []}
}
function playerNow(){return players[turn%players.length]}
function nameOf(p,i){return p.name.trim()||'Giocatore '+(i+1)}
function renderPlayers(){
 $('players').replaceChildren();
 players.forEach((p,i)=>{const row=document.createElement('div');row.className='player'+(i===turn?' active':'');
 const input=document.createElement('input');input.value=p.name;input.maxLength=26;input.setAttribute('aria-label','Nome giocatore '+(i+1));input.disabled=phase==='loading'||phase==='question';input.addEventListener('input',()=>{p.name=input.value;updateTurn()});
 const score=document.createElement('b');score.textContent=p.score;score.setAttribute('aria-label',p.score+' punti');
 const select=document.createElement('select');select.setAttribute('aria-label','Livello giocatore '+(i+1));levels.forEach((l,k)=>select.add(new Option(l,k+1)));select.value=p.level;select.disabled=phase==='loading'||phase==='question';select.onchange=()=>{p.level=Number(select.value);updateTurn()};
 row.append(input,score,select);
 if(players.length>1){const remove=document.createElement('button');remove.className='remove';remove.textContent='Rimuovi';remove.style.gridColumn='1 / -1';remove.style.fontSize='12px';remove.disabled=round>0||phase==='loading'||phase==='question';remove.onclick=()=>{players.splice(i,1);if(i<turn)turn--;turn%=players.length;renderPlayers();updateTurn()};row.append(remove)}
 $('players').append(row)});
 $('add').disabled=players.length>=4||round>0||phase==='loading'||phase==='question';
 $('category').disabled=$('era').disabled=phase==='loading'||phase==='question';
 $('roundCount').textContent=round+' '+(round===1?'turno':'turni');
}
function updateTurn(){if(phase==='answered'&&question){$('turn').textContent='Ha giocato: '+question.playerName;$('levelLabel').textContent=levels[question.person.level-1];return}const p=playerNow();$('turn').textContent='Turno: '+nameOf(p,turn);$('levelLabel').textContent=levels[p.level-1]}
function blank(message){canvas.replaceChildren();let d=document.createElement('div');d.className='placeholder';let q=document.createElement('span');q.className='question';q.textContent='?';let t=document.createElement('span');t.textContent=message;d.append(q,t);canvas.append(d)}
function setFeedback(t){feedback.replaceChildren(document.createTextNode(t))}
function addLink(text,url){const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=text;feedback.append(a)}
function setPhase(p){phase=p;spin.disabled=p==='boot'||p==='loading'||p==='question';$('reset').disabled=p==='loading';renderPlayers();updateTurn()}
function matching(category,era,level){return engine('candidates',{people,category,era,level,seen:[...seen],blocked:[...blocked]})}
async function spinRound(){
 if(!['ready','answered'].includes(phase))return;
 // The previous answer advances turn. Results remain visible until this click.
 if(phase==='answered'){turn=(turn+1)%players.length;question=null}
 let p=playerNow(),c=$('category').value,e=$('era').value,level=p.level;
 setPhase('loading');answers.classList.add('hidden');answers.replaceChildren();frame.classList.remove('reveal');frame.classList.add('spinning');blank('La galleria sta girando…');$('categoryLabel').textContent='';setFeedback('Cerco un nuovo ritratto su Wikimedia…');spin.textContent='Ricerca in corso…';
 let pool=matching(c,e,level);let searched=false;
 // Search the live encyclopedia on harder rounds, or whenever the curated pool runs low.
 const cc=c==='all'?shuffle(Object.keys(cats))[0]:c,ee=e==='all'?shuffle(Object.keys(eras))[0]:e;
 if(!pool.length||(level>=3&&round%5===4)){
  await fresh(cc,ee,level);searched=true;
  pool=matching(c,e,level);
 }
 async function findPortrait(candidates){
  for(const chunk of Array.from({length:Math.ceil(Math.min(candidates.length,9)/3)},(_,i)=>candidates.slice(i*3,i*3+3))){
   const results=await Promise.all(chunk.map(async candidate=>{const portrait=await wikiPortrait(candidate);if(portrait&&await preload(portrait.image))return portrait;blocked.add(candidate.name);return null}));
   const match=results.find(Boolean);if(match)return match;
  }
  return null;
 }
 let found=await findPortrait(pool);
 if(!found&&!searched){await fresh(cc,ee,level);pool=matching(c,e,level);found=await findPortrait(pool)}
 if(!found&&pool.length===0){setFeedback('Hai esaurito temporaneamente i ritratti disponibili per questi filtri. Cambia epoca o categoria, oppure riprova.');}
 else if(!found){setFeedback('Non riesco a caricare un ritratto in questo momento. Controlla la connessione e riprova, oppure cambia i filtri.');}
 frame.classList.remove('spinning');
 if(!found){blank('Nessun ritratto trovato');spin.textContent='Riprova';setPhase('ready');blocked.clear();return}
 const opts=engine('options',{people,correct:found,cohorts,history:optionHistory});
 seen.add(found.name);optionHistory.push(opts);
 question={person:found,player:p,playerName:nameOf(p,turn),options:opts};
 const img=document.createElement('img');img.src=found.image;img.alt='Ritratto misterioso da identificare';img.referrerPolicy='no-referrer';canvas.replaceChildren(img);frame.classList.add('reveal');$('categoryLabel').textContent=cats[found.category]+' • '+eras[found.era];
 answers.classList.remove('hidden');opts.forEach((opt,i)=>{let b=document.createElement('button');b.className='answer';let letter=document.createElement('span');letter.textContent='ABCD'[i];b.append(letter,document.createTextNode(opt));b.onclick=()=>answer(opt);answers.append(b)});
 setFeedback('Chi è il personaggio nel quadro?');spin.textContent='Scegli una risposta';setPhase('question');
}
function answer(choice){
 if(phase!=='question'||!question)return;
 let {person,player,options}=question;const correct=choice===person.name;if(correct)player.score++;
 [...answers.children].forEach((b,i)=>{b.disabled=true;if(options[i]===person.name)b.classList.add('correct');else if(options[i]===choice)b.classList.add('wrong')});
 const img=canvas.querySelector('img');if(img)img.alt='Ritratto di '+person.name;
 feedback.replaceChildren();const bold=document.createElement('strong');bold.textContent=correct?'Esatto! +1 punto.':'Non proprio!';feedback.append(bold,document.createTextNode(' Era '+person.name+'. '));
 if(person.description){const div=document.createElement('div');div.className='details';div.textContent=person.description.slice(0,430);feedback.append(div)}
 if(person.article)addLink('Scopri il personaggio',person.article);
 if(person.file){feedback.append(document.createTextNode(' · '));addLink('Fonte del ritratto / licenza','https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(person.file.replaceAll(' ','_')))}
 round++;spin.textContent='Prossimo turno';setPhase('answered');
}
spin.onclick=()=>spinRound().catch(e=>{console.error(e);frame.classList.remove('spinning');blank('Riproviamo?');setFeedback('Si è verificato un errore. Riprova.');spin.textContent='Riprova';setPhase('ready')});
$('add').onclick=()=>{if(players.length<4){players.push({name:'Giocatore '+(players.length+1),level:2,score:0});renderPlayers()}};
$('reset').onclick=()=>{if(round>0&&!confirm('Azzerare punteggi e ritratti già visti?'))return;players.forEach(p=>p.score=0);turn=round=0;seen.clear();blocked.clear();optionHistory=[];question=null;answers.classList.add('hidden');answers.replaceChildren();frame.classList.remove('reveal');blank('Chi si nasconde nel quadro?');$('categoryLabel').textContent='';setFeedback('Premi il pulsante per pescare un ritratto.');spin.textContent='Gira il quadro';setPhase('ready')};
$('settingsToggle').onclick=()=>$('settings').classList.toggle('hidden');
async function init(){
 try{const resp=await fetch('catalog.txt');if(!resp.ok)throw Error('Catalogo');const text=await resp.text();people=engine('parse',{text});const meta=await fetch('cohorts.txt?v=2');if(!meta.ok)throw Error('Alternative');cohorts=parseCohorts(await meta.text());const index=new Map(cohorts.map(p=>[[p.category,p.era,p.name].join('|'),p]));people=people.map(p=>{const m=index.get([p.category,p.era,p.name].join('|'));if(!m)throw Error('Metadati mancanti: '+p.name);return {...m,...p}});try{const cache=await fetch('portraits.json');if(cache.ok){const data=await cache.json();people=people.map(p=>({...p,...(data[p.title]||{})}))}}catch(e){console.debug('Cache non disponibile',e)}setPhase('ready');$('engineStatus').textContent=people.length+' voci selezionate · caricamento Python';
 // Optional Python WASM. Game remains playable if the runtime CDN is unavailable.
 const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.js';s.onload=async()=>{try{const runtime=await window.loadPyodide();const source=await fetch('engine.py?v=2');if(!source.ok)throw Error('Motore');runtime.runPython(await source.text());py=runtime;$('engineStatus').textContent='Motore Python · '+people.length+' voci iniziali'}catch(e){$('engineStatus').textContent='Motore compatibile JS · '+people.length+' voci iniziali'}};s.onerror=()=>{$('engineStatus').textContent='Motore compatibile JS · '+people.length+' voci iniziali'};document.head.append(s);
 }catch(e){setFeedback('Impossibile caricare il catalogo. Ricarica la pagina.');$('engineStatus').textContent='Catalogo non disponibile'}
}
renderPlayers();updateTurn();init();
