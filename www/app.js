'use strict';
const $ = (s,root=document)=>root.querySelector(s);
const screen=$('#screen');
const SUITS=['♠','♥','♦','♣'], RED=new Set(['♥','♦']), RANKS=Array.from({length:13},(_,i)=>i+1), LABEL={1:'A',11:'J',12:'Q',13:'K'};
let state={page:'menu',selectedGame:'rummy',opponents:3,difficulty:'Normal',round:0,scores:[0,0,0,0],names:['You','Computer 1','Computer 2','Computer 3'],sound:true,selected:-1,hand:[],hands:[],stock:[],discard:[],history:[],lastDiscards:[null,null,null,null],wild:8,turn:0,drawn:false,roundOver:false,groups:[],lastRoundSnapshot:null,undo:null,message:'Choose Stock or Discard to draw a card.'};
function rank(r){return LABEL[r]||String(r)} function label(c){return c[0]==='JOKER'?'★Joker':rank(c[0])+c[1]} function isJoker(c){return c[0]==='JOKER'||c[0]===state.wild} function pts(c){return isJoker(c)?0:([1,11,12,13].includes(c[0])?10:c[0])}
function card(r,s,d=0){return [r,s,d]} function deckNew(){let d=[];for(let n=0;n<2;n++)for(const s of SUITS)for(const r of RANKS)d.push(card(r,s,n));for(let j=0;j<4;j++)d.push(card('JOKER','★',j));return d}
function shuffle(a){for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function sound(kind='tap'){if(!state.sound)return;try{let C=window.AudioContext||window.webkitAudioContext;if(!C)return;let ctx=new C(),o=ctx.createOscillator(),g=ctx.createGain();o.connect(g);g.connect(ctx.destination);o.frequency.value=kind==='win'?760:kind==='error'?180:kind==='deal'?480:600;g.gain.setValueAtTime(.045,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.09);o.start();o.stop(ctx.currentTime+.1);o.onended=()=>ctx.close()}catch(e){}}
function btn(text,fn,cls=''){return `<button class="btn ${cls}" data-act="${fn}">${text}</button>`}
const GAME_MODES=[{id:'rummy',name:'RUMMY',icon:'🃏',desc:'13 cards · Sequences & Sets'},{id:'callbreak',name:'CALL BREAK',icon:'♠️',desc:'Bidding · Tricks'},{id:'teenpatti',name:'TEEN PATTI',icon:'🎴',desc:'3 cards · Hand ranking'},{id:'courtpiece',name:'COURT PIECE',icon:'👑',desc:'Trump · Partnerships'},{id:'325',name:'3–2–5',icon:'🂡',desc:'3 players · Trick targets'},{id:'seep',name:'SEEP',icon:'♦️',desc:'Capture · Counting'},{id:'bluff',name:'BLUFF',icon:'🃏',desc:'Claim · Challenge'},{id:'badamsaat',name:'BADAM SAAT',icon:'7️⃣',desc:'Build sequences from Sevens'}];
function renderMenu(){screen.classList.remove('final-review-screen','game-screen');state.page='menu';document.body.classList.remove('in-game');screen.innerHTML=`<section class="panel hero"><div style="font-size:42px">♠ ♥ ♦ ♣</div><h1>INDIAN PROFESSIONAL RUMMY</h1><div class="powered">INDIAN CARD GAMES</div><p>Choose a game mode to play offline.</p><div class="creator">Created by @cd786hassan</div></section><section class="panel mode-panel"><div class="section-title">SELECT GAME MODE</div><div class="mode-grid">${GAME_MODES.map(g=>`<button class="mode-card ${state.selectedGame===g.id?'selected':''}" data-game="${g.id}" aria-pressed="${state.selectedGame===g.id}"><span class="mode-icon">${g.icon}</span><b>${g.name}</b><small>${g.desc}</small>${state.selectedGame===g.id?'<span class="mode-selected">✓ SELECTED</span>':''}</button>`).join('')}</div><div class="mode-default-note">Default game: <b>RUMMY</b></div></section>${btn('▶ PLAY SELECTED GAME','playselected')}${btn('HOW TO PLAY','rules','soft')}${btn('SCOREBOARD','scoreboard','soft')}${btn((state.sound?'🔊 SOUND: ON':'🔇 SOUND: OFF'),'sound','wine')}`}

/* CALL BREAK: independent 52-card, four-player trick-taking engine.
   Standard rules: 13 cards each, Spades trump, must follow suit,
   highest trump wins; otherwise highest led-suit card wins. */
const cb={active:false,round:0,dealer:0,phase:'bid',turn:0,bidTurn:0,bids:[0,0,0,0],tricks:[0,0,0,0],scores:[0,0,0,0],hands:[[],[],[],[]],trick:[],leadSuit:null,history:[],message:'',roundScores:[[],[],[],[]]};
const CB_SUITS=['♠','♥','♦','♣'],CB_RANKS=Array.from({length:13},(_,i)=>i+2);
function cbCardName(c){return ({11:'J',12:'Q',13:'K',14:'A'}[c.r]||c.r)+c.s}
function cbSort(h){return h.sort((a,b)=>CB_SUITS.indexOf(a.s)-CB_SUITS.indexOf(b.s)||a.r-b.r)}
function cbDeck(){const d=[];for(const su of CB_SUITS)for(const r of CB_RANKS)d.push({s:su,r});for(let i=d.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[d[i],d[j]]=[d[j],d[i]]}return d}
function cbLegal(p){const h=cb.hands[p];if(!cb.trick.length)return h.slice();const suit=cb.trick[0].card.s,follow=h.filter(c=>c.s===suit);return follow.length?follow:h.slice()}
function cbEstimate(h){let n=0;for(const c of h){if(c.s==='♠'&&c.r>=11)n+=c.r===14?1:0.75;else if(c.r===14)n+=0.85;else if(c.r===13)n+=0.45;else if(c.r===12)n+=0.2;}return Math.max(1,Math.min(8,Math.round(n)))}
function cbStart(){cb.active=true;cb.round=1;cb.dealer=0;cb.scores=[0,0,0,0];cb.roundScores=[[],[],[],[]];cbDeal()}
function cbDeal(){const d=cbDeck();cb.hands=[[],[],[],[]];for(let i=0;i<13;i++)for(let p=0;p<4;p++)cb.hands[p].push(d.pop());cb.hands.forEach(cbSort);cb.bids=[0,0,0,0];cb.tricks=[0,0,0,0];cb.trick=[];cb.leadSuit=null;cb.phase='bid';cb.bidTurn=(cb.dealer+1)%4;cb.turn=cb.bidTurn;cb.message='Choose your bid: how many tricks will you win?';cb.history=[];cbRunAI()}
function cbRunAI(){while(cb.phase==='bid'&&cb.bidTurn!==0){const p=cb.bidTurn;cb.bids[p]=cbEstimate(cb.hands[p]);cb.history.push('Player '+(p+1)+' bids '+cb.bids[p]);cb.bidTurn=(p+1)%4;}if(cb.phase==='bid'&&cb.bidTurn===0){cb.message='Your turn to bid.';cbRender();return;}if(cb.phase==='play'&&cb.turn!==0){cbPlayAI();}}
function cbBid(n){if(cb.phase!=='bid'||cb.bidTurn!==0)return;cb.bids[0]=n;cb.history.push('You bid '+n);cb.bidTurn=1;const firstBidder=(cb.dealer+1)%4;while(cb.bidTurn!==firstBidder){const p=cb.bidTurn;cb.bids[p]=cbEstimate(cb.hands[p]);cb.history.push('Player '+(p+1)+' bids '+cb.bids[p]);cb.bidTurn=(p+1)%4;}cb.phase='play';cb.turn=(cb.dealer+1)%4;cb.message='Bidding complete. Play a card; follow suit when possible.';cbRunAI();cbRender()}
function cbPlayCard(p,index){if(cb.phase!=='play'||cb.turn!==p)return;const legal=cbLegal(p),c=cb.hands[p][index];if(!c||!legal.some(x=>x===c)){if(p===0){cb.message='You must follow the suit led if you have one.';cbRender()}return;}cb.hands[p].splice(index,1);cb.trick.push({p,card:c});if(cb.trick.length===1)cb.leadSuit=c.s; if(cb.trick.length<4){cb.turn=(p+1)%4;cb.message=cb.turn===0?'Your turn. Follow suit if possible.':'Computer is thinking…';if(cb.turn!==0)cbPlayAI();else cbRender();return;}let winner=cb.trick[0];for(const x of cb.trick.slice(1)){const a=x.card,b=winner.card;if((a.s==='♠'&&b.s!=='♠')||(a.s===b.s&&a.r>b.r))winner=x;}cb.tricks[winner.p]++;cb.history.push('Trick '+(cb.history.filter(x=>x.startsWith('Trick ')).length+1)+': '+(winner.p===0?'You':'Player '+(winner.p+1))+' won');cb.trick=[];cb.turn=winner.p;if(cb.hands.every(h=>h.length===0)){cbFinishRound();return;}cb.message=(winner.p===0?'You lead':'Player '+(winner.p+1)+' leads')+' the next trick.';if(cb.turn!==0)cbPlayAI();else cbRender()}
function cbPlayAI(){while(cb.phase==='play'&&cb.turn!==0){const p=cb.turn,legal=cbLegal(p);let chosen;if(!cb.trick.length){chosen=legal.slice().sort((a,b)=>(b.s==='♠')-(a.s==='♠')||b.r-a.r)[0]}else{const lead=cb.trick[0].card.s,winning=legal.filter(c=>(c.s==='♠'&&cb.trick.every(x=>x.card.s!=='♠'))||(c.s===cb.trick[0].card.s&&c.r>Math.max(...cb.trick.filter(x=>x.card.s===lead).map(x=>x.card.r))));chosen=winning.length?winning.sort((a,b)=>a.r-b.r)[0]:legal.slice().sort((a,b)=>a.r-b.r)[0];}cbPlayCard(p,cb.hands[p].indexOf(chosen));}}
function cbFinishRound(){cb.phase='result';for(let p=0;p<4;p++){const bid=cb.bids[p],won=cb.tricks[p],score=won>=bid?bid+(won-bid)*0.1:-bid;cb.scores[p]=Number((cb.scores[p]+score).toFixed(1));cb.roundScores[p].push(score);}cb.message='Round '+cb.round+' complete.';cbRender()}
function cbNextRound(){if(cb.round>=5){cb.phase='matchresult';cbRender();return;}cb.dealer=(cb.dealer+1)%4;cb.round++;cbDeal();cbRender()}
function cbRender(){screen.classList.remove('final-review-screen');screen.classList.add('game-screen');state.page='callbreak';const names=['You','Computer 1','Computer 2','Computer 3'];const bidRows=names.map((n,p)=>'<div class="cb-player '+(p===cb.turn?'cb-current':'')+'"><b>'+n+'</b><span>Bid: '+(cb.bids[p]||'—')+'</span><span>Tricks: '+cb.tricks[p]+'</span><span>Score: '+cb.scores[p].toFixed(1)+'</span></div>').join('');const trick=cb.trick.map(x=>'<div class="cb-trick-card"><small>'+(x.p===0?'YOU':'P'+(x.p+1))+'</small>'+cbCardName(x.card)+'</div>').join('');let controls='';if(cb.phase==='bid')controls=cb.bidTurn===0?'<div class="cb-bids"><b>YOUR BID</b>'+Array.from({length:13},(_,i)=>'<button data-cb-bid="'+(i+1)+'">'+(i+1)+'</button>').join('')+'</div>':'<p>Computer bidding…</p>';else if(cb.phase==='play'&&cb.turn===0)controls='<div class="cb-hand">'+cb.hands[0].map((c,i)=>'<button class="cb-card '+(cbLegal(0).includes(c)?'cb-legal':'cb-illegal')+'" data-cb-card="'+i+'">'+cbCardName(c)+'</button>').join('')+'</div><p class="muted">Spades are trump. Follow the lead suit whenever possible.</p>';else if(cb.phase==='play')controls='<p>Computer playing…</p>';else if(cb.phase==='result')controls='<div class="panel"><h3>ROUND '+cb.round+' RESULTS</h3>'+names.map((n,p)=>'<p>'+n+': bid '+cb.bids[p]+', tricks '+cb.tricks[p]+', round score '+cb.roundScores[p][cb.round-1].toFixed(1)+'</p>').join('')+btn(cb.round===5?'VIEW FINAL SCORES':'NEXT ROUND','cbnext')+btn('GAME MENU','menu','blue')+'</div>';else controls='<div class="panel"><h3>CALL BREAK MATCH COMPLETE</h3>'+names.map((n,p)=>'<p>'+n+': '+cb.scores[p].toFixed(1)+'</p>').join('')+btn('PLAY AGAIN','cbstart')+btn('GAME MENU','menu','blue')+'</div>';screen.innerHTML='<section class="panel cb-top"><h2>♠ CALL BREAK</h2><b>ROUND '+cb.round+' / 5 · SPADES = TRUMP</b><p>'+cb.message+'</p></section><section class="panel cb-score">'+bidRows+'</section><section class="panel cb-table"><h3>CURRENT TRICK</h3><div class="cb-trick">'+(trick||'<span>Waiting for lead</span>')+'</div></section><section class="panel cb-controls">'+controls+'</section><div class="cb-footer">'+btn('GAME MENU','menu','blue')+'</div>'}

/* TEEN PATTI: isolated three-card betting engine; no Rummy/Call Break state is reused. */
const tp={phase:'idle',dealer:0,turn:1,hands:[[],[],[],[]],seen:[false,false,false,false],active:[true,true,true,true],chips:[1000,1000,1000,1000],pot:0,boot:10,stake:10,lastBet:0,turns:0,message:'',winner:-1,handNo:0};
const TP_SUITS=['♠','♥','♦','♣'],TP_RANKS=Array.from({length:13},(_,i)=>i+2);
function tpName(c){return ({11:'J',12:'Q',13:'K',14:'A'}[c.r]||c.r)+c.s}
function tpDeck(){const d=[];for(const s of TP_SUITS)for(const r of TP_RANKS)d.push({r,s});for(let i=d.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[d[i],d[j]]=[d[j],d[i]]}return d}
function tpEval(h){
 const v=h.map(c=>c.r).sort((a,b)=>b-a),same=h.every(c=>c.s===h[0].s),uniq=[...new Set(v)];
 const seq=uniq.length===3&&((v[0]-v[1]===1&&v[1]-v[2]===1)||(v[0]===14&&v[1]===3&&v[2]===2));
 const seqHigh=v[0]===14&&v[1]===3&&v[2]===2?15:v[0];
 if(uniq.length===1)return [6,v[0]];
 if(seq&&same)return [5,seqHigh];
 if(seq)return [4,seqHigh];
 if(same)return [3,...v];
 if(uniq.length===2){const pair=v[0]===v[1]?v[0]:v[1]===v[2]?v[1]:v[0];const kicker=v.find(x=>x!==pair);return [2,pair,kicker]}
 return [1,...v];
}
function tpCompare(a,b){const x=tpEval(a),y=tpEval(b);for(let i=0;i<Math.max(x.length,y.length);i++){const d=(x[i]||0)-(y[i]||0);if(d)return d}return 0}
function tpHandName(h){const r=tpEval(h)[0];return ['','High Card','Pair','Colour','Sequence','Pure Sequence','Trail'][r]}
function tpLabel(p){return p===0?'You':'Computer '+p}
function tpAlive(){return tp.active.map((v,i)=>v?i:-1).filter(i=>i>=0)}
function tpPut(p,n){const amount=Math.min(n,tp.chips[p]);tp.chips[p]-=amount;tp.pot+=amount;tp.lastBet=amount}
function tpStart(){tp.phase='play';tp.handNo++;tp.pot=0;tp.active=[true,true,true,true];tp.seen=[false,false,false,false];tp.turn=(tp.dealer+1)%4;tp.turns=0;const d=tpDeck();tp.hands=[[],[],[],[]];for(let i=0;i<3;i++)for(let p=0;p<4;p++)tp.hands[p].push(d.pop());for(let p=0;p<4;p++)tpPut(p,tp.boot);tp.stake=tp.boot;tp.lastBet=tp.boot;tp.winner=-1;tp.message='Your turn: stay blind, look at your cards, or pack.';tpRunAI();tpRender()}
function tpNeed(p){return Math.max(1,tp.seen[p]?tp.stake*2:tp.stake)}
function tpFold(p){tp.active[p]=false;tp.message=tpLabel(p)+' packed.';if(tpAlive().length===1){tpSettle(tpAlive()[0]);return}tpAdvance()}
function tpBet(p,seenAction){
 if(tp.phase!=='play'||tp.turn!==p||!tp.active[p])return;
 if(seenAction)tp.seen[p]=true;
 const amount=tpNeed(p);tpPut(p,amount);tp.stake=tp.seen[p]?Math.max(1,Math.floor(amount/2)):amount;
 tp.message=tpLabel(p)+' chaal: '+amount+' chips.';tp.turns++;
 if(tpAlive().length===2&&p!==0){const next=(p+1)%4;if(tp.active[next]&&next!==0){tpSettle(tpCompare(tp.hands[next],tp.hands[tpAlive().find(x=>x!==next)])>=0?next:tpAlive().find(x=>x!==next));return}}
 tpAdvance();
}
function tpAdvance(){if(tp.phase!=='play')return;const alive=tpAlive();if(alive.length<=1){tpSettle(alive[0]);return}if(tp.turns>=24){let w=alive[0];for(const p of alive.slice(1))if(tpCompare(tp.hands[p],tp.hands[w])>0)w=p;tp.message='Betting limit reached — automatic showdown.';tpSettle(w);return}let n=tp.turn;do{n=(n+1)%4}while(!tp.active[n]);tp.turn=n;if(n===0){tp.message='Your turn. '+(tp.seen[0]?'Seen':'Blind')+' · required chaal '+tpNeed(0)+'.';tpRender()}else tpRunAI()}
function tpRunAI(){let guard=0;while(tp.phase==='play'&&tp.turn!==0&&guard++<8){const p=tp.turn,alive=tpAlive(),v=tpEval(tp.hands[p])[0],strength=v+(tpEval(tp.hands[p])[1]||0)/100;
 if(alive.length===2){const other=alive.find(x=>x!==p);if(tpCompare(tp.hands[p],tp.hands[other])>=0){tpSettle(p)}else{tpFold(p)}return}
 const threshold=p===1?1.45:p===2?1.35:1.55;
 if((v===1&&tp.turns>5)||(v===2&&tp.turns>12)||(tp.chips[p]<tpNeed(p))){tpFold(p);continue}
 if(strength<threshold&&tp.turns>7&&Math.random()<0.35){tpFold(p);continue}
 tpBet(p,false);
 }}
function tpShow(p,other){const cost=Math.min(tp.chips[p],tp.seen[p]?tp.stake*2:tp.stake);tpPut(p,cost);const cmp=tpCompare(tp.hands[p],tp.hands[other]);tpSettle(cmp>0?p:other)}
function tpSettle(w){if(tp.phase!=='play')return;tp.phase='result';tp.winner=w;tp.chips[w]+=tp.pot;tp.message=tpLabel(w)+' wins '+tp.pot+' chips with '+tpHandName(tp.hands[w])+'.';tpRender()}
function tpAction(action){if(tp.phase!=='play'||tp.turn!==0)return;if(action==='look'){tp.seen[0]=true;tp.message='You looked at your cards: '+tp.hands[0].map(tpName).join(' · ');tpRender();return}if(action==='pack'){tpFold(0);return}if(action==='blind'){tpBet(0,false);return}if(action==='seen'){tpBet(0,true);return}if(action==='show'){const alive=tpAlive();if(alive.length!==2)return;const other=alive.find(x=>x!==0);if(tp.seen[0]&&!tp.seen[other])return;tpShow(0,other);return}}
function tpNext(){tp.dealer=(tp.dealer+1)%4;tpStart()}
function tpRender(){
 screen.classList.remove('final-review-screen');screen.classList.add('game-screen');state.page='teenpatti';
 const alive=tpAlive(),me=tp.hands[0]||[],mine=tp.seen[0]||tp.phase==='result';
 const players=[0,1,2,3].map(p=>'<div class="tp-player '+(p===tp.turn&&tp.phase==='play'?'tp-turn':'')+' '+(!tp.active[p]?'tp-folded':'')+'"><b>'+tpLabel(p)+'</b><span>'+(tp.active[p]?'IN HAND':'PACKED')+'</span><span>🪙 '+tp.chips[p]+'</span><small>'+(tp.seen[p]?'SEEN':'BLIND')+'</small></div>').join('');
 const cards=me.map(c=>'<div class="tp-card">'+(mine?'<b>'+tpName(c)+'</b>':'<b>🂠</b>')+'</div>').join('');
 let controls='';
 if(tp.phase==='play'&&tp.turn===0){controls='<div class="tp-actions">'+(tp.seen[0]?'':'<button data-tp="look">👁 LOOK</button>')+(tp.seen[0]?'':'<button data-tp="blind">BLIND · '+tpNeed(0)+'</button>')<button data-tp="seen">CHAAL · '+Math.max(1,tp.stake*2)+'</button><button data-tp="pack">PACK</button>'+(alive.length===2&&(!tp.seen[0]||tp.seen[alive.find(x=>x!==0)])?'<button data-tp="show">SHOW</button>':'')+'</div>'}
 else if(tp.phase==='play')controls='<p>Computer is playing…</p>';
 else controls='<div class="tp-result"><h3>'+(tp.phase==='result'?'🏆 '+tpLabel(tp.winner)+' WINS':'TEEN PATTI')+'</h3>'+[0,1,2,3].map(p=>'<p>'+tpLabel(p)+': '+tp.hands[p].map(tpName).join(' ')+' · '+tpHandName(tp.hands[p])+'</p>').join('')+'<button data-tp="next">▶ NEXT HAND</button><button data-tp="menu">GAME MENU</button></div>';
 screen.innerHTML='<section class="panel tp-head"><h2>🎴 TEEN PATTI</h2><b>HAND '+tp.handNo+' · BOOT '+tp.boot+' · POT '+tp.pot+'</b><p>'+tp.message+'</p></section><section class="panel tp-players">'+players+'</section><section class="panel tp-table"><h3>YOUR THREE CARDS</h3><div class="tp-hand">'+cards+'</div><p>'+(mine?tpHandName(me):'Your cards are face down')+'</p></section><section class="panel tp-controls">'+controls+'</section><div class="tp-foot">'+(tp.phase==='play'?'<button data-tp="menu">GAME MENU</button>':'')+'</div>';
}

function renderModeInfo(id){const g=GAME_MODES.find(x=>x.id===id);if(!g){renderMenu();return;}state.page='modeinfo';const details={callbreak:'Four players receive 13 cards each. Players bid tricks; Spades are trump. You must follow the suit led if possible. Highest trump wins, otherwise highest card of the led suit wins. Make your bid to score it; each extra trick adds 0.1, and a failed bid loses the bid amount.',teenpatti:'3 cards per player · compare Trail, Pure Sequence, Sequence, Colour, Pair and High Card.',courtpiece:'4 players in two partnerships · choose trump and win tricks.', '325':'3 players · 10 cards each · targets are 5, 3 and 2 tricks.',seep:'Capture table cards by matching a card or making a total of 10.',bluff:'Play cards face down, announce a rank and challenge doubtful claims.',badamsaat:'Build four suit sequences outward from the Sevens.'};screen.classList.remove('game-screen','final-review-screen');screen.innerHTML=`<section class="panel"><div class="section-title">${g.icon} ${g.name}</div><p>${details[id]||g.desc}</p><p class="muted">This mode is reserved for its own independent rules and engine. It does not share Rummy game state; gameplay is being added as a separate module.</p>${btn('⬅ BACK TO GAME MENU','menu','blue')}</section>`;}
function renderSetup(){screen.classList.remove('final-review-screen','game-screen');state.page='setup';screen.innerHTML=`<section class="panel"><div class="section-title">NEW GAME</div><p class="muted">Choose how many computer opponents you want.</p><div class="section-title">COMPUTER OPPONENTS</div><div class="choice">${[1,2,3].map(n=>`<button class="${state.opponents===n?'active':''}" data-op="${n}">${n} Computer${n>1?'s':''}</button>`).join('')}</div><p class="muted">${state.opponents+1} players total, including you.</p><div class="section-title" style="margin-top:18px">DIFFICULTY</div><div class="choice">${['Easy','Normal','Hard'].map(n=>`<button class="${state.difficulty===n?'active':''}" data-diff="${n}">${n}</button>`).join('')}</div><p class="muted">Easy: relaxed · Normal: balanced · Hard: more careful card choices.</p>${btn('▶ START GAME','start')}${btn('⬅ BACK','menu','blue')}</section>`}
function renderRules(){screen.classList.remove('final-review-screen','game-screen');state.page='rules';screen.innerHTML=`<section class="panel"><div class="section-title">HOW TO PLAY</div><p><b>1. Draw:</b> On your turn take one card from Stock or the top of Discard.</p><p><b>2. Discard:</b> Select a card and tap Discard. You should finish your turn with 13 cards.</p><p><b>3. Valid declaration:</b> Arrange all 13 cards into groups with at least two sequences and at least one pure sequence.</p><p><span class="tag pure">PURE SEQUENCE</span> Three or more consecutive natural cards of the same suit. No printed Joker substitution.</p><p><span class="tag impure">IMPURE SEQUENCE</span> Same-suit run completed using a Joker.</p><p><span class="tag set">SET</span> Three or four cards of the same rank, using different natural suits; Jokers can fill missing cards.</p><p><b>Wild Joker:</b> All cards of the selected wild rank act as Jokers. Printed Jokers also act as Jokers. Wild-rank cards may keep their natural rank in a pure sequence.</p><p><b>Scoring:</b> Winner gets 0 penalty points. Other hands are scored for unmatched cards; maximum penalty is 80.</p><p class="muted">This is an offline casual version. Some house rules and scoring details may differ from other Rummy apps.</p>${btn('⬅ BACK','menu','blue')}</section>`}
function renderScore(){screen.classList.remove('final-review-screen','game-screen');state.page='scoreboard';screen.innerHTML=`<section class="panel"><div class="section-title">SCOREBOARD</div>${state.names.map((n,i)=>`<div class="result-row"><span>${esc(n)}</span><span class="score">${state.scores[i]||0} penalty points</span></div>`).join('')}${state.lastRoundSnapshot?btn('🃏 VIEW LAST ROUND · ALL PLAYERS’ CARDS','viewcards','soft'):''}${state.round>0?btn('▶ PLAY NEXT ROUND','next'):''}${btn('⬅ BACK TO MENU','menu','blue')}</section>`}
function renderLastRoundCards(){
  if(!state.lastRoundSnapshot){renderScore();return;}
  state.page='roundcards';
  const snap=state.lastRoundSnapshot, players=snap.players||[];
  if(!players.length){renderScore();return;}
  if(!Number.isInteger(state.lastRoundViewIndex))state.lastRoundViewIndex=0;
  state.lastRoundViewIndex=Math.max(0,Math.min(state.lastRoundViewIndex,players.length-1));
  const pi=state.lastRoundViewIndex, p=players[pi], hand=p.hand||[], groups=p.groups||[];
  const groupByIndex={}, groupTitles={pure:'PURE SEQ',impure:'IMPURE SEQ',set:'SET'};
  const reviewPalette=[
    ['#087A2D','#BDF5C9','#075D25'],['#0759B5','#C9E2FF','#06458A'],
    ['#A64B00','#FFE0B2','#7A3500'],['#7B2CBF','#E9D5FF','#5A189A'],
    ['#B51F48','#FFD6E0','#8D1637'],['#087E8B','#C9F4F4','#075E66'],
    ['#8A6D00','#FFF3A6','#655000'],['#4F5D75','#DDE3EE','#354052']
  ];
  groups.forEach((g,gi)=>{
    const palette=reviewPalette[gi%reviewPalette.length];
    (g.indices||[]).forEach(i=>{if(groupByIndex[i]===undefined)groupByIndex[i]={kind:g.kind,num:gi+1,palette};});
  });
  const cardsHtml=hand.map((c,i)=>{
    const g=groupByIndex[i], kind=g?.kind||'loose';
    const labelText=g?`${groupTitles[g.kind]||g.kind.toUpperCase()} ${g.num}`:'UNMATCHED';
    const palette=g?.palette||['#B9AAB5','#FFFEFF','#332833'];
    const style=`--review-edge:${palette[0]};--review-face:${palette[1]};--review-ink:${palette[2]}`;
    return `<div class="final-card-tile ${kind}" style="${style}"><div class="final-card-face">${cardHtml(c,-1)}</div><div class="final-card-label">${labelText}</div></div>`;
  }).join('');
  const used=new Set();groups.forEach(g=>(g.indices||[]).forEach(i=>used.add(i)));
  const loose=hand.filter((c,i)=>!used.has(i));
  const points=loose.reduce((sum,c)=>sum+pts(c),0);
  const groupNames=groups.map((g,i)=>`${groupTitles[g.kind]||String(g.kind).toUpperCase()} ${i+1}`);
  screen.classList.remove('game-screen');
  screen.classList.add('final-review-screen');
  screen.innerHTML=`<section class="final-board-shell">
    <header class="final-board-heading">FINAL BOARD · ${players.length} PLAYER${players.length===1?'':'S'}</header>
    <div class="final-board-meta">WILD JOKER: ${rank(snap.wild)} <span>•</span> ROUND ${snap.round}</div>
    <div class="final-board-nav">${btn('◀ PREVIOUS','prevplayer','blue')}${btn('NEXT PLAYER ▶','nextplayer','blue')}</div>
    <div class="final-board-player"><div class="final-board-player-name">${p.winner?'🏆 ':''}${esc(p.name)}</div><div class="final-board-player-score">${hand.length} CARDS <span>•</span> ${p.score} PENALTY POINTS</div></div>
    <div class="final-cards-grid">${cardsHtml}</div>
    <div class="final-board-groups"><b>GROUPS:</b> ${groupNames.length?groupNames.map(esc).join(', '):'NONE DETECTED'}</div>
    <div class="final-board-unmatched">UNMATCHED CARDS: ${loose.length} <span>•</span> THEIR POINTS: ${points}</div>
    <div class="final-board-penalty">${loose.length?'Penalty cards: '+loose.map(label).map(esc).join(', '):'Penalty cards: None — all cards are grouped'}</div>
    <div class="final-board-actions">${btn('⬅ BACK TO RESULT','backresult','blue')}${btn('▶ PLAY NEXT ROUND','next','green')}${btn('⌂ MAIN MENU','menu','wine')}</div>
  </section>`;
  const prev=screen.querySelector('[data-act="prevplayer"]'), next=screen.querySelector('[data-act="nextplayer"]');
  if(prev)prev.disabled=pi===0;if(next)next.disabled=pi===players.length-1;
}
function renderLastRoundResult(){
  const snap=state.lastRoundSnapshot;if(!snap){renderScore();return;}
  state.page='result';screen.classList.remove('game-screen','final-review-screen');
  screen.innerHTML=`<section class="panel hero"><div style="font-size:42px">${snap.players.some(p=>p.winner&&p.name==='You')?'🏆':'♠'}</div><h1>ROUND ${snap.round} RESULTS</h1><p>Wild Joker: ${rank(snap.wild)}</p></section><section class="panel"><div class="section-title">ROUND RESULTS</div>${snap.players.map(p=>`<div class="result-row"><span>${esc(p.name)} ${p.winner?'🏆':''}</span><span class="score">${p.score} points</span></div>`).join('')}</section>${btn('🃏 VIEW ALL PLAYERS’ CARDS','viewcards','soft')}${btn('VIEW SCOREBOARD','scoreboard','soft')}${btn('▶ PLAY NEXT ROUND','next')}${btn('MAIN MENU','menu','blue')}`;
}
function startRound(){state.round++;state.names=['You',...Array.from({length:state.opponents},(_,i)=>`Computer ${i+1}`)];state.scores=Array.from({length:state.names.length},(_,i)=>state.scores[i]||0);let d=shuffle(deckNew());state.wild=1+Math.floor(Math.random()*13);state.hands=state.names.map(()=>[]);for(let i=0;i<13;i++)for(const h of state.hands)h.push(d.pop());state.stock=d;state.discard=[state.stock.pop()];state.history=[`Opening card: ${label(state.discard[0])}`];state.lastDiscards=Array.from({length:state.names.length},()=>null);state.turn=0;state.drawn=false;state.roundOver=false;state.selected=-1;state.groups=[];state.message='Draw one card from Stock or Discard.';state.page='game';renderGame();}
function cardHtml(c,i,cls=''){let isred=RED.has(c[1])?'red':'';let isprint=c[0]==='JOKER';return `<div class="card ${isred} ${cls}" data-card="${i}" title="${label(c)}"><span class="corner">${isprint?'JOKER':rank(c[0])}</span><span class="rank">${isprint?'★':rank(c[0])}</span><span class="suit">${c[1]}</span><span class="corner-suit">${c[1]}</span></div>`}
function renderGame(){screen.classList.remove('final-review-screen');state.page='game';document.body.classList.add('in-game');const you=state.hands[0]||[];let groupMap={};for(const g of state.groups)for(const i of g.indices)groupMap[i]=g.kind;let hand=you.map((c,i)=>cardHtml(c,i,`${state.selected===i?'selected':''} ${groupMap[i]?'group-'+groupMap[i]:''}`)).join('');let allNames=state.names.map((n,i)=>`<div class="playerbox ${i===0?'youbox':''}"><b>${i===0?'YOU':'♟ '+esc(n)}</b><span>${state.hands[i]?.length||0} cards</span><small>${state.scores[i]||0} pts</small></div>`).join('');const lastSlots=[3,2,1,0].map(i=>{const c=(state.lastDiscards||[])[i];const nm=i===0?'YOU':`CPU-${i}`;return `<div class="traycell last-discard"><b>${nm}</b>${c?cardHtml(c,-1):'<div class="card back">—</div>'}<small>${c?'Last discard':'No discard yet'}</small></div>`}).join('');screen.classList.add('game-screen');screen.innerHTML=`<section class="status-panel"><div class="gamebar"><span class="pill turn-pill">ROUND ${state.round} · TURN ${state.turn+1}</span><span class="pill wild-pill">WILD JOKER: ${rank(state.wild)}</span><button class="new-game-inline" data-act="newgame">NEW GAME</button></div><div class="playerrow">${allNames}</div><div class="turnmessage">${esc(state.message)}</div></section><section class="hand-panel panel"><div class="hand-title"><span>YOUR HAND · ${you.length} CARDS</span></div><div class="hand">${hand}</div></section><section class="table-panel panel"><div class="tabletray">${lastSlots}<div class="traycell waste"><b>WASTE</b><button data-act="discard" class="wastebtn" aria-label="Discard selected card" title="Discard selected card">🗑</button><small>Discard selected</small></div></div><div class="actions">${btn('TAKE DISCARD','pick','soft')}${btn(`DRAW STOCK · ${state.stock.length} CARDS`,'stock','')}${btn('SORT CARDS','sort','sort-blue')}${btn('HINT','hint','hint-green')}${btn('↶','undo','undo-icon')}${btn('DECLARE','declare','declare-green')}</div><div class="extra-actions">${btn('DISCARD SELECTED','discard','wine')}${btn('NEW GAME','newgame','blue')}</div></section>`;}

// Generate every index combination of the requested size. The sorting,
// hint and declaration validators all depend on this helper.
function combos(n, size, callback) {
 const picked=[];
 function walk(start) {
  if (picked.length===size) { callback(picked.slice()); return; }
  const need=size-picked.length;
  for (let i=start; i<=n-need; i++) { picked.push(i); walk(i+1); picked.pop(); }
 }
 if (Number.isInteger(n) && Number.isInteger(size) && size>0 && n>=size) walk(0);
}

function isNaturalSet(cards){return cards.length>=3&&cards.length<=4&&cards.every(c=>Number.isInteger(c[0]))&&new Set(cards.map(c=>c[0])).size===1&&new Set(cards.map(c=>c[1])).size===cards.length;}
function groupKind(cards){if(cards.length<3||cards.length>4)return null;let printed=cards.filter(c=>c[0]==='JOKER'),wilds=cards.filter(isJoker),fixed=cards.filter(c=>!isJoker(c));const consecutive=(v,n)=>v.length===n&&new Set(v).size===n&&v.slice().sort((a,b)=>a-b).every((x,i,a)=>i===0||x===a[i-1]+1);
// Natural identity always wins: a wild-rank card may still be used as its printed card.
if(!printed.length&&cards.every(c=>c[1]===cards[0][1])){let r=cards.map(c=>c[0]);if(r.every(Number.isInteger)){let low=r.map(x=>x===1?1:x),high=r.map(x=>x===1?14:x);if(consecutive(low,cards.length)||consecutive(high,cards.length))return 'pure'}}
// Recognize a genuine same-rank set before treating wild-rank cards as substitutions.
if(!printed.length&&isNaturalSet(cards))return 'set';
if(fixed.length&&new Set(fixed.map(c=>c[1])).size===1&&fixed.every(c=>Number.isInteger(c[0]))){let vals=fixed.map(c=>c[0]);if(new Set(vals).size===vals.length){let variants=[vals.map(r=>r===1?14:r)];if(vals.includes(1))variants.push(vals.map(r=>r===1?1:r));for(let v of variants)for(let st=1;st<=14-cards.length;st++){let run=Array.from({length:cards.length},(_,i)=>st+i);if(v.every(x=>run.includes(x))&&run.filter(x=>!v.includes(x)).length===wilds.length)return 'impure'}}}
if(fixed.length&&new Set(fixed.map(c=>c[0])).size===1&&new Set(fixed.map(c=>c[1])).size===fixed.length)return 'set';if(wilds.length===cards.length)return 'set';return null}
function getGroups(hand){
// Match the original Python game's group selection: maximize covered cards,
// then prefer pure sequence, impure sequence, and finally sets.
const candidates=[];
for(let size of [3,4])combos(hand.length,size,inds=>{
 const kind=groupKind(inds.map(i=>hand[i]));
 if(kind)candidates.push({indices:inds.slice(),kind,mask:inds.reduce((m,i)=>m|(1<<i),0),priority:kind==='pure'?35:(kind==='set'&&isNaturalSet(inds.map(i=>hand[i]))?35:(kind==='impure'?20:10))});
});
const n=hand.length,full=(1<<n)-1,memo=new Map();
const byCard=Array.from({length:n},()=>[]);
for(const g of candidates)for(const i of g.indices)byCard[i].push(g);
function solve(mask){
 if(mask===full)return {covered:0,quality:0,groups:[]};
 if(memo.has(mask))return memo.get(mask);
 let i=0;while(mask&(1<<i))i++;
 let rest=solve(mask|(1<<i));
 let best={covered:rest.covered,quality:rest.quality,groups:rest.groups};
 for(const g of byCard[i]){
  if(g.mask&mask)continue;
  const tail=solve(mask|g.mask),candidate={covered:tail.covered+g.indices.length,quality:tail.quality+g.priority*g.indices.length,groups:[...tail.groups,{indices:g.indices,kind:g.kind}]};
  if(candidate.covered>best.covered||(candidate.covered===best.covered&&candidate.quality>best.quality))best=candidate;
 }
 memo.set(mask,best);return best;
}
return solve(0).groups.sort((a,b)=>(({pure:0,impure:1,set:2}[a.kind])-({pure:0,impure:1,set:2}[b.kind]))||Math.min(...a.indices)-Math.min(...b.indices)||a.indices.length-b.indices.length);
}
function validHand(hand){if(hand.length!==13)return false;let gs=getGroups(hand),by=Array.from({length:13},()=>[]);gs.forEach(g=>g.indices.forEach(i=>by[i].push(g)));let memo=new Set();function solve(mask,seq,pure){if(mask===8191)return seq>=2&&pure;let key=mask+'|'+seq+'|'+pure;if(memo.has(key))return false;memo.add(key);let i=0;while(mask&(1<<i))i++;for(let g of by[i]){let m=g.indices.reduce((x,j)=>x|(1<<j),0);if(mask&m)continue;if(solve(mask|m,seq+(['pure','impure'].includes(g.kind)?1:0),pure||g.kind==='pure'))return true}return false}return solve(0,0,false)}
function sortHand(){
 const hand=state.hands[0];
 if(!Array.isArray(hand)||!hand.length){state.message='No cards to sort.';renderGame();return;}
 const original=hand.map(c=>JSON.stringify(c)).sort();
 try {
  const priority={pure:0,impure:1,set:2};
  const candidates=getGroups(hand).filter(g=>g&&Array.isArray(g.indices)).slice().sort((a,b)=>(priority[a.kind]??9)-(priority[b.kind]??9)||b.indices.length-a.indices.length||Math.min(...a.indices)-Math.min(...b.indices));
  const groups=[],claimed=new Set();
  for(const g of candidates){const inds=[...new Set(g.indices)].sort((a,b)=>a-b);if(inds.length<3||inds.length>4||inds.some(i=>!Number.isInteger(i)||i<0||i>=hand.length)||inds.some(i=>claimed.has(i)))continue;const kind=groupKind(inds.map(i=>hand[i]));if(!kind||kind!==g.kind)continue;groups.push({kind,indices:inds});inds.forEach(i=>claimed.add(i));}
  const rankValue=c=>c[0]===1?14:(c[0]==='JOKER'?0:Number(c[0]));const suitValue=c=>{const n=SUITS.indexOf(c[1]);return n<0?99:n;};
  function sequenceOrder(cards){const fixed=cards.filter(c=>!isJoker(c)),wilds=cards.filter(isJoker);if(!fixed.length)return cards.slice().sort((a,b)=>rankValue(a)-rankValue(b)||suitValue(a)-suitValue(b)||(a[2]||0)-(b[2]||0));const variants=[fixed.map(rankValue)];if(fixed.some(c=>c[0]===1))variants.push(fixed.map(c=>c[0]===1?1:Number(c[0])));for(const vals of variants){for(let st=1;st<=14-cards.length;st++){const run=Array.from({length:cards.length},(_,i)=>st+i);if(!vals.every(v=>run.includes(v)))continue;const missing=run.filter(v=>!vals.includes(v));if(missing.length!==wilds.length)continue;const byRank=new Map();fixed.forEach(c=>byRank.set(rankValue(c),c));const pool=wilds.slice();const arranged=run.map(v=>byRank.has(v)?byRank.get(v):pool.shift());if(arranged.every(Boolean))return arranged;}}return cards.slice().sort((a,b)=>rankValue(a)-rankValue(b)||suitValue(a)-suitValue(b)||(a[2]||0)-(b[2]||0));}
  function groupSortKey(g){const cards=g.indices.map(i=>hand[i]);if(g.kind==='pure'||g.kind==='impure'){const run=sequenceOrder(cards);return [priority[g.kind],suitValue(run[0]),rankValue(run[0]),cards.length];}const natural=cards.filter(c=>!isJoker(c));return [priority.set,natural.length?rankValue(natural[0]):99,natural.length?suitValue(natural[0]):99,cards.length];}
  groups.sort((a,b)=>{const x=groupSortKey(a),y=groupSortKey(b);for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]-y[i];return 0;});
  const ordered=[],sortedGroups=[],used=new Set();
  for(const g of groups){let cards=g.indices.map(i=>hand[i]);if(g.kind==='pure'||g.kind==='impure')cards=sequenceOrder(cards);else cards.sort((a,b)=>Number(a[0]==='JOKER')-Number(b[0]==='JOKER')||Number(a[0]===state.wild)-Number(b[0]===state.wild)||suitValue(a)-suitValue(b)||rankValue(a)-rankValue(b)||(a[2]||0)-(b[2]||0));ordered.push(...cards);g.indices.forEach(i=>used.add(i));sortedGroups.push({kind:g.kind,signatures:cards.map(c=>JSON.stringify(c))});}
  ordered.push(...hand.filter((c,i)=>!used.has(i)).sort((a,b)=>Number(isJoker(a))-Number(isJoker(b))||suitValue(a)-suitValue(b)||rankValue(a)-rankValue(b)||(a[2]||0)-(b[2]||0)));
  const after=ordered.map(c=>JSON.stringify(c)).sort();if(ordered.length!==hand.length||JSON.stringify(after)!==JSON.stringify(original))throw new Error('Card integrity check failed');
  state.hands[0]=ordered;state.groups=[];let pos=0;for(const g of sortedGroups){const indices=[];for(const sig of g.signatures){let idx=-1;for(let i=pos;i<ordered.length;i++){if(JSON.stringify(ordered[i])===sig){idx=i;break;}}if(idx<0)break;indices.push(idx);pos=idx+1;}if(indices.length===g.signatures.length)state.groups.push({kind:g.kind,indices});}
  state.message=groups.length ? 'Cards sorted: pure sequences first, then impure sequences and sets.' : 'Cards sorted by suit and rank. No complete groups found yet.';
 }catch(err){state.hands[0]=hand.slice();state.groups=[];state.message='Sorting could not complete safely. Your cards have been kept unchanged.';}
 state.selected=-1;sound();renderGame();
}

function draw(which){if(state.turn!==0||state.roundOver)return;if(state.drawn){state.message='You already drew a card. Discard one card first.';renderGame();return}state.undo={hand:state.hands[0].map(c=>c.slice()),stock:state.stock.slice(),discard:state.discard.slice(),history:state.history.slice(),lastDiscards:(state.lastDiscards||[]).map(c=>c?c.slice():null),drawn:state.drawn,selected:state.selected};let c;if(which==='stock'){if(!state.stock.length){state.message='Stock is empty. Take the top discard card.';renderGame();return}c=state.stock.pop()}else{if(!state.discard.length)return;c=state.discard.pop()}state.hands[0].push(c);state.drawn=true;state.selected=-1;state.message=`You drew ${label(c)}. Select a card and discard it.`;sound('deal');renderGame()}
function discardSelected(){if(state.turn!==0||state.roundOver)return;if(!state.drawn){state.message='Draw a card before discarding.';renderGame();return}if(state.selected<0||state.selected>=state.hands[0].length){state.message='Select one card to discard.';renderGame();return}let c=state.hands[0].splice(state.selected,1)[0];state.discard.push(c);state.history.push(`You discarded ${label(c)}`);state.lastDiscards[0]=c.slice();state.selected=-1;state.drawn=false;state.groups=[];if(state.hands[0].length===13&&validHand(state.hands[0])){state.message='Your hand appears valid. You can declare now.'}else state.message='Your turn is complete.';renderGame();if(state.stock.length===0&&state.discard.length<1){finishRound(-1,'Stock ended')}else setTimeout(cpuTurn,500)}
function cpuTurn(){if(state.roundOver)return;let p=1;while(p<state.hands.length){let h=state.hands[p];let drawn;if(state.discard.length&&Math.random()<(state.difficulty==='Hard'?.55:.35))drawn=state.discard.pop();else drawn=state.stock.pop();if(!drawn){finishRound(-1,'Stock ended');return}h.push(drawn);let drop=chooseDrop(h);let c=h.splice(drop,1)[0];state.discard.push(c);state.history.push(`${state.names[p]} discarded ${label(c)}`);state.lastDiscards[p]=c.slice();if(validHand(h)){finishRound(p,'Valid declaration');return}p++}state.message='Your turn. Draw one card from Stock or Discard.';state.turn=0;renderGame()}
function chooseDrop(hand){let best=0,bestScore=-1e9;for(let i=0;i<hand.length;i++){let c=hand[i],score=-pts(c);if(isJoker(c))score-=60;for(let j=0;j<hand.length;j++)if(i!==j){let d=hand[j];if(c[1]===d[1]&&Math.abs((c[0]===1?14:c[0])-(d[0]===1?14:d[0]))<=2)score+=4;if(c[0]===d[0])score+=3;if(isJoker(d))score+=4}if(state.difficulty==='Easy')score+=Math.random()*4;else if(state.difficulty==='Hard')score+=Math.random();if(score>bestScore){bestScore=score;best=i}}return best}
function scoreHand(hand){if(hand.length!==13)return Math.min(80,hand.reduce((s,c)=>s+pts(c),0));const gs=getGroups(hand),by=Array.from({length:13},()=>[]),values=hand.map(pts),memo=new Map();for(const g of gs){const mask=g.indices.reduce((m,i)=>m|(1<<i),0);for(const i of g.indices)by[i].push({mask,kind:g.kind})}const full=8191;function solve(mask,hasPure){const key=mask+'|'+hasPure;if(memo.has(key))return memo.get(key);if(mask===full)return {pen:0,pure:hasPure};let i=0;while(mask&(1<<i))i++;let r=solve(mask|(1<<i),hasPure);let best={pen:r.pen+values[i],pure:r.pure};for(const g of by[i]){if(mask&g.mask)continue;const q=solve(mask|g.mask,hasPure||g.kind==='pure');if(q.pure&&q.pen<best.pen)best={pen:q.pen,pure:q.pure}}memo.set(key,best);return best}const result=solve(0,false);return Math.min(80,result.pure?result.pen:values.reduce((a,b)=>a+b,0))}
function finishRound(winner,reason){if(state.roundOver)return;state.roundOver=true;let rows=state.names.map((n,i)=>({name:n,score:i===winner?0:scoreHand(state.hands[i]||[]),winner:i===winner}));state.lastRoundSnapshot={round:state.round,wild:state.wild,players:state.names.map((name,i)=>{const hand=(state.hands[i]||[]).map(c=>c.slice());return {name,hand,groups:getGroups(hand).map(g=>({kind:g.kind,indices:g.indices.slice()})),score:rows[i].score,winner:i===winner};})};rows.forEach((r,i)=>state.scores[i]=(state.scores[i]||0)+r.score);state.page='result';screen.innerHTML=`<section class="panel hero"><div style="font-size:42px">${winner===0?'🏆':'♠'}</div><h1>${winner===0?'YOU WIN!':winner>0?esc(state.names[winner]+' WINS'): 'ROUND OVER'}</h1><p>${esc(reason)}</p></section><section class="panel"><div class="section-title">ROUND RESULTS</div>${rows.map(r=>`<div class="result-row"><span>${esc(r.name)} ${r.winner?'🏆':''}</span><span class="score">${r.score} points</span></div>`).join('')}</section>${btn('▶ PLAY NEXT ROUND','next')}${btn('🃏 VIEW ALL PLAYERS’ CARDS','viewcards','soft')}${btn('VIEW SCOREBOARD','scoreboard','soft')}${btn('MAIN MENU','menu','blue')}`;sound(winner===0?'win':'tap')}
function declare(){if(state.turn!==0||state.roundOver)return;if(state.hands[0].length!==13){state.message='You need exactly 13 cards to declare. Discard one card first.';renderGame();return}if(validHand(state.hands[0]))finishRound(0,'Valid declaration');else{state.message='Invalid declaration. Need 2 sequences including at least 1 pure sequence.';sound('error');renderGame()}}
function hint(){let g=getGroups(state.hands[0]);state.groups=g;state.message=g.length?`Found ${g.length} possible groups. Check that every card is covered by two sequences (one pure) and sets.`:'No complete groups detected yet. Try sorting and look for same-suit runs or same-rank sets.';renderGame()}
function showDiscardHistory(){const entries=(state.history||[]).slice().reverse();const body=entries.length?entries.map((item,i)=>`<div class="history-entry"><span>${entries.length-i}.</span><span>${esc(item)}</span></div>`).join(''):'<p class="muted">No discard history yet.</p>';const d=document.createElement('div');d.className='dialogback';d.innerHTML=`<div class="dialog history-dialog"><h2>DISCARD HISTORY</h2><div class="history-list">${body}</div><div class="choice"><button id="history-close" class="active">CLOSE</button></div></div>`;document.body.appendChild(d);$('#history-close',d).onclick=()=>d.remove();}
function newGameAsk(){dialog('NEW GAME CONFIRMATION','Your current round will be abandoned. Do you want to start a new game?',()=>renderSetup())}
function dialog(title,msg,yes){let d=document.createElement('div');d.className='dialogback';d.innerHTML=`<div class="dialog"><h2>${esc(title)}</h2><p>${esc(msg)}</p><div class="choice"><button id="no">CANCEL</button><button id="yes" class="active">YES, NEW GAME</button></div></div>`;document.body.appendChild(d);$('#no',d).onclick=()=>d.remove();$('#yes',d).onclick=()=>{d.remove();yes()}}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function handleAction(a){switch(a){case'menu':renderMenu();break;case'cbnext':cbNextRound();break;case'cbstart':cbStart();break;case'tpstart':tpStart();break;case'tpnext':tpNext();break;case'setup':renderSetup();break;case'rules':renderRules();break;case'scoreboard':renderScore();break;case'viewcards':state.lastRoundViewIndex=0;renderLastRoundCards();break;case'prevplayer':state.lastRoundViewIndex=Math.max(0,(state.lastRoundViewIndex||0)-1);renderLastRoundCards();break;case'nextplayer':state.lastRoundViewIndex=Math.min((state.lastRoundSnapshot?.players?.length||1)-1,(state.lastRoundViewIndex||0)+1);renderLastRoundCards();break;case'backresult':renderLastRoundResult();break;case'sound':state.sound=!state.sound;renderMenu();break;case'playselected':if(state.selectedGame==='rummy')renderSetup();else if(state.selectedGame==='callbreak')cbStart();else if(state.selectedGame==='teenpatti')tpStart();else renderModeInfo(state.selectedGame);break;case'start':startRound();break;case'stock':draw('stock');break;case'pick':if(!state.discard.length){state.message='Discard pile is empty.';renderGame()}else{draw('discard')}break;case'history':showDiscardHistory();break;case'discard':discardSelected();break;case'sort':sortHand();break;case'declare':declare();break;case'hint':hint();break;case'newgame':newGameAsk();break;case'next':dialog('Play next round?','Start a fresh round with a new deal?',startRound);break;case'undo':if(state.undo&&state.drawn){state.hands[0]=state.undo.hand.map(c=>c.slice());state.stock=state.undo.stock.slice();state.discard=state.undo.discard.slice();state.history=state.undo.history.slice();state.lastDiscards=(state.undo.lastDiscards||[]).map(c=>c?c.slice():null);state.drawn=state.undo.drawn;state.selected=state.undo.selected;state.undo=null;state.message='Last draw undone.';renderGame()}else{state.message='Undo is available only before you discard.';renderGame()}break}}
let lastActionAt=0;screen.addEventListener('click',e=>{const target=e.target instanceof Element?e.target:null;if(!target)return;let cbBidBtn=target.closest('[data-cb-bid]');if(cbBidBtn){cbBid(Number(cbBidBtn.dataset.cbBid));return}let cbCardBtn=target.closest('[data-cb-card]');if(cbCardBtn){cbPlayCard(0,Number(cbCardBtn.dataset.cbCard));return}let tpBtn=target.closest('[data-tp]');if(tpBtn){const action=tpBtn.dataset.tp;if(action==='next')tpNext();else if(action==='menu')renderMenu();else tpAction(action);return}let gm=target.closest('[data-game]');if(gm){state.selectedGame=gm.dataset.game;renderMenu();return}let op=target.closest('[data-op]');if(op){state.opponents=Number(op.dataset.op);renderSetup();return}let df=target.closest('[data-diff]');if(df){state.difficulty=df.dataset.diff;renderSetup();return}const b=target.closest('button[data-act]');if(b){e.preventDefault();e.stopPropagation();const now=Date.now();if(now-lastActionAt<250)return;lastActionAt=now;handleAction(b.dataset.act);sound();return}const c=target.closest('[data-card]');if(c&&state.page==='game'){const i=Number(c.dataset.card);if(i>=0&&state.turn===0&&!state.roundOver){state.selected=state.selected===i?-1:i;state.message=state.selected<0?'Select a card, or draw from Stock/Discard.':`Selected ${label(state.hands[0][i])}. Draw first if needed, then tap the WASTE icon to discard.`;sound();renderGame()}return}});
renderMenu();
