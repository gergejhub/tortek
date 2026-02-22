/* VillámEdző: Törtek — no deps
   Update:
   - Practice mode auto-advances levels: 1 -> 2 -> 3 (persists in localStorage)
   - Problems expanded to 200
*/
"use strict";

const $ = (sel, root=document) => root.querySelector(sel);
const $$ = (sel, root=document) => Array.from(root.querySelectorAll(sel));

const Screens = { home: $("#screenHome"), game: $("#screenGame"), result: $("#screenResult") };

function showScreen(name){
  Object.values(Screens).forEach(s => s.classList.remove("active"));
  Screens[name].classList.add("active");
  window.scrollTo({top:0, behavior:"instant"});
}

/* --------------------------- Storage --------------------------- */
const STORE_KEY = "tortekTrainer.v2";

function cryptoSafeSeed(){
  try{
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] >>> 0;
  }catch{
    return (Date.now() & 0xffffffff) >>> 0;
  }
}

const defaultState = () => ({
  score: 0, streak: 0, bestStreak: 0, solved: 0,
  // coach/manual level selection:
  settings: { level: 1, sound: true, haptics: true },
  // practice auto-progression:
  practiceLevel: 1,
  deck: { seed: cryptoSafeSeed(), usedIds: [], position: 0 }
});

function loadState(){
  try{
    const raw = localStorage.getItem(STORE_KEY);
    if(!raw) return defaultState();
    const s = JSON.parse(raw);
    if(!s || typeof s !== "object") return defaultState();
    if(!s.settings) s.settings = defaultState().settings;
    if(!Number.isFinite(s.practiceLevel)) s.practiceLevel = 1;
    if(!s.deck) s.deck = defaultState().deck;
    // clamp
    s.settings.level = Math.min(3, Math.max(1, Number(s.settings.level) || 1));
    s.practiceLevel = Math.min(3, Math.max(1, Number(s.practiceLevel) || 1));
    return s;
  }catch{ return defaultState(); }
}

let State = loadState();
function saveState(){ localStorage.setItem(STORE_KEY, JSON.stringify(State)); }

