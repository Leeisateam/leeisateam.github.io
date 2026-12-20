const { createEngine, workerSource } = window.IceMeltEngine;

// Draw the board textures and character sprites locally.
const $=id=>document.getElementById(id);
const BENCHMARK={3:5,5:13,7:21,9:29,11:38,13:47,15:56,17:65};
const SIZES=Object.keys(BENCHMARK).map(Number);
const STORAGE_SETTINGS='crumbling-grid.settings.v1',STORAGE_RECORDS='crumbling-grid.records.v1';
function canvasArt(draw,size=48){
  const c=document.createElement('canvas');c.width=c.height=size;
  const x=c.getContext('2d');x.imageSmoothingEnabled=false;draw(x,size);return c.toDataURL('image/png');
}
function rect(x,c,a,b,w,h){x.fillStyle=c;x.fillRect(a,b,w,h);}
function poly(x,c,points){x.fillStyle=c;x.beginPath();x.moveTo(...points[0]);for(const p of points.slice(1))x.lineTo(...p);x.closePath();x.fill();}
function ellipse(x,c,a,b,w,h){x.fillStyle=c;x.beginPath();x.ellipse(a,b,w,h,0,0,Math.PI*2);x.fill();}
function line(x,c,points,width=1){x.strokeStyle=c;x.lineWidth=width;x.lineCap='butt';x.lineJoin='miter';x.beginPath();x.moveTo(...points[0]);for(const p of points.slice(1))x.lineTo(...p);x.stroke();}
function rng(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
const chaserSprite=canvasArt(x=>{
  // A little molten elemental, not a character from any existing game.
  ellipse(x,'#15344370',24,43,17,3);
  // Amber motes above the flame and two small flaring ears.
  rect(x,'#ffae45',10,4,3,3);rect(x,'#ffdc72',11,4,1,1);
  rect(x,'#f76339',37,8,3,3);rect(x,'#ffb54c',38,7,2,2);
  poly(x,'#411c35',[[4,31],[5,23],[9,17],[9,10],[14,13],[17,8],[20,12],[24,2],[28,7],[30,15],[34,10],[36,16],[41,20],[44,30],[43,37],[39,41],[35,44],[12,44],[7,40]]);
  poly(x,'#9b2840',[[6,30],[8,23],[12,18],[12,14],[16,17],[19,12],[22,18],[25,5],[28,13],[29,20],[34,15],[37,21],[40,23],[42,30],[41,36],[37,40],[31,42],[15,42],[9,38]]);
  poly(x,'#ec4a39',[[8,30],[10,23],[15,19],[19,16],[22,21],[25,10],[28,19],[34,20],[38,25],[40,31],[38,37],[34,40],[17,41],[11,37]]);
  poly(x,'#ff743d',[[11,27],[14,22],[20,21],[25,15],[28,22],[33,22],[37,29],[35,33],[30,31],[22,31],[14,33]]);
  poly(x,'#ffaf50',[[18,20],[24,19],[26,13],[27,21],[31,23],[26,26],[20,25]]);
  poly(x,'#ffe37b',[[24,18],[25,14],[26,20],[29,23],[25,24],[23,22]]);
  // Far-side shadow / chunky foot shapes.
  poly(x,'#bd333a',[[8,32],[13,35],[18,39],[31,39],[38,34],[38,38],[33,42],[15,42],[10,39]]);
  rect(x,'#762739',10,39,9,4);rect(x,'#762739',29,39,9,4);
  rect(x,'#ff9b4b',11,38,7,3);rect(x,'#ff9b4b',30,38,7,3);
  // Face: honey-colored eyes, dark eyebrows, curious expression.
  rect(x,'#6a2635',13,25,9,2);rect(x,'#6a2635',27,25,9,2);
  rect(x,'#36192c',14,27,8,9);rect(x,'#36192c',27,27,8,9);
  rect(x,'#fff4c1',15,28,6,7);rect(x,'#fff4c1',28,28,6,7);
  rect(x,'#362332',18,30,3,4);rect(x,'#362332',31,30,3,4);
  rect(x,'#ffffff',18,29,1,1);rect(x,'#ffffff',31,29,1,1);
  rect(x,'#8b3037',22,36,6,2);rect(x,'#f9c16e',24,37,2,1);
  rect(x,'#fc9559',10,35,3,2);rect(x,'#fc9559',36,35,3,2);
});
const runnerSprite=canvasArt(x=>{
  // Original rockhopper penguin: golden crest, slate plumage and orange feet.
  ellipse(x,'#10243570',24,43,18,3);
  // Feet, with a dark pixel outline and warm highlights.
  poly(x,'#713f32',[[9,37],[18,37],[22,41],[22,44],[9,44],[6,42]]);
  poly(x,'#713f32',[[26,41],[30,37],[39,37],[42,42],[39,44],[26,44]]);
  poly(x,'#ed9c45',[[10,38],[17,38],[21,41],[20,43],[10,43],[8,41]]);
  poly(x,'#ed9c45',[[27,41],[31,38],[38,38],[40,41],[38,43],[27,43]]);
  rect(x,'#ffd176',10,39,7,1);rect(x,'#ffd176',31,39,7,1);
  // Flippers and compact oval body.
  poly(x,'#12293e',[[13,15],[9,18],[5,25],[3,31],[5,35],[10,34],[12,31],[13,40],[19,42],[29,42],[36,39],[37,31],[40,34],[45,33],[43,26],[39,19],[35,15],[33,9],[28,6],[20,6],[15,9]]);
  poly(x,'#31546a',[[11,18],[7,24],[6,30],[9,31],[13,25],[14,20]]);
  poly(x,'#31546a',[[34,18],[39,22],[42,29],[40,31],[35,25],[34,21]]);
  poly(x,'#244459',[[15,18],[16,10],[21,8],[28,8],[33,11],[35,21],[36,33],[33,38],[28,40],[20,40],[15,37],[13,32]]);
  poly(x,'#365c70',[[16,17],[17,11],[22,9],[27,9],[32,12],[33,17],[29,16],[23,15],[18,18]]);
  // Cream chest tapering into the white face patches.
  poly(x,'#b5cfd6',[[16,25],[19,22],[29,22],[33,26],[34,33],[31,37],[27,39],[20,39],[16,36],[14,32]]);
  poly(x,'#f4f6e9',[[18,25],[21,23],[27,23],[31,26],[32,32],[30,35],[27,37],[20,37],[17,34],[16,31]]);
  // Distinctive golden eyebrow crests.
  poly(x,'#a77730',[[7,8],[16,11],[20,15],[18,18],[12,14],[9,14]]);
  poly(x,'#a77730',[[41,8],[32,11],[28,15],[30,18],[36,14],[39,14]]);
  poly(x,'#f5d269',[[7,7],[12,9],[18,12],[20,15],[17,15],[12,12],[9,12]]);
  poly(x,'#f5d269',[[41,7],[36,9],[30,12],[28,15],[31,15],[36,12],[39,12]]);
  rect(x,'#ffeaa5',12,10,4,1);rect(x,'#ffeaa5',32,10,4,1);
  // Eyes and wedge-shaped beak.
  rect(x,'#d7eced',16,17,6,6);rect(x,'#d7eced',26,17,6,6);
  rect(x,'#25333e',18,18,3,4);rect(x,'#25333e',27,18,3,4);
  rect(x,'#963c3d',19,19,1,2);rect(x,'#963c3d',28,19,1,2);
  rect(x,'#ffffff',18,18,1,1);rect(x,'#ffffff',27,18,1,1);
  poly(x,'#803f31',[[20,23],[24,21],[28,23],[27,26],[24,28],[21,26]]);
  poly(x,'#f0a447',[[21,23],[24,22],[27,23],[26,25],[24,26],[22,25]]);
  rect(x,'#ffd079',23,23,2,1);
});
function tileArt(seed,water) {
  return canvasArt((x,S)=>{
    const random=rng(seed*191+17);
    if(!water){
      rect(x,'#80bed8',0,0,S,S);
      rect(x,'#c9ebf4',1,1,S-2,S-4);
      const shades=['#c0e5f1','#b0dce9','#b8e1ee','#d7f1f8','#cdebf3','#a6d3e6'];
      // Ice facets in random variations; soft enough not to interfere with pieces.
      poly(x,shades[seed%6],[[2,2],[S-2,2],[S-2,15],[24,29],[2,13]]);
      poly(x,shades[(seed+2)%6],[[2,13],[24,29],[S-2,15],[S-2,S-3],[2,S-3]]);
      poly(x,'#e5f7fb65',[[4,6],[13,4],[39,30],[35,32]]);
      poly(x,'#e2f4fb80',[[6,8],[11,7],[30,25],[27,26]]);
      // Tiny frost scratches.
      for(let i=0;i<6;i++){
        const a=4+Math.floor(random()*(S-10)),b=5+Math.floor(random()*(S-11));
        line(x,i%2?'#80bed831':'#f3ffff70',[[a,b],[Math.min(S-3,a+4+Math.floor(random()*7)),b+1]],1);
      }
      if(seed%3===0)line(x,'#78b4cc70',[[S-1,Math.floor(S*.30)],[S-10,20],[S-13,16],[S-24,22]],1);
      if(seed%4===1)line(x,'#83b6ca66',[[2,35],[12,30],[15,35],[23,36]],1);
      rect(x,'#ecf9fcba',1,1,S-2,1);rect(x,'#effbff91',1,2,1,S-5);
      rect(x,'#6cacc8',1,S-2,S-2,1);rect(x,'#7db5cd',S-2,2,1,S-4);
    }else{
      rect(x,'#123b62',0,0,S,S);
      rect(x,'#13476e',1,1,S-2,S-2);
      poly(x,'#1b5279',[[1,8],[17,2],[29,7],[S-1,3],[S-1,16],[29,23],[11,17],[1,23]]);
      poly(x,'#0e395f',[[1,34],[16,28],[30,32],[S-1,26],[S-1,46],[18,43],[1,47]]);
      for(let i=0;i<7;i++){
        let a=Math.floor(random()*(S-14)),b=3+Math.floor(random()*(S-8)),w=6+Math.floor(random()*13);
        line(x,i%3===0?'#3483ac99':i%3===1?'#22688d':'#74b6d45b',[[a,b],[Math.min(S-1,a+w*.4),b-1],[Math.min(S-1,a+w*.8),b+1],[Math.min(S-1,a+w),b]],i%3===0?2:1);
      }
      if(seed%4===0){poly(x,'#7eb5d1a3',[[4,5],[11,3],[14,7],[7,11]]);poly(x,'#c4e6ef99',[[4,5],[11,3],[10,6],[6,7]]);}
      rect(x,'#0e2b4b',0,0,S,1);rect(x,'#0e2d4d',0,S-1,S,1);
    }
  });
}
const art={runner:runnerSprite,chaser:chaserSprite,ice:Array.from({length:8},(_,i)=>tileArt(i+1,false)),water:Array.from({length:8},(_,i)=>tileArt(i+1,true))};
document.querySelectorAll('[data-sprite]').forEach(img=>img.src=art[img.dataset.sprite]);

// Saved settings and scorebook; file:// or browser private mode can deny storage.
let storageAvailable=true;
function readStorage(key,fallback){try{const v=localStorage.getItem(key);return v?JSON.parse(v):fallback;}catch(e){storageAvailable=false;return fallback;}}
function writeStorage(key,data){try{localStorage.setItem(key,JSON.stringify(data));return true;}catch(e){storageAvailable=false;return false;}}
function validatedSettings(s){return{n:SIZES.includes(Number(s?.n))?Number(s.n):9,mode:s?.mode==='local'?'local':'bot',role:s?.role==='runner'?'runner':'chaser',hints:s?.hints!==false,sound:s?.sound===true};}
let settings=validatedSettings(readStorage(STORAGE_SETTINGS,{}));
let records=readStorage(STORAGE_RECORDS,{});if(!records||typeof records!=='object'||Array.isArray(records))records={};
// Ignore legacy two-player records; preserve only versus-engine scores.
records=Object.fromEntries(Object.entries(records).filter(([k])=>/^\d+\|bot\|(runner|chaser)$/.test(k)));
function key(n,mode,role){return n+'|'+mode+'|'+role;}
function record(n,mode,role){if(mode!=='bot')return null;let v=records[key(n,mode,role)];return Number.isFinite(v?.best)&&v.best>=0?v:null;}
function meetsOptimal(n,role,score){return Number.isFinite(score)&&(role==='runner'?score>=BENCHMARK[n]:score<=BENCHMARK[n]+1);}
function saveRecord(role,score){
  if(state.mode!=='bot')return false;
  const k=key(state.n,state.mode,role),old=record(state.n,state.mode,role);
  const better=!old||(role==='runner'?score>old.best:score<old.best);
  records[k]={best:better?score:old.best,played:(old?.played||0)+1};
  return better;
}

let state=null,tiles=[],matchId=0,worker=null,workerTimer=null,aiTimer=null,aiSeq=0,workerURL=null,toastTimer=null,audio=null;
let draft=null,engineInfo='',undoStack=[],ponder=null;
const PONDER_LIMIT=12000;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function sound(type){
  if(!settings.sound)return;
  try{
    if(!audio)audio=new(window.AudioContext||window.webkitAudioContext)();
    if(audio.state==='suspended')audio.resume();
    const t=audio.currentTime,g=audio.createGain(),o=audio.createOscillator();
    o.connect(g);g.connect(audio.destination);
    const props={runner:[550,770,.075,'triangle',.045],break:[145,72,.105,'square',.026],catch:[250,66,.24,'triangle',.10],pass:[340,230,.06,'sine',.04]}[type]||[400,500,.07,'sine',.04];
    o.type=props[3];o.frequency.setValueAtTime(props[0],t);o.frequency.exponentialRampToValueAtTime(props[1],t+props[2]);g.gain.setValueAtTime(props[4],t);g.gain.exponentialRampToValueAtTime(.001,t+props[2]);o.start(t);o.stop(t+props[2]+.01);
  }catch(e){}
}
function showToast(message){clearTimeout(toastTimer);$('toast').textContent=message;$('toast').classList.add('show');toastTimer=setTimeout(()=>$('toast').classList.remove('show'),1900);}
function coord(p){return String.fromCharCode(65+p%state.n)+(state.n-Math.floor(p/state.n));}
function water(p){return Boolean(state.destroyed&(1n<<BigInt(p)));}
function neighbors(p){
  const n=state.n,r=Math.floor(p/n),c=p%n,a=[];
  if(r>0)a.push(p-n);if(c>0)a.push(p-1);if(c<n-1)a.push(p+1);if(r<n-1)a.push(p+n);return a;
}
function bitcount(m){let k=0;while(m){m&=m-1n;k++;}return k;}
function isHuman(){return state.mode==='local'||state.role===state.phase;}
function canInteract(){return !state.over&&!state.botBusy&&isHuman();}
function cancelAI(){
  clearTimeout(workerTimer);clearTimeout(aiTimer);
  if(worker){worker.terminate();worker=null;}
  stopPonder();
}
function rememberUndo(){
  if(!canInteract())return;
  const copy={...state,botBusy:false,lastRunner:state.lastRunner.slice(),currentPath:state.currentPath.slice(),
    history:state.history.slice(),previousPlan:state.previousPlan.slice(),roundLog:state.roundLog?{...state.roundLog}:null,
    proof:state.proof?JSON.parse(JSON.stringify(state.proof)):null,recordReceipt:null};
  undoStack.push({state:copy,engineInfo});
  if(undoStack.length>256)undoStack.shift();
}
function undo(){
  if(!undoStack.length)return;
  // If the completed game is being reopened, roll back only its own record.
  // A subsequent completion may save a new official result.
  const receipt=state.over&&state.recordReceipt;
  if(receipt&&JSON.stringify(records[receipt.key])===JSON.stringify(receipt.after)){
    if(receipt.before)records[receipt.key]=receipt.before;else delete records[receipt.key];
    writeStorage(STORAGE_RECORDS,records);
  }
  cancelAI();++matchId;
  const snap=undoStack.pop();state=snap.state;engineInfo=snap.engineInfo;
  render();scheduleBot();
}
function startGame(options=settings){
  cancelAI();++matchId;undoStack=[];
  settings=validatedSettings(options);writeStorage(STORAGE_SETTINGS,settings);
  const {n,mode,role}=settings,o=(n*n-1)/2;
  state={n,mode,role,a:o,b:o,destroyed:0n,phase:'runner',steps:2,complete:0,over:false,botBusy:false,
    lastRunner:[],lastChaser:null,lastBreak:null,currentPath:[],history:[],previousPlan:[],proof:null,recordNew:false,
    runnerStart:o,roundLog:null,recordReceipt:null};
  engineInfo=settings.role==='runner'?'Certified chase strategy with exact tactical search.':'Exact survival search and strategic cut planning.';
  createBoard();
  render();
  scheduleBot();
}
function createBoard(){
  $('boardShell').style.setProperty('--n',state.n);
  $('coordX').replaceChildren();$('coordY').replaceChildren();$('board').replaceChildren();
  for(let i=0;i<state.n;i++){
    let x=document.createElement('span');x.textContent=String.fromCharCode(65+i);$('coordX').append(x);
    let y=document.createElement('span');y.textContent=state.n-i;$('coordY').append(y);
  }
  tiles=[];
  const f=document.createDocumentFragment();
  for(let p=0;p<state.n*state.n;p++){
    let el=document.createElement('button');el.type='button';el.className='tile';el.dataset.index=p;
    el.setAttribute('aria-label',coord(p));el.tabIndex=-1;
    const dot=document.createElement('span');dot.className='target';dot.hidden=true;el.append(dot);
    const a=document.createElement('img');a.className='piece runner';a.src=art.runner;a.alt='';a.hidden=true;a.draggable=false;el.append(a);
    const b=document.createElement('img');b.className='piece chaser';b.src=art.chaser;b.alt='';b.hidden=true;b.draggable=false;el.append(b);
    const variant=(p*7+Math.floor(p/state.n)*3+(p%state.n)*5)%8;
    tiles.push({el,dot,a,b,variant,water:null});
    el.addEventListener('click',()=>onTile(p));
    f.append(el);
  }
  $('board').append(f);
}
function targets(){
  const map=new Map();
  if(!canInteract())return map;
  const here=state.phase==='runner'?state.a:state.b;
  map.set(here,[]); // Click the active piece to finish its turn.
  if(state.phase==='runner'){
    for(const p of neighbors(state.a))if(p!==state.b&&!water(p)){
      map.set(p,[p]);
      if(state.steps===2){
        for(const q of neighbors(p))if(q!==state.a&&q!==state.b&&!water(q)&&!map.has(q))map.set(q,[p,q]);
      }
    }
    // Prefer immediate one-step paths when available.
    for(const p of neighbors(state.a))if(p!==state.b&&!water(p))map.set(p,[p]);
  }else{
    for(const p of neighbors(state.b))map.set(p,[p]);
  }
  return map;
}
function renderBoard(){
  const t=targets();
  for(let p=0;p<tiles.length;p++){
    const tile=tiles[p],w=water(p),hasA=p===state.a,hasB=p===state.b,dest=t.get(p);
    if(tile.water!==w){tile.el.style.backgroundImage='url('+art[w?'water':'ice'][tile.variant]+')';tile.water=w;}
    const cls=['tile',w?'water':'ice'];
    if(hasA&&hasB)cls.push('shared');
    if(state.phase==='chaser'&&hasB&&!state.over)cls.push('active-chaser');
    if(state.lastRunner.includes(p))cls.push('last-run');
    if(state.lastRunner.at(-1)===p)cls.push('head');
    if(state.lastBreak===p)cls.push('last-break');
    if(state.lastChaser===p)cls.push('last-chase');
    if(state.over&&hasA&&hasB)cls.push('caught');
    if(dest){cls.push('available',dest.length===0?'pass-target':dest.length===2?'target2':'target1');if(state.phase==='chaser'&&dest.length)cls.push('chase-target');}
    tile.el.className=cls.join(' ');
    tile.dot.hidden=!(dest&&dest.length&&settings.hints);
    tile.a.hidden=!hasA;tile.b.hidden=!hasB;
    tile.el.tabIndex=canInteract()&&(state.phase==='runner'?hasA:hasB)?0:-1;
    tile.el.setAttribute('aria-label',coord(p)+', '+(w?'water':'ice')+(hasA?', Rockhopper':'')+(hasB?', Amber':'')+(dest?(dest.length?', legal '+dest.length+'-step move':', click to end turn'):''));
  }
}
function renderStatus(){
  const role=state.phase,human=isHuman(),runner=role==='runner',over=state.over;
  $('boardCaption').textContent=state.n+' × '+state.n;
  $('boardDetails').textContent=state.mode==='local'?'Two players · Same device':'You VS engine · You play '+(state.role==='runner'?'Rockhopper':'Amber');
  $('round').textContent=state.complete+1;
  $('survived').textContent=state.complete;
  $('survived').classList.toggle('score-good',(state.mode==='local'||state.role==='runner')&&meetsOptimal(state.n,'runner',state.complete));
  $('round').classList.toggle('score-good',over&&(state.mode==='local'||state.role==='chaser')&&meetsOptimal(state.n,'chaser',state.complete+1));
  const intact=state.n*state.n-bitcount(state.destroyed);
  $('iceCount').textContent=intact+' / '+state.n*state.n;
  $('iceMeter').style.width=100*intact/(state.n*state.n)+'%';
  $('turnPanel').className='panel turn-panel '+(over?'result':runner?'runner-turn':'chaser-turn');
  $('turnMeta').textContent=over?'Match complete':state.mode==='local'?(runner?'Player 1 turn':'Player 2 turn'):human?'Your turn':'Engine turn';
  $('turnSprite').src=art[over?(state.role==='chaser'||state.mode==='local'?'chaser':'runner'):role];
  $('turnTitle').textContent=over?'Rockhopper was caught':runner?'Rockhopper':'Amber';
  $('turnText').textContent=over?'Capture on round '+(state.complete+1):runner?'Move up to two tiles.':'Destroy your tile, then move.';
  $('turnText').classList.toggle('score-good',over&&(state.mode==='local'||state.role==='chaser')&&meetsOptimal(state.n,'chaser',state.complete+1));
  const steps=$('stepCaption');steps.replaceChildren();
  if(!over){
    const remaining=runner?state.steps:1;
    for(let i=0;i<(runner?2:1);i++){let s=document.createElement('i');s.className='step-chip'+(i<remaining?' lit':'');steps.append(s);}
    const label=document.createElement('span');label.textContent=remaining+' step'+(remaining===1?'':'s')+' remaining';steps.append(label);
  }else{
    const label=document.createElement('span');label.textContent=state.complete+' complete round'+(state.complete===1?'':'s')+' survived';label.classList.toggle('score-good',(state.mode==='local'||state.role==='runner')&&meetsOptimal(state.n,'runner',state.complete));steps.append(label);
    if(state.recordNew){const tag=document.createElement('span');tag.className='newbest-tag';tag.textContent='New best!';steps.append(tag);}
  }
  const rmsg=$('resultMessage');rmsg.hidden=!over;
  if(over){
    const bench=BENCHMARK[state.n],better=state.role==='runner'?state.complete>=bench:state.complete<=bench;
    rmsg.className='result-message'+(better?' good':'');
    rmsg.textContent=state.mode==='local'?'Optimal survival was '+bench+' rounds.':
      state.role==='runner'?(state.complete>bench?'You beat the optimal-play benchmark against this engine!':state.complete===bench?'You matched the optimal-play benchmark.':'Optimal-play benchmark: '+bench+' survived.'):
      (state.complete<bench?'You captured Rockhopper earlier than the optimal-play benchmark against this engine!':state.complete===bench?'You matched the optimal-play benchmark.':'Optimal-play capture round: '+(bench+1)+'.');
  }
  $('thinking').hidden=over||!state.botBusy;
  $('turnButtons').hidden=false;
  $('endTurnBtn').hidden=state.botBusy&&!over;
  $('undoBtn').disabled=!undoStack.length;
  $('endTurnBtn').disabled=!over&&!canInteract();
  $('endTurnBtn').textContent=over?'Play again':runner?(state.steps===2?'Stay / end turn':'End turn'):'Stay & destroy';
  $('endTurnBtn').className='btn '+(over||runner?'primary':'warm');
  for(const btn of document.querySelectorAll('[data-dir]'))btn.disabled=!canInteract();
  $('padPanel').hidden=over;
  $('aiNote').hidden=state.mode==='local';updatePonderLabel();
  const mode=state.mode,roleForScore=state.role;
  const best=record(state.n,mode,roleForScore);
  $('recordsBtn').hidden=mode==='local';
  if(mode==='local'){
    $('recordLabel').textContent='Optimal survival';
    $('recordScore').className='optimal';
    $('recordScore').textContent=BENCHMARK[state.n];
    $('benchmarkLabel').textContent='Optimal capture';
    $('benchmarkScore').textContent=BENCHMARK[state.n]+1;
    $('scoreNote').textContent='Two-player games do not save records.';
  }else{
    $('recordLabel').textContent=roleForScore==='runner'?'Best survival':'Fastest capture';
    $('recordScore').className='record'+(best&&meetsOptimal(state.n,roleForScore,best.best)?' score-good':'');
    $('recordScore').textContent=best?best.best:'—';
    $('benchmarkLabel').textContent=roleForScore==='runner'?'Optimal survival':'Optimal capture';
    $('benchmarkScore').textContent=BENCHMARK[state.n]+(roleForScore==='chaser'?1:0);
    $('scoreNote').textContent=roleForScore==='runner'?'Complete rounds survived · higher is better.':'Round of capture · lower is better.';
    if(!storageAvailable)$('scoreNote').textContent+=' Storage is unavailable; records last for this session.';
  }
}
function renderLog(){
  const box=$('moveLog');
  const items=state.history.slice().reverse();
  if(state.roundLog)items.unshift(state.roundLog);
  box.replaceChildren();
  if(!items.length){const m=document.createElement('div');m.className='empty';m.textContent='The ice is untouched. Rockhopper moves first.';box.append(m);}
  for(const log of items){
    const row=document.createElement('div');row.className='log-item';
    const num=document.createElement('span');num.className='log-num';num.textContent='#'+log.round;
    const content=document.createElement('span');const a=document.createElement('span');a.className='r';a.textContent='R '+log.runner;
    content.append(a);
    if(log.chaser){const sep=document.createTextNode('  ·  ');const b=document.createElement('span');b.className='b';b.textContent='A '+log.chaser;content.append(sep,b);}
    if(log.capture){const c=document.createElement('span');c.textContent='  • caught';c.style.color='#ffb09c';content.append(c);}
    row.append(num,content);box.append(row);
  }
  $('historyCount').textContent=state.complete+' complete';
}
function render(){renderBoard();renderStatus();renderLog();}
function runnerLog(){
  const pts=[state.runnerStart,...state.currentPath];
  return pts.length>1?pts.map(coord).join(' → '):coord(state.a)+' (stay)';
}
function finish(reason){
  if(state.over)return;
  state.over=true;state.botBusy=false;clearTimeout(workerTimer);clearTimeout(aiTimer);stopPonder();
  if(!state.roundLog)state.roundLog={round:state.complete+1,runner:runnerLog(),chaser:'',capture:true};
  state.roundLog.capture=true;
  state.history.push(state.roundLog);state.roundLog=null;
  let newBest=false;
  if(state.mode==='bot'){
    const k=key(state.n,state.mode,state.role),old=record(state.n,state.mode,state.role);
    newBest=saveRecord(state.role,state.complete+(state.role==='chaser'?1:0));
    state.recordReceipt={key:k,before:old?{...old}:null,after:{...records[k]}};
    writeStorage(STORAGE_RECORDS,records);
  }
  state.recordNew=newBest;
  render();sound('catch');
}
function applyRunnerStep(p){
  if(state.over||state.phase!=='runner'||state.steps<=0||p===state.b||!neighbors(state.a).includes(p)||water(p))return false;
  state.a=p;state.steps--;state.currentPath.push(p);state.lastRunner=state.currentPath.slice();
  sound('runner');
  if(state.steps===0){endRunner();return true;}
  render();return true;
}
function endRunner(){
  if(state.over||state.phase!=='runner')return;
  if(state.a===state.b){finish('shared');return;}
  state.roundLog={round:state.complete+1,runner:runnerLog(),chaser:''};
  if(!state.currentPath.length)state.lastRunner=[state.a];
  state.phase='chaser';state.steps=0;state.botBusy=false;
  render();scheduleBot();
}
function applyChaser(p){
  if(state.over||state.phase!=='chaser'||(p!==state.b&&!neighbors(state.b).includes(p)))return false;
  const old=state.b;
  state.destroyed|=1n<<BigInt(old);state.lastBreak=old;state.b=p;state.lastChaser=p;
  sound('break');
  if(!state.roundLog)state.roundLog={round:state.complete+1,runner:runnerLog(),chaser:''};
  state.roundLog.chaser=coord(old)+(p===old?' (stay)':' → '+coord(p));
  if(state.a===state.b){finish('chaser');return true;}
  state.history.push(state.roundLog);state.roundLog=null;
  state.complete++;state.phase='runner';state.steps=2;state.currentPath=[];state.runnerStart=state.a;state.botBusy=false;
  render();scheduleBot();return true;
}
function onTile(p){
  if(!canInteract())return;
  const here=state.phase==='runner'?state.a:state.b;
  if(p===here){endTurn();return;}
  const path=targets().get(p);
  if(!path){
    if(state.phase==='runner'&&p===state.b)showToast('Rockhopper cannot step onto Amber.');
    else if(state.phase==='runner'&&water(p))showToast('Rockhopper cannot step into water.');
    return;
  }
  rememberUndo();
  if(state.phase==='runner'){
    for(const q of path){if(state.phase!=='runner'||state.over)break;applyRunnerStep(q);}
  }else applyChaser(p);
}
function moveDir(dir){
  if(!canInteract())return;
  const p=state.phase==='runner'?state.a:state.b,n=state.n,r=Math.floor(p/n),c=p%n;
  const offsets={up:r>0?p-n:-1,down:r<n-1?p+n:-1,left:c>0?p-1:-1,right:c<n-1?p+1:-1},q=offsets[dir];
  if(q<0||q===undefined)return;
  if(state.phase==='runner'){
    if(q===state.b){showToast('Rockhopper cannot step onto Amber.');return;}
    if(water(q)){showToast('That tile has melted.');return;}
    rememberUndo();applyRunnerStep(q);
  }else{rememberUndo();applyChaser(q);}
}
function endTurn(){
  if(state.over){startGame(settings);return;}
  if(!canInteract())return;
  rememberUndo();
  if(state.phase==='runner'){sound('pass');endRunner();}else applyChaser(state.b);
}
function anyDialogOpen(){return Boolean(document.querySelector('dialog[open]'));}
document.addEventListener('keydown',e=>{
  if(anyDialogOpen()||e.altKey||e.target.closest('a,input,select,textarea')||e.target.isContentEditable)return;
  if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='z'&&undoStack.length){e.preventDefault();undo();return;}
  if(e.ctrlKey||e.metaKey)return;
  const map={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'};
  if(map[e.key]){
    if(canInteract()){e.preventDefault();if(!e.repeat)moveDir(map[e.key]);}
  }else if(e.code==='Space'&&canInteract()&&!e.repeat){
    // Space is a deliberate turn-ending shortcut unless focused on a non-board control.
    if(e.target.tagName!=='BUTTON'||e.target.classList.contains('tile')||e.target===document.body){e.preventDefault();endTurn();}
  }
});
$('endTurnBtn').addEventListener('click',endTurn);
$('undoBtn').addEventListener('click',undo);
document.querySelectorAll('[data-dir]').forEach(btn=>btn.addEventListener('click',()=>moveDir(btn.dataset.dir)));

// The worker preserves its exact-search table between turns and is replaced
// when starting a fresh match so stale replies cannot affect the new board.
function makeAIWorker(){
  if(!workerURL)workerURL=URL.createObjectURL(new Blob([workerSource()],{type:'text/javascript'}));
  return new Worker(workerURL);
}
function getWorker(){
  if(!worker)worker=makeAIWorker();
  return worker;
}
function engineRequest(s,patch={}){
  return {n:s.n,role:s.phase,a:s.a,b:s.b,destroyed:String(s.destroyed),previousPlan:s.previousPlan,proof:s.proof,complete:s.complete,budget:s.n<=5?725:550,...patch};
}
function requestKey(r){
  return JSON.stringify([r.n,r.role,r.a,r.b,r.destroyed,r.complete,r.previousPlan,r.proof]);
}
function possibleReplies(){
  const s=state,requests=[];
  if(s.phase==='chaser'){
    // A capture needs no engine reply; all other moves and pass are covered.
    const moves=[...neighbors(s.b),s.b].filter(p=>p!==s.a);
    const dist=p=>Math.abs(Math.floor(p/s.n)-Math.floor(s.a/s.n))+Math.abs(p%s.n-s.a%s.n);
    moves.sort((a,b)=>dist(a)-dist(b));
    const destroyed=String(s.destroyed|(1n<<BigInt(s.b)));
    for(const b of moves)requests.push(engineRequest(s,{role:'runner',b,destroyed,complete:s.complete+1}));
  }else{
    // Endpoints only: the route taken does not affect the engine's next state.
    const dests=new Set(s.a===s.b?[]:[s.a]);
    for(const p of neighbors(s.a))if(p!==s.b&&!water(p)){
      dests.add(p);
      if(s.steps===2)for(const q of neighbors(p))if(q!==s.b&&!water(q))dests.add(q);
    }
    const dist=p=>Math.abs(Math.floor(p/s.n)-Math.floor(s.b/s.n))+Math.abs(p%s.n-s.b%s.n);
    for(const a of [...dests].sort((a,b)=>dist(b)-dist(a)))requests.push(engineRequest(s,{role:'chaser',a}));
  }
  return requests;
}
function updatePonderLabel(){
  if(!state)return;
  if(state.mode==='bot'&&!state.over&&isHuman()&&ponder&&ponder.g===matchId&&ponder.total){
    const count=ponder.cache.size;
    $('aiInfo').textContent=ponder.worker?'Preparing replies '+count+'/'+ponder.total+'…':count?'Prepared '+count+'/'+ponder.total+' replies.':engineInfo;
  }else $('aiInfo').textContent=engineInfo;
}
function stopPonder(keepCache=false){
  if(!ponder)return;
  clearTimeout(ponder.timer);
  if(ponder.worker){ponder.worker.terminate();ponder.worker=null;}
  if(!keepCache)ponder=null;
  updatePonderLabel();
}
function improvedReply(r,old,role){
  if(!old)return true;
  // Certified pursuit results retain their guarantees; prefer faster bounds.
  if(role==='chaser'&&(r.certified||old.certified)){
    if(!r.certified)return false;
    if(!old.certified)return true;
    return (r.bound??Infinity)<(old.bound??Infinity)||((r.bound??Infinity)===(old.bound??Infinity)&&r.exact&&!old.exact);
  }
  if(r.exact&&!old.exact)return true;
  if(old.exact&&!r.exact)return false;
  return (r.depth??0)>=(old.depth??0);
}
function startPonder(){
  if(!state||state.mode!=='bot'||state.over||!isHuman()||state.botBusy||document.hidden)return;
  if(ponder&&ponder.g===matchId&&ponder.s===state&&ponder.phase===state.phase&&ponder.complete===state.complete)return;
  stopPonder();
  const candidates=possibleReplies();
  if(!candidates.length)return;
  const p={g:matchId,s:state,phase:state.phase,complete:state.complete,total:candidates.length,
    cache:new Map(),queue:candidates.map(r=>({r,tier:0})),worker:null,deadline:performance.now()+PONDER_LIMIT,timer:null};
  ponder=p;
  // No workers, no background search: never block the UI as a fallback.
  try{p.worker=makeAIWorker();}catch(e){stopPonder(true);return;}
  const next=()=>{
    if(ponder!==p||!p.worker||p.g!==matchId||p.s!==state)return;
    const remaining=p.deadline-performance.now();
    if(document.hidden||remaining<50||!p.queue.length){stopPonder(true);return;}
    const job=p.queue.shift(),k=requestKey(job.r),budget=Math.min(remaining-25,[140,job.r.budget,1200][job.tier]),id=++aiSeq;
    p.worker.onmessage=e=>{
      if(ponder!==p||!p.worker||e.data.id!==id)return;
      const result=e.data.result,old=p.cache.get(k);
      if(result&&improvedReply(result,old,job.r.role))p.cache.set(k,result);
      // Cover all replies cheaply before spending further time on any one.
      if(result&&!result.exact&&!result.certified&&job.tier<2)p.queue.push({...job,tier:job.tier+1});
      updatePonderLabel();next();
    };
    try{p.worker.postMessage({...job.r,id,budget});}catch(e){stopPonder(true);}
  };
  p.worker.onerror=()=>{if(ponder===p)stopPonder(true);};
  p.timer=setTimeout(()=>{if(ponder===p)stopPonder(true);},PONDER_LIMIT);
  updatePonderLabel();next();
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)stopPonder(true);
  else if(state&&!state.over&&isHuman())startPonder();
});
function scheduleBot(){
  if(state.over||state.botBusy)return;
  if(isHuman()){startPonder();return;}
  const id=++aiSeq,g=matchId,s=state,phase=s.phase;
  const request={id,...engineRequest(s)};
  const prepared=ponder?.cache.get(requestKey(request));
  stopPonder();
  state.botBusy=true;render();
  aiTimer=setTimeout(()=>{
    if(g!==matchId||s!==state||state.over)return;
    let settled=false;
    const deliver=async result=>{
      if(settled)return;settled=true;clearTimeout(workerTimer);
      if(g!==matchId||s!==state||state.over||phase!==state.phase)return;
      if(result.certified)engineInfo=result.kind+' · capture bound: '+result.bound+' round'+(result.bound===1?'':'s')+' remaining.';
      else if(result.exact)engineInfo='Exact move verified by minimax'+(result.depth!==undefined?' · horizon '+result.depth:'')+'.';
      else engineInfo='Strategic planner + '+(result.depth||0)+'-round exact search'+(result.plans?' · '+result.plans+' candidate routes':'')+'.';
      if(phase==='runner'){
        const path=Array.isArray(result.path)?result.path.slice(0,2):[];
        for(let i=0;i<path.length;i++){
          if(g!==matchId||state.over||state.phase!=='runner')return;
          if(!applyRunnerStep(path[i]))break;
          if(i+1<path.length&&!reduced)await sleep(105);
        }
        if(g===matchId&&!state.over&&state.phase==='runner')endRunner();
      }else{
        state.previousPlan=Array.isArray(result.plan)?result.plan:[];state.proof=result.proof||null;
        if(!applyChaser(result.path?.[0]))applyChaser(state.b);
      }
    };
    const fallback=()=>{
      if(settled||g!==matchId)return;
      if(worker){worker.terminate();worker=null;}
      try{deliver(createEngine(s.n).solve({...request,budget:70}));}catch(e){
        console.error(e);
        // Always recover legally, even if workers are disabled.
        if(phase==='runner'){
          const opts=neighbors(s.a).filter(p=>!water(p)&&p!==s.b);
          deliver({path:opts.slice(0,1),depth:0,exact:false});
        }else deliver({path:[neighbors(s.b).find(p=>p===s.a)??neighbors(s.b)[0]??s.b],depth:0,exact:false});
      }
    };
    // Cached responses correspond to this exact resulting board. They are
    // applied without running the solver a second time.
    if(prepared){deliver(prepared);return;}
    try{
      const w=getWorker();
      w.onmessage=e=>{if(e.data.id!==id)return;if(e.data.error){console.warn(e.data.error);fallback();}else deliver(e.data.result);};
      w.onerror=()=>fallback();
      workerTimer=setTimeout(fallback,2250);
      w.postMessage(request);
    }catch(e){fallback();}
  },prepared||reduced?0:72);
}