/* --------------------------- Random / shuffle --------------------------- */
function mulberry32(seed){
  let t = seed >>> 0;
  return function(){
    t += 0x6D2B79F5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffleInPlace(arr, rng){
  for(let i=arr.length-1; i>0; i--){
    const j = Math.floor(rng() * (i+1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

/* --------------------------- Fractions --------------------------- */
function gcd(a,b){ a=Math.abs(a); b=Math.abs(b); while(b){ [a,b]=[b,a%b]; } return a||1; }
function normFrac(n,d){
  if(d===0) throw new Error("0 nevező");
  if(d<0){ n=-n; d=-d; }
  const g=gcd(n,d);
  return [n/g, d/g];
}
function parseFractionInput(text){
  const t=(text||"").trim().replace(/\s+/g," ");
  if(!t) return null;

  const mixed=t.match(/^(-?\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if(mixed){
    const w=parseInt(mixed[1],10), a=parseInt(mixed[2],10), b=parseInt(mixed[3],10);
    if(b===0) return null;
    const sign=w<0?-1:1, absw=Math.abs(w);
    return normFrac(sign*(absw*b+a), b);
  }

  const frac=t.match(/^(-?\d+)\s*\/\s*(\d+)$/);
  if(frac){
    const n=parseInt(frac[1],10), d=parseInt(frac[2],10);
    if(d===0) return null;
    return normFrac(n,d);
  }

  const integer=t.match(/^(-?\d+)$/);
  if(integer) return [parseInt(integer[1],10), 1];

  return null;
}
function fracToPretty(n,d){
  const sign=n<0?"-":"";
  n=Math.abs(n);
  if(n>=d){
    const w=Math.floor(n/d), r=n%d;
    if(r===0) return sign+String(w);
    return sign+`${w} ${r}/${d}`;
  }
  return sign+`${n}/${d}`;
}
function sameFraction(a,b){ return a && b && a[0]===b[0] && a[1]===b[1]; }

/* --------------------------- Data loading --------------------------- */
let Problems=[], DeckOrder=[];
async function loadProblems(){
  const res=await fetch("data/problems.json",{cache:"no-store"});
  if(!res.ok) throw new Error("Nem sikerült betölteni a feladatokat.");
  Problems=await res.json();
  if(!Array.isArray(Problems) || Problems.length<50) throw new Error("Hibás feladat-adatbázis.");
}

/* --------------------------- Deck (no repeats) --------------------------- */
function ensureDeck(){
  if(!Problems.length) return;
  if(!Array.isArray(DeckOrder) || DeckOrder.length!==Problems.length){
    const rng=mulberry32(State.deck.seed>>>0);
    DeckOrder=Problems.map((_,i)=>i);
    shuffleInPlace(DeckOrder,rng);
  }
  if(State.deck.position>=Problems.length){
    State.deck.seed=cryptoSafeSeed();
    State.deck.position=0;
    State.deck.usedIds=[];
    const rng=mulberry32(State.deck.seed>>>0);
    DeckOrder=Problems.map((_,i)=>i);
    shuffleInPlace(DeckOrder,rng);
  }
}
function nextProblem(filterFn){
  ensureDeck();
  for(let steps=0; steps<Problems.length; steps++){
    const pos=(State.deck.position+steps)%Problems.length;
    const idx=DeckOrder[pos];
    const p=Problems[idx];
    if(filterFn(p)){
      State.deck.position=pos+1;
      State.deck.usedIds.push(idx);
      saveState();
      return {p, idx};
    }
  }
  const idx=DeckOrder[State.deck.position%Problems.length];
  const p=Problems[idx];
  State.deck.position+=1;
  State.deck.usedIds.push(idx);
  saveState();
  return {p, idx};
}

/* --------------------------- Game session --------------------------- */
const Game={
  mode:null, targetCount:10, timeLeft:60, timerId:null,
  current:null, index:0, correct:0, wrong:0, bestStreak:0, mistakes:[],
  completed:false,
  activeLevel:1,
};

function resetGame(){
  Game.mode=null; Game.targetCount=10; Game.timeLeft=60;
  if(Game.timerId) clearInterval(Game.timerId);
  Game.timerId=null;
  Game.current=null; Game.index=0; Game.correct=0; Game.wrong=0; Game.bestStreak=0; Game.mistakes=[];
  Game.completed=false;
  Game.activeLevel=1;
}

function modeLabel(mode){
  switch(mode){
    case "practice": return `Gyakorlás (Szint ${Game.activeLevel})`;
    case "challenge": return "Kihívás (60 mp)";
    case "test": return "Mini-dolgozat (10)";
    case "coach": return `Tanár-mód (Szint ${Game.activeLevel})`;
    default: return "—";
  }
}

function levelHint(level){
  if(level===1) return "Tipp: azonos nevező? Akkor a nevező marad, a számlálók dolgoznak. 🧮";
  if(level===2) return "Tipp: a nevezők “rokonok” — keresd a közös nevezőt gyorsan! 🪄";
  return "Tipp: K.K.N., átnevezés, művelet, egyszerűsítés… mint egy négyes combo! 🎮";
}

function problemToText(p){
  const [aN,aD]=p.a, [bN,bD]=p.b, op=p.op==="add"?"+":"−";
  return `${aN}/${aD} ${op} ${bN}/${bD} = ?`;
}

function currentLevelForMode(mode){
  if(mode==="practice") return State.practiceLevel;
  if(mode==="coach") return State.settings.level;
  return null;
}

function problemMatchesMode(p){
  if(Game.mode==="test") return true;
  if(Game.mode==="challenge") return p.level<=2;
  // practice/coach: filtered by activeLevel
  return p.level===Game.activeLevel;
}

function startMode(mode){
  resetGame();
  Game.mode=mode;

  const level = currentLevelForMode(mode);
  Game.activeLevel = level ?? 1;

  Game.targetCount=(mode==="test")?10:(mode==="practice"?12:(mode==="coach"?8:9999));
  Game.timeLeft=60;

  $("#timerChip").hidden=(mode!=="challenge");
  $("#hudMode").textContent=modeLabel(mode);
  $("#hudScore").textContent=String(State.score);
  $("#hudStreak").textContent=String(State.streak);
  $("#feedback").textContent=""; $("#feedback").className="feedback";

  showScreen("game");
  loadNextProblem();

  if(mode==="challenge"){
    $("#hudTimer").textContent=String(Game.timeLeft);
    Game.timerId=setInterval(()=> {
      Game.timeLeft-=1;
      $("#hudTimer").textContent=String(Game.timeLeft);
      if(Game.timeLeft<=0) endGame("Lejárt az idő! ⏱️");
    },1000);
  }
}

function loadNextProblem(){
  Game.index+=1;

  // Natural completion (non-challenge)
  if(Game.mode!=="challenge" && Game.index>Game.targetCount){
    Game.completed=true;
    endGame("Kész a kör! 🎉");
    return;
  }

  const {p, idx}=nextProblem(problemMatchesMode);
  Game.current={p, idx};

  $("#hudIndex").textContent=(Game.mode==="challenge") ? `#${Game.correct+Game.wrong+1}` : `${Game.index}/${Game.targetCount}`;
  $("#problemLevel").textContent=`SZINT ${p.level}`;
  $("#problemText").textContent=problemToText(p);
  $("#problemHint").textContent=levelHint(p.level);

  $("#hudMode").textContent=modeLabel(Game.mode);

  $("#answerInput").value=""; $("#answerInput").focus();
}

/* --------------------------- Feedback / scoring --------------------------- */
function playBeep(ok){
  if(!State.settings.sound) return;
  try{
    const ctx=new (window.AudioContext||window.webkitAudioContext)();
    const o=ctx.createOscillator(); const g=ctx.createGain();
    o.type="sine"; o.frequency.value=ok?740:220;
    o.connect(g); g.connect(ctx.destination);
    g.gain.setValueAtTime(0.001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime+0.02);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime+0.16);
    o.start(); o.stop(ctx.currentTime+0.18);
  }catch{}
}
function haptic(ms=35){ if(State.settings.haptics && "vibrate" in navigator) navigator.vibrate(ms); }
function setFeedback(kind,msg){ const f=$("#feedback"); f.className="feedback "+kind; f.textContent=msg; }

function updateHomeHUD(){
  $("#homeScore").textContent=String(State.score);
  $("#homeStreak").textContent=String(State.streak);
  $("#homeSolved").textContent=String(State.solved);
}

function markSolved(correct){
  State.solved+=1;
  if(correct){
    State.streak+=1;
    State.bestStreak=Math.max(State.bestStreak, State.streak);
    Game.bestStreak=Math.max(Game.bestStreak, State.streak);
    const lvl=Game.current.p.level||1;
    State.score += 10 + (lvl-1)*3;
    Game.correct+=1;
    playBeep(true); haptic(20);
  }else{
    State.streak=0; Game.wrong+=1;
    playBeep(false); haptic(60);
  }
  saveState();
  $("#hudScore").textContent=String(State.score);
  $("#hudStreak").textContent=String(State.streak);
  updateHomeHUD();
}

function showExplanation(){
  const p=Game.current?.p; if(!p) return;
  const dlg=$("#dlgExplain");
  $("#explainBody").innerHTML=p.explanation||"<p>Nincs magyarázat.</p>";
  if(typeof dlg.showModal==="function") dlg.showModal();
}

function escapeHtml(s){
  return String(s).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#039;" }[c]));
}

function maybeAdvancePracticeLevel(){
  if(Game.mode!=="practice") return;
  if(!Game.completed) return; // only when finished naturally
  if(State.practiceLevel < 3){
    State.practiceLevel += 1;
    saveState();
  }
}

function endGame(title){
  if(Game.timerId) clearInterval(Game.timerId);
  Game.timerId=null;

  // practice level progression (1->2->3) AFTER completion
  maybeAdvancePracticeLevel();

  $("#resScore").textContent=String(State.score);
  $("#resCorrect").textContent=String(Game.correct);
  $("#resWrong").textContent=String(Game.wrong);
  $("#resBestStreak").textContent=String(Game.bestStreak);

  const total=Game.correct+Game.wrong;
  const acc=total?Math.round((Game.correct/total)*100):0;

  let comment=`<b>${title}</b><br>`;
  if(Game.mode==="practice" && Game.completed){
    const nxt = State.practiceLevel;
    comment += `Gyakorlás szint: <b>${Math.min(3, Game.activeLevel)}</b> → következő folytatás: <b>Szint ${nxt}</b>. `;
  }
  if(total){
    comment += `Pontosság: <b>${acc}%</b>. `;
    comment += (acc>=90) ? "Ez már “dolgozat‑biztos” szint. 😎"
            : (acc>=70) ? "Jó úton vagy! Még pár kör, és meglesz. 💪"
                        : "Semmi gond — a logika most épül. Menjünk még! 🧱";
  }else{
    comment += "Nem oldottál meg feladatot ebben a körben.";
  }
  $("#resComment").innerHTML=comment;

  const wrap=$("#mistakes"); wrap.innerHTML="";
  if(Game.mistakes.length===0){
    wrap.innerHTML=`<div class="muted">Hibátlan! A hibák most szabadságon vannak. 🏖️</div>`;
  }else{
    for(const m of Game.mistakes){
      const div=document.createElement("div");
      div.className="mistake";
      div.innerHTML = `
        <div class="q">${escapeHtml(m.q)}</div>
        <div class="a">Te: <b>${escapeHtml(m.your)}</b> • Helyes: <b>${escapeHtml(m.right)}</b></div>
        <div class="a muted">${m.explanation}</div>
      `;
      wrap.appendChild(div);
    }
  }
  showScreen("result");
}

/* --------------------------- Events --------------------------- */
function wireHome(){ $$(".mode").forEach(btn => btn.addEventListener("click", ()=>startMode(btn.dataset.mode))); }

function wireGame(){
  $("#answerForm").addEventListener("submit", (e)=>{ e.preventDefault(); checkAnswer(); });
  $("#btnExplain").addEventListener("click", ()=>showExplanation());
  $("#btnSkip").addEventListener("click", ()=>{
    setFeedback("warn","Ugrás! De a matek emlékezni fog… 😄");
    markSolved(false);
    if(Game.mode==="coach") showExplanation();
    setTimeout(loadNextProblem,250);
  });
  $("#btnEnd").addEventListener("click", ()=>{
    // manual end doesn't advance practice level
    Game.completed=false;
    endGame("Befejezted. 👍");
  });
  $("#btnCloseExplain").addEventListener("click", ()=>$("#dlgExplain").close());
  $("#btnGotIt").addEventListener("click", ()=>$("#dlgExplain").close());
}

function wireResult(){
  $("#btnPlayAgain").addEventListener("click", ()=>startMode(Game.mode||"practice"));
  $("#btnBackHome").addEventListener("click", ()=>showScreen("home"));
}

function wireDrawer(){
  const drawer=$("#drawer");
  const open=()=>{ drawer.classList.add("open"); drawer.setAttribute("aria-hidden","false"); };
  const close=()=>{ drawer.classList.remove("open"); drawer.setAttribute("aria-hidden","true"); };
  $("#btnMenu").addEventListener("click", open);
  $("#btnCloseDrawer").addEventListener("click", close);
  $("#drawerBackdrop").addEventListener("click", close);

  const sync=()=>$$(".seg").forEach(b=>b.classList.toggle("active", Number(b.dataset.level)===Number(State.settings.level)));
  sync();
  $$(".seg").forEach(b=>b.addEventListener("click", ()=>{ State.settings.level=Math.min(3, Math.max(1, Number(b.dataset.level)||1)); saveState(); sync(); }));

  $("#toggleSound").checked=!!State.settings.sound;
  $("#toggleHaptics").checked=!!State.settings.haptics;
  $("#toggleSound").addEventListener("change", e=>{ State.settings.sound=!!e.target.checked; saveState(); });
  $("#toggleHaptics").addEventListener("change", e=>{ State.settings.haptics=!!e.target.checked; saveState(); });

  $("#btnResetProgress").addEventListener("click", ()=>{
    if(!confirm("Biztosan törlöd a haladást? (pont, streak, pakli, gyakorlás szint)")) return;
    State=defaultState(); DeckOrder=[]; saveState(); updateHomeHUD();
    alert("Kész! Új lap, új matek. 🧽");
  });
}

function checkAnswer(){
  const p=Game.current?.p; if(!p) return;
  const input=$("#answerInput").value;
  const parsed=parseFractionInput(input);
  if(!parsed){
    setFeedback("warn","Ezt nem tudtam törtnek olvasni. Írd így: 3/4 vagy 1 1/2");
    haptic(40); return;
  }
  const right=normFrac(p.answer[0], p.answer[1]);
  const ok=sameFraction(parsed, right);

  if(ok){
    setFeedback("good","Helyes! ✅ A logika beégett, mint a pirítós. 🍞");
    markSolved(true);
    if(Game.mode==="coach") showExplanation();
    setTimeout(loadNextProblem,260);
  }else{
    setFeedback("bad",`Nem egészen. ❌ Helyes: ${fracToPretty(right[0], right[1])}`);
    markSolved(false);
    Game.mistakes.push({ q: problemToText(p), your: input.trim()||"—", right: fracToPretty(right[0], right[1]), explanation: p.explanation||"" });
    if(Game.mode==="coach") showExplanation();
  }
}

/* --------------------------- Init --------------------------- */
async function init(){
  updateHomeHUD();
  wireHome(); wireGame(); wireResult(); wireDrawer();
  try{ await loadProblems(); ensureDeck(); }
  catch(err){ alert("Hiba a feladatok betöltésekor: " + (err?.message||err)); }

  if("serviceWorker" in navigator){
    try{ await navigator.serviceWorker.register("sw.js"); }catch{}
  }
}
init();