// Setup & scorebook. Changing options is staged until Start game is clicked.
function openSetup(){
  draft={...settings};$('sizeSelect').value=draft.n;$('hintToggle').checked=draft.hints;$('soundToggle').checked=draft.sound;
  updateSetup();$('setupDialog').showModal();
}
function updateSetup(){
  document.querySelectorAll('[data-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.mode===draft.mode);b.setAttribute('aria-pressed',b.dataset.mode===draft.mode);});
  document.querySelectorAll('[data-role]').forEach(b=>{b.classList.toggle('active',b.dataset.role===draft.role);b.setAttribute('aria-pressed',b.dataset.role===draft.role);});
  $('roleField').hidden=draft.mode==='local';
}
for(const n of SIZES){const opt=document.createElement('option');opt.value=n;opt.textContent=n+' × '+n+(n===9?' (default)':'');$('sizeSelect').append(opt);}
$('sizeSelect').addEventListener('change',e=>draft.n=Number(e.target.value));
document.querySelectorAll('[data-mode]').forEach(btn=>btn.addEventListener('click',()=>{draft.mode=btn.dataset.mode;updateSetup();}));
document.querySelectorAll('[data-role]').forEach(btn=>btn.addEventListener('click',()=>{draft.role=btn.dataset.role;updateSetup();}));
$('hintToggle').addEventListener('change',e=>draft.hints=e.target.checked);
$('soundToggle').addEventListener('change',e=>draft.sound=e.target.checked);
$('setupBtn').addEventListener('click',openSetup);
$('startBtn').addEventListener('click',()=>{$('setupDialog').close();startGame(draft);});
$('rulesBtn').addEventListener('click',()=>$('rulesDialog').showModal());
document.querySelectorAll('[data-close]').forEach(btn=>btn.addEventListener('click',()=>$(btn.dataset.close).close()));
function renderRecords(){
  const tb=$('recordsBody');tb.replaceChildren();
  for(const n of SIZES){
    const tr=document.createElement('tr'),a=record(n,'bot','runner'),b=record(n,'bot','chaser');
    [n+' × '+n,a?.best??'—',b?.best??'—',BENCHMARK[n]].forEach((v,i)=>{const td=document.createElement('td');td.textContent=v;if(v==='—')td.className='norecord';if(i===1&&a){td.title=a.played+' completed games';td.classList.toggle('score-good',meetsOptimal(n,'runner',a.best));}if(i===2&&b){td.title=b.played+' completed games';td.classList.toggle('score-good',meetsOptimal(n,'chaser',b.best));}tr.append(td);});tb.append(tr);
  }
  $('storageNote').textContent=storageAvailable?'Only completed games versus the engine count. Rockhopper’s record is maximum complete rounds; Amber’s is minimum capture round.':'Browser storage is unavailable. Scores are only kept in memory until this page closes.';
}
$('recordsBtn').addEventListener('click',()=>{renderRecords();$('recordsDialog').showModal();});
$('clearRecords').addEventListener('click',()=>{if(confirm('Delete all locally saved Ice Melt records?')){records={};writeStorage(STORAGE_RECORDS,records);renderRecords();renderStatus();showToast('Records cleared.');}});
startGame(settings);
