// V9.3.2 Clean Smooth Gameplay - stable Stage 1 answers + compact live results
const TEAM_SESSION="sufaraaTeamSessionFirebaseV4";
const stages=[
  {id:"intro1",title:"اجمعوا الكنوز",icon:"🥇",max:250,stage:"stage1"},
  {id:"intro2",title:"فتشوا الكتب",icon:"🥈",max:300,stage:"stage2"},
  {id:"intro3",title:"على المحك",icon:"🥉",max:380,stage:"stage3"},
  {id:"intro4",title:"اثبتوا بالحق",icon:"🏅",max:435,stage:"stage4"}
];
const stage2Types=["matching","complete","correct","truefalse"];
let session=JSON.parse(sessionStorage.getItem(TEAM_SESSION)||"{}");
let teamName=session.teamName||"";
let team=null, unsubTeam=null, unsubActive=null, unsubLocks=null, unsubTurn=null, activeStage3=null, stage3Locks={}, stage3Turn={team:null,index:0};
let timerInt=null;
let stage1Runtime={running:false,remaining:null,lastKey:null};
const $=id=>document.getElementById(id);
let isPaused=false, warningPlayed=false, lastCountdownAt=0;
let audioCtx=null;
let lastSeenScore=null;
function unlockAudio(){try{audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)(); if(audioCtx.state==='suspended')audioCtx.resume();}catch(e){}}
function tone(freq=660,duration=0.07,type='sine',gain=0.018){try{unlockAudio(); if(!audioCtx)return; const o=audioCtx.createOscillator(), g=audioCtx.createGain(); o.type=type; o.frequency.value=freq; g.gain.value=gain; o.connect(g); g.connect(audioCtx.destination); o.start(); g.gain.exponentialRampToValueAtTime(0.0001,audioCtx.currentTime+duration); o.stop(audioCtx.currentTime+duration);}catch(e){}}
function sound(kind){
  if(kind==='hover') tone(520,.045,'sine',.010);
  if(kind==='click') tone(650,.055,'triangle',.020);
  if(kind==='congrats'){tone(520,.10,'sine',.035); setTimeout(()=>tone(720,.12,'triangle',.032),90); setTimeout(()=>tone(940,.16,'sine',.03),210)}
}
function bindUiSounds(){document.addEventListener('pointerover',e=>{if(e.target.closest('button,.btn,.stage,.answer,.match-left,.match-right'))sound('hover')},{passive:true});document.addEventListener('click',e=>{if(e.target.closest('button,.btn,.stage,.answer,.match-left,.match-right'))sound('click')},{passive:true});}
function ensureOverlay(id,html){let el=$(id); if(!el){el=document.createElement('div'); el.id=id; document.body.appendChild(el);} el.innerHTML=html; return el;}
function showPauseOverlay(show){let el=$('pauseOverlay'); if(show){el=ensureOverlay('pauseOverlay','<div class="pause-box"><div class="icon-3d big">⏸️</div><h2>المسابقة متوقفة مؤقتًا</h2><p>يرجى انتظار الميسر لاستئناف اللعب.</p></div>'); el.className='pause-overlay active';}else if(el){el.className='pause-overlay';}}
function showCountdown(stageId,done){done();}
function showAchievement(stageId,next){const title={stage1:'المرحلة الأولى',stage2:'المرحلة الثانية',stage3:'المرحلة الثالثة',stage4:'المرحلة الرابعة'}[stageId]||'المرحلة'; const pts=team?.stageScores?.[stageId]||0; const el=ensureOverlay('achievementOverlay',`<div class="achievement-card"><div class="icon-3d trophy">🏆</div><h2>أحسنتم!</h2><p>أنهيتم ${title} وجمعتم <b>${pts}</b> نقطة.</p><button class="btn" id="achContinue">متابعة</button></div>`); el.className='achievement-overlay active'; sound('congrats'); setTimeout(()=>{$('achContinue')?.focus()},50); $('achContinue').onclick=()=>{el.className='achievement-overlay'; page(next,false)};}
function launchConfetti(){const wrap=document.createElement('div');wrap.className='confetti-wrap';document.body.appendChild(wrap);for(let i=0;i<55;i++){const c=document.createElement('span');c.style.left=Math.random()*100+'%';c.style.animationDelay=(Math.random()*1.3)+'s';c.style.setProperty('--x',(Math.random()*120-60)+'px');wrap.appendChild(c);}setTimeout(()=>wrap.remove(),4200)}

const teamId=n=>encodeURIComponent((n||"").trim());
const safeDecode=x=>{try{return decodeURIComponent(String(x||""))}catch(e){return String(x||"")}};
const sameTeam=(a,b)=>{
  const A=String(a||""), B=String(b||"");
  if(!A||!B)return false;
  return A===B || safeDecode(A)===B || A===teamId(B) || safeDecode(A)===safeDecode(B);
};
const myTeamDocId=()=>teamId(teamName);
const teamRef=()=>db.collection("teams").doc(myTeamDocId());
const shuffle=a=>[...a].sort(()=>Math.random()-.5);
// V9.3.1: Stable shuffle for Stage 1 so answer buttons do not jump/reorder during timer/team updates.
function hashSeed(str){let h=2166136261;for(let i=0;i<String(str).length;i++){h^=String(str).charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
function seededShuffle(arr,seedText){const out=[...arr];let seed=hashSeed(seedText);for(let i=out.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=seed%(i+1);[out[i],out[j]]=[out[j],out[i]];}return out;}
const norm=x=>(x||"").trim().replace(/[ًٌٍَُِّْـ]/g,"").replace(/أ|إ|آ/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").replace(/\s+/g," ");
function initTeamData(t){
  const base={name:teamName,score:0,stageScores:{stage1:0,stage2:0,stage3:0,stage4:0},current:"intro1",done:[],finished:false,progress:{stage1:{i:0,startedAt:0,remaining:300,ended:false},stage2:{answered:{},roles:{},matching:{}},stage3:{answered:{}},stage4:{i:0,streak:0,ended:false}},answerLog:[],players:[]};
  const out=Object.assign({},base,t||{});
  out.stageScores=Object.assign({},base.stageScores,(t||{}).stageScores||{});
  const pr=(t||{}).progress||{};
  out.progress={stage1:Object.assign({},base.progress.stage1,pr.stage1||{}),stage2:Object.assign({},base.progress.stage2,pr.stage2||{}),stage3:Object.assign({},base.progress.stage3,pr.stage3||{}),stage4:Object.assign({},base.progress.stage4,pr.stage4||{})};
  out.progress.stage2.answered=Object.assign({},base.progress.stage2.answered,(pr.stage2||{}).answered||{});
  out.progress.stage2.roles=Object.assign({},base.progress.stage2.roles,(pr.stage2||{}).roles||{});
  out.progress.stage3.answered=Object.assign({},base.progress.stage3.answered,(pr.stage3||{}).answered||{});
  return out;
}
function showApp(){ $("loginScreen").classList.add("hidden"); $("appScreen").classList.remove("hidden"); const old=document.getElementById("editTeamInfoBtn"); if(old)old.remove(); }
function ensurePlayerEditButton(){/* V9.4.4: تم إلغاء تعديل الاسم من طرف المتسابق فقط. التعديل متاح من لوحة الميسر. */}
async function editTeamInfo(){alert('تعديل الأسماء متاح من لوحة الميسر فقط.');}
function showScorePop(delta){if(!delta)return;const el=document.createElement('div');el.className='score-pop '+(delta>0?'plus':delta<0?'minus':'zero');el.textContent=(delta>0?'+':'')+delta+' نقطة';document.body.appendChild(el);setTimeout(()=>el.classList.add('show'),20);setTimeout(()=>el.remove(),1800);}
function makeLog(stage,question,selected,correct,ok,points,meta="",playerName="الفريق"){return {stage,question,selected,correct,ok,points,meta,playerName,time:new Date().toLocaleString('ar')}}
async function patchTeam(data){await teamRef().set(data,{merge:true})}
async function patchStage1Progress(fields){
  const payload={};
  Object.keys(fields||{}).forEach(k=>payload[`progress.stage1.${k}`]=fields[k]);
  if(Object.keys(payload).length) await teamRef().set(payload,{merge:true});
}
async function changeScore(delta,stage,log,extra={}){await db.runTransaction(async tx=>{const ref=teamRef(), snap=await tx.get(ref);let t=initTeamData(snap.data());t.score=Math.max(0,(t.score||0)+delta);t.stageScores=t.stageScores||{};t.stageScores[stage]=Math.max(0,(t.stageScores[stage]||0)+delta);t.answerLog=t.answerLog||[];if(log)t.answerLog.push(log);Object.assign(t,extra);tx.set(ref,t,{merge:true});});}
function renderNav(){if(!$('stageNav')||!team)return;$("stageNav").innerHTML=stages.map(s=>{let cls="stage ";if((team.done||[]).includes(s.stage))cls+="done";else if(team.current===s.id||team.current===s.stage)cls+="active";else cls+="locked";return `<button class="${cls}" data-id="${s.id}"><span class="icon-3d">${s.icon}</span> ${s.title}</button>`}).join("");document.querySelectorAll("#stageNav button").forEach(b=>b.onclick=()=>{if(b.classList.contains("locked")||b.classList.contains("done"))return;page(b.dataset.id,false)});$("homeCards").innerHTML=stages.map(s=>{let open=team.current===s.id||team.current===s.stage, done=(team.done||[]).includes(s.stage);return `<div class="mini-card"><h3><span class="icon-3d">${s.icon}</span> ${s.title}</h3><p>الحد الأقصى: ${s.max} نقطة</p><span class="badge ${done?'green':''}">${done?'منتهية':open?'مفتوحة':'مقفلة'}</span></div>`}).join("")}
function renderFinal(){if($("finalText")&&team)$("finalText").innerText=`مبارك لفريق ${team.name}! لقد أنهيتم المسابقة وجمعتم ${team.score||0} نقطة. شكرًا لمشاركتكم الرائعة.`}
function activatePage(id, animated = true) {
  const next = $(id);
  if (!next) return;
  const current = document.querySelector(".page.active");
  if (animated && current && current !== next) {
    current.classList.add("v93-exit");
    setTimeout(() => {
      current.classList.remove("active", "v93-exit");
      next.classList.add("active");
      renderCurrentPage(id);
    }, 160);
  } else {
    document.querySelectorAll(".page").forEach(p => p.classList.remove("active", "v93-exit"));
    next.classList.add("active");
    renderCurrentPage(id);
  }
}
function renderCurrentPage(id) {
  if (id === "stage1") render1();
  if (id === "stage2") render2();
  if (id === "stage3") render3();
  if (id === "stage4") render4();
  if (id === "final") renderFinal();
}
function updateUI(){
  if(!team)return;
  $("teamTitle").innerText=`فريق: ${team.name}`;
  $("score").innerText=team.score||0;
  renderNav();
  const cur=team.current||"intro1";
  if(cur&&$(cur))activatePage(cur,false);
}
function saveSession(){sessionStorage.setItem(TEAM_SESSION,JSON.stringify(session));}
function listenTeam(){
  if(unsubTeam)unsubTeam();
  unsubTeam=teamRef().onSnapshot(doc=>{
    if(!doc.exists){
      if(team){ return; }
      sessionStorage.removeItem(TEAM_SESSION);
      $("loginScreen").classList.remove("hidden");
      $("appScreen").classList.add("hidden");
      return;
    }
    const incoming=initTeamData(doc.data());
    if(lastSeenScore!==null && Number(incoming.score||0)!==Number(lastSeenScore||0)){showScorePop(Number(incoming.score||0)-Number(lastSeenScore||0));}
    lastSeenScore=Number(incoming.score||0);
    team=incoming;
    showApp();
    updateUI();
  },err=>{alert("تعذر الاتصال بقاعدة البيانات. تأكد من Firestore Rules.");console.error(err);});

  db.collection("meta").doc("control").onSnapshot(doc=>{
    const d=doc.data()||{}; const r=Number(d.resetAt||0); isPaused=!!d.paused; showPauseOverlay(isPaused);
    if(session.resetAt===undefined || session.resetAt===null){
      session.resetAt=r;
      saveSession();
      return;
    }
    if(r && r>Number(session.resetAt||0)){
      session.resetAt=r;
      saveSession();
      sessionStorage.removeItem(TEAM_SESSION);
      clearInterval(timerInt);
      location.reload();
    }
  },err=>console.error(err));
  listenActiveStage3();
}
function listenActiveStage3(){
  if(unsubActive)unsubActive();
  if(unsubLocks)unsubLocks();
  unsubActive=db.collection('meta').doc('activeStage3').onSnapshot(doc=>{
    const d=doc.data()||{};
    activeStage3=d.id?{id:d.id,team:d.team,teamName:d.teamName,answered:false}:null;
    if(team?.current==='stage3')render3();
  },e=>console.error(e));
  unsubLocks=db.collection('stage3Locks').onSnapshot(snap=>{
    stage3Locks={};
    snap.forEach(d=>stage3Locks[d.id]={id:d.id,...d.data()});
    if(activeStage3 && stage3Locks[activeStage3.id]?.answered) activeStage3=null;
    if(team?.current==='stage3')render3();
  },e=>console.error(e));
  if(unsubTurn)unsubTurn();
  unsubTurn=db.collection('meta').doc('stage3Turn').onSnapshot(doc=>{stage3Turn=Object.assign({team:null,index:0},doc.data()||{});if(team?.current==='stage3')render3();},e=>console.error(e));
}
function page(id,setCurrent=true){
  if(!$(id))return;
  activatePage(id,true);
  if(setCurrent)patchTeam({current:id});
}
async function finishStage(done,next){clearInterval(timerInt);let doneArr=Array.from(new Set([...(team.done||[]),done]));await patchTeam({done:doneArr,current:next});showAchievement(done,next)}
async function finishAll(){let doneArr=Array.from(new Set([...(team.done||[]),"stage4"]));await patchTeam({done:doneArr,finished:true,current:"final"});setTimeout(()=>{renderFinal(); launchConfetti();},300)}
function markOnly(btn,ok){btn.classList.add('answer-locked'); btn.closest('.answers')?.querySelectorAll('button,input').forEach(el=>el.disabled=true)}
function playerNames(){return (team.players||[]).map(p=>p.name).filter(Boolean)}
async function login(){
  const btn=$("loginBtn");
  const name=$("teamNameInput").value.trim();
  const players=[$("p1").value,$("p2").value,$("p3").value,$("p4").value].map(x=>x.trim());
  if(!name)return alert("اكتب اسم الفريق");
  if(players.some(x=>!x))return alert("اكتب أسماء اللاعبين الأربعة");
  try{
    if(btn){btn.disabled=true;btn.textContent="جاري الدخول...";}
    teamName=name;
    let currentResetAt=0;
    try{
      const controlDoc=await db.collection("meta").doc("control").get();
      currentResetAt=Number(controlDoc.data()?.resetAt||0);
    }catch(_){ currentResetAt=0; }
    session={teamName:name,resetAt:currentResetAt};
    saveSession();
    const ref=db.collection("teams").doc(teamId(name));
    const doc=await ref.get();
    let base=doc.exists?initTeamData(doc.data()):initTeamData({name,players:players.map((p,i)=>({name:p,order:i+1}))});
    base.name=name;
    base.players=players.map((p,i)=>({name:p,order:i+1}));
    if(!base.current)base.current="intro1";
    await ref.set(base,{merge:true});
    team=base;
    showApp();
    updateUI();
    listenTeam();
  }catch(e){
    console.error(e);
    alert("لم يتم الدخول. تأكد من تفعيل Firestore Rules ومن اتصال الإنترنت.");
  }finally{
    if(btn){btn.disabled=false;btn.textContent="البدء";}
  }
}
async function startStage(id){
  const intro={stage1:"intro1",stage2:"intro2",stage3:"intro3",stage4:"intro4"}[id];
  let doneArr=Array.from(new Set([...(team.done||[]),intro]));
  let extra={done:doneArr,current:id};
  if(id==='stage1'&&!team.progress?.stage1?.startedAt)extra.progress=Object.assign({},team.progress,{stage1:{i:0,startedAt:Date.now(),remaining:300,ended:false}});
  if(id==='stage4'&&!team.progress?.stage4)extra.progress=Object.assign({},team.progress,{stage4:{i:0,streak:0,ended:false}});
  await patchTeam(extra);if(id==='stage3')ensureStage3Turn().catch(console.error);page(id,false);
}
// Stage 1
let stage1Busy=false;
let stage1PendingAdvance=false;
let stage1LocalI=null;
let stage1LocalKey=null;
let stage1TimerSaveBusy=false;
let stage1LastSavedRemaining=null;

function render1(){
  const p=team.progress?.stage1||{i:0,startedAt:Date.now(),remaining:300,ended:false};
  if(p.ended){clearInterval(timerInt);stage1Runtime.running=false;return finishStage('stage1','intro2');}
  const key=String(p.startedAt||'stage1');

  // V9.3.2: one timer only. Timer sync writes only remaining/ended,
  // so Firebase cannot roll the question index back and freeze Stage 1.
  if(!stage1Runtime.running || stage1Runtime.lastKey!==key){
    clearInterval(timerInt);
    stage1Runtime={running:true,remaining:Number.isFinite(Number(p.remaining))?Number(p.remaining):300,lastKey:key};
    stage1LastSavedRemaining=stage1Runtime.remaining;
    stage1LocalI=Number(p.i||0);
    stage1LocalKey=key;
    timerTick(stage1Runtime.remaining);
    timerInt=setInterval(()=>{
      if(isPaused)return;
      stage1Runtime.remaining=Math.max(0,(stage1Runtime.remaining??300)-1);
      timerTick(stage1Runtime.remaining);

      const shouldSave=(stage1Runtime.remaining%10===0 || stage1Runtime.remaining<=15) && stage1LastSavedRemaining!==stage1Runtime.remaining;
      if(shouldSave && !stage1TimerSaveBusy){
        stage1TimerSaveBusy=true;
        stage1LastSavedRemaining=stage1Runtime.remaining;
        patchStage1Progress({remaining:stage1Runtime.remaining}).catch(console.error).finally(()=>{stage1TimerSaveBusy=false;});
      }

      if(stage1Runtime.remaining<=0){
        clearInterval(timerInt);
        stage1Runtime.running=false;
        patchStage1Progress({remaining:0,ended:true}).then(()=>finishStage('stage1','intro2'));
      }
    },1000);
  }else{
    timerTick((stage1Runtime.remaining??Number(p.remaining)??300));
  }

  showQ1();
}

function timerTick(sec){const el=$("timer1"); if(!el)return; el.innerText=String(Math.floor(sec/60)).padStart(2,"0")+":"+String(sec%60).padStart(2,"0"); el.classList.toggle('timer-danger',sec<=30); if(sec<=30 && sec>0 && sec%5===0 && !warningPlayed){warningPlayed=true; setTimeout(()=>warningPlayed=false,1200)}}

function showQ1(){
  const p=team.progress?.stage1||{i:0};
  const remoteI=Number(p.i||0);
  const currentKey=String((team.progress?.stage1||{}).startedAt||'stage1');
  if(stage1LocalKey!==currentKey){stage1LocalKey=currentKey;stage1LocalI=remoteI;}
  if(stage1LocalI===null || remoteI>stage1LocalI)stage1LocalI=remoteI;
  const i=Math.max(remoteI,Number(stage1LocalI||0));
  const total=Math.min(50,DATA.stage1.length);
  if(i>=total)return patchStage1Progress({ended:true}).then(()=>finishStage('stage1','intro2'));
  const q=DATA.stage1[i];
  $("count1").innerText=`سؤال ${i+1} من 50`;
  $("q1").innerText=q.q;
  $("progress1").style.width=(i/50*100)+"%";

  const answersBox=$("a1");
  const qKey=String(i);
  if(answersBox.dataset.qIndex!==qKey){
    stage1Busy=false;
    stage1PendingAdvance=false;
    answersBox.dataset.qIndex=qKey;
    const stableOptions=seededShuffle(q.options,`${teamName}|stage1|${i}|${q.q}`);
    answersBox.innerHTML=stableOptions.map(o=>`<button class="answer" data-a="${o}">${o}</button>`).join("");
    document.querySelectorAll("#a1 .answer").forEach(b=>b.onclick=()=>answerStage1(b,i,q,p));
  }
}

async function answerStage1(btn,i,q,p){
  if(stage1Busy || stage1PendingAdvance)return;
  stage1Busy=true;
  stage1PendingAdvance=true;
  const ok=btn.dataset.a===q.answer;

  // V9.3.3: in Stage 1 we do NOT reveal whether the answer is correct or wrong.
  // The selected answer gets only a neutral pending style, then the game moves on.
  btn.classList.add('stage1-selected');
  document.querySelectorAll('#a1 .answer').forEach(x=>x.disabled=true);
  const pts=ok?5:0;
  const remaining=stage1Runtime.remaining??(()=>{const secText=($('timer1')?.innerText||'05:00').split(':');return (Number(secText[0]||0)*60)+Number(secText[1]||0);})();
  const nextI=i+1;
  stage1LocalI=nextI;
  stage1LocalKey=String((team.progress?.stage1||{}).startedAt||'stage1');

  // Optimistic local move: the game continues immediately even if network/Firebase is slow.
  setTimeout(()=>{
    if(!team?.progress?.stage1)return;
    if((team.progress.stage1.i||0)<=i){
      stage1LocalI=nextI;
      team.progress.stage1=Object.assign({},team.progress.stage1,{i:nextI,remaining});
      stage1Busy=false;
      showQ1();
    }
  },180);

  try{
    await changeScore(pts,"stage1",makeLog("اجمعوا الكنوز",q.q,btn.dataset.a,q.answer,ok,pts),{progress:Object.assign({},team.progress,{stage1:Object.assign({},p,{i:nextI,remaining})})});
  }catch(e){
    console.error(e);
    alert('حدث بطء في الاتصال أثناء تسجيل الإجابة. تم إبقاء المرحلة فعالة، حاولوا المتابعة أو تحديث الصفحة عند الحاجة.');
  }finally{
    stage1Busy=false;
    stage1PendingAdvance=false;
  }
}

// Stage 2
function roleTitle(type){return (DATA.stage2.groups.find(g=>g.type===type)||{}).title||type}
function stage2GroupDone(g,p){return g.questions.every((_,i)=>(p.answered||{})[`${g.type}_${i}`]);}
function firstIncompleteStage2Type(p){const g=DATA.stage2.groups.find(g=>!stage2GroupDone(g,p));return g?g.type:null;}
function render2(){
  const p=team.progress?.stage2||{answered:{},roles:{},matching:{}};
  $("passage").innerText=DATA.stage2.passage;
  const answeredCount=Object.keys(p.answered||{}).length;
  $("stage2Count").innerText=`${answeredCount} / 20`;
  renderStage2Roles(p);
  if(Object.keys(p.roles||{}).length<4){$("stage2List").innerHTML='<p class="muted">اختاروا لاعبًا لكل نوع أولًا، ثم تبدأ الأسئلة بالتتابع لاعبًا بعد لاعب.</p>';return}
  renderStage2Sequential(p);
}
function renderStage2Roles(p){
  const names=playerNames(); let roles=Object.assign({},p.roles||{});
  const validRoleCount=stage2Types.filter(t=>roles[t]&&names.includes(roles[t])).length;
  if(validRoleCount>=4){const cur=firstIncompleteStage2Type(p);$("stage2RoleBox").innerHTML=`<h3>توزيع اللاعبين</h3><div class="player-turns">${stage2Types.map(t=>`<span class="turn-chip ${t===cur?'current':''} ${stage2GroupDone(DATA.stage2.groups.find(g=>g.type===t),p)?'done':''}"><span class="icon-3d">${t===cur?'🎯':'👤'}</span> ${roleTitle(t)}: ${roles[t]}</span>`).join(' ')}</div>`;return}
  const next=stage2Types.find(t=>!roles[t]||!names.includes(roles[t]));
  const used=stage2Types.map(t=>roles[t]).filter(n=>names.includes(n));
  const available=names.filter(n=>!used.includes(n)||roles[next]===n);
  $("stage2RoleBox").innerHTML=`<h3>اختيار لاعب لنوع: ${roleTitle(next)}</h3><p>لا يمكن تكرار اللاعب داخل نفس الفريق. إذا تم تعديل الأسماء سيتم تصحيح الخيارات تلقائيًا.</p><select id="rolePlayerSelect"><option value="">اختر اللاعب</option>${available.map(n=>`<option value="${n}">${n}</option>`).join('')}</select><button class="btn role-btn" onclick="assignStage2Role('${next}')">تثبيت اللاعب</button>`;
}
async function assignStage2Role(type){
  const name=$("rolePlayerSelect").value;
  if(!name)return alert('اختر لاعبًا');
  const p=team.progress?.stage2||{answered:{},roles:{},matching:{},startedTurns:{}};
  const names=playerNames();
  const roles={};
  stage2Types.forEach(t=>{
    if(p.roles?.[t] && names.includes(p.roles[t])) roles[t]=p.roles[t];
  });
  roles[type]=name;
  await patchTeam({progress:Object.assign({},team.progress,{stage2:Object.assign({},p,{roles})})});
}
function renderStage2Sequential(p){
  const currentType=firstIncompleteStage2Type(p);
  if(!currentType){$("stage2List").innerHTML='<div class="handoff-card done"><h3>✅ انتهت كل أسئلة المرحلة الثانية</h3><p>يمكنكم الآن الضغط على إنهاء المرحلة الثانية.</p></div>';return}
  const currentIndex=stage2Types.indexOf(currentType); const g=DATA.stage2.groups.find(x=>x.type===currentType); const player=p.roles[currentType];
  const started=(p.startedTurns||{})[currentType];
  if(!started){
    const title=currentIndex===0?`دور ${player}`:`أعطِ الجهاز إلى ${player}`;
    const msg=currentIndex===0?`سيبدأ ${player} الآن نوع <b>${g.title}</b>.`:`انتهى دور اللاعب السابق. يرجى تمرير الجهاز الآن إلى <b>${player}</b> ليلعب نوع <b>${g.title}</b>.`;
    $("stage2List").innerHTML=`<div class="handoff-card handoff-focus"><div class="handoff-icon">🤝</div><h3>${title}</h3><p>${msg}</p><button class="btn handoff-start" onclick="startStage2Turn('${currentType}')">بدأ ${player}</button></div>`;
    return;
  }
  $("stage2List").innerHTML=`<div class="handoff-card mini-handoff"><h3>دور ${player}</h3><p>النوع الحالي: <b>${g.title}</b></p></div><div class="stage2-group active-type"><h3>${g.title} <span class="badge green">${player}</span></h3>${g.type==='matching'?renderMatchingGroup(g,p):g.questions.map((q,qi)=>renderStage2Item(g,q,`${g.type}_${qi}`,p)).join('')}</div>`;
  document.querySelectorAll('.s2-choice').forEach(b=>b.onclick=()=>answer2(b.dataset.key,b.dataset.answer,b.dataset.correct,b,Number(b.dataset.points),b.dataset.title));
  document.querySelectorAll('.s2-check').forEach(b=>b.onclick=()=>{const inp=document.querySelector(`input[data-key="${b.dataset.key}"]`);answer2(b.dataset.key,inp.value,b.dataset.correct,b,Number(b.dataset.points),b.dataset.title)});
  document.querySelectorAll('.match-left').forEach(b=>b.onclick=()=>selectMatchLeft(b));
  document.querySelectorAll('.match-right').forEach(b=>b.onclick=()=>answerMatch(b));
}
async function startStage2Turn(type){const p=team.progress?.stage2||{answered:{},roles:{},matching:{},startedTurns:{}};const startedTurns=Object.assign({},p.startedTurns||{},{[type]:true});await patchTeam({progress:Object.assign({},team.progress,{stage2:Object.assign({},p,{startedTurns})})});}
function renderStage2Item(g,q,key,p){
  const done=p.answered?.[key];
  if(q.type==='choice')return `<div class="stage2-item ${done?'done':''}"><b>${q.q}</b><div class="answers">${shuffle(q.options).map(o=>`<button class="answer s2-choice" data-key="${key}" data-answer="${o}" data-correct="${q.answer}" data-points="15" data-title="${g.title}" ${done?'disabled':''}>${o}</button>`).join('')}</div></div>`;
  return `<div class="stage2-item ${done?'done':''}"><b>${q.q}</b><input data-key="${key}" placeholder="اكتب الإجابة" ${done?'disabled':''}><button class="btn s2-check" data-key="${key}" data-correct="${q.answer}" data-points="15" data-title="${g.title}" ${done?'disabled':''}>تسجيل الإجابة</button></div>`;
}
function renderMatchingGroup(g,p){
  const left=g.questions.map((q,i)=>({i,text:q.q,answer:q.answer,done:(p.answered||{})[`matching_${i}`]})); const right=shuffle(g.questions.map(q=>q.answer));
  return `<div class="matching-help">اختر عبارة من العمود الأول ثم اختر الإجابة المطابقة من العمود الثاني.</div><div class="matching-wrap"><div class="match-col"><h4>العمود الأول</h4>${left.map(x=>`<button class="match-left ${x.done?'matched':''}" data-i="${x.i}" data-q="${x.text}" data-answer="${x.answer}" ${x.done?'disabled':''}>${x.text}</button>`).join('')}</div><div class="match-col"><h4>العمود الثاني</h4>${right.map(r=>`<button class="match-right" data-a="${r}">${r}</button>`).join('')}</div></div>`;
}
let selectedMatch=null;
function selectMatchLeft(b){if(b.disabled)return;document.querySelectorAll('.match-left').forEach(x=>x.classList.remove('selected'));b.classList.add('selected');selectedMatch=b}
async function answerMatch(b){if(!selectedMatch)return alert('اختر عبارة من العمود الأول أولًا');const key=`matching_${selectedMatch.dataset.i}`;if(team.progress?.stage2?.answered?.[key])return;const ok=b.dataset.a===selectedMatch.dataset.answer;b.classList.add('answer-locked');selectedMatch.classList.add('answer-locked');selectedMatch.disabled=true;const pts=ok?15:0;await markStage2Answered(key,pts,makeLog('فتشوا الكتب',selectedMatch.dataset.q,b.dataset.a,selectedMatch.dataset.answer,ok,pts,'توصيل',team.progress.stage2.roles.matching));selectedMatch=null;}
async function answer2(key,answer,correct,el,points,title){if(team.progress?.stage2?.answered?.[key])return;const ok=norm(answer)===norm(correct);if(el.tagName==='BUTTON')el.classList.add('answer-locked');el.disabled=true;const pts=ok?points:0;const group=DATA.stage2.groups.find(g=>g.title===title);await markStage2Answered(key,pts,makeLog('فتشوا الكتب',document.querySelector(`[data-key="${key}"]`)?.closest('.stage2-item')?.querySelector('b')?.innerText||key,answer,correct,ok,pts,title,team.progress.stage2.roles[group?.type]||''));}
async function markStage2Answered(key,pts,log){const p=team.progress?.stage2||{answered:{},roles:{},matching:{}};const answered=Object.assign({},p.answered,{[key]:true});await changeScore(pts,'stage2',log,{progress:Object.assign({},team.progress,{stage2:Object.assign({},p,{answered})})});}
// Stage 3
function setStage3ActiveState(active){
  const pageEl=$('stage3');
  if(pageEl) pageEl.classList.toggle('stage3-has-active', !!active);
}
function focusStage3Question(){
  const box=$('stage3Box');
  if(!box || box.classList.contains('hidden')) return;
  setTimeout(()=>{try{box.scrollIntoView({behavior:'smooth',block:'start'});}catch(e){box.scrollIntoView();}},80);
}
const stage3Points={"سهل":5,"متوسط":10,"صعب":15};
function teamDisplayName(id){
  if(sameTeam(id,teamName))return team?.name||teamName;
  return safeDecode(id)||'-';
}
async function getStage3TeamOrder(){
  const snap=await db.collection('teams').get();
  const list=[];
  snap.forEach(d=>{
    const data=d.data()||{};
    if(!data.finished)list.push({id:d.id,name:data.name||safeDecode(d.id),score:data.score||0});
  });
  return list.sort((a,b)=>String(a.name).localeCompare(String(b.name),'ar')||String(a.id).localeCompare(String(b.id)));
}
async function ensureStage3Turn(){
  if(activeStage3?.id)return;
  const order=await getStage3TeamOrder();
  if(!order.length)return;
  const current=stage3Turn?.team;
  const valid=current && order.some(t=>sameTeam(t.id,current));
  if(valid)return;
  await db.collection('meta').doc('stage3Turn').set({team:order[0].id,teamName:order[0].name,index:0,updatedAt:FieldValue.serverTimestamp()},{merge:true});
}
async function advanceStage3Turn(ownerId=null){
  const order=await getStage3TeamOrder();
  if(!order.length)return;
  const cur=ownerId||stage3Turn?.team||myTeamDocId();
  let idx=order.findIndex(t=>sameTeam(t.id,cur));
  if(idx<0)idx=0;
  const next=order[(idx+1)%order.length];
  await db.collection('meta').doc('stage3Turn').set({team:next.id,teamName:next.name,index:(idx+1)%order.length,updatedAt:FieldValue.serverTimestamp()},{merge:true});
}
function render3(){
  ensureStage3Turn().catch(console.error);
  renderActive3();
  renderBoard3();
  setStage3ActiveState(!!(activeStage3 && activeStage3.id && !stage3Locks[activeStage3.id]?.answered));
}
function renderActive3(){
  const box=$('stage3Box'), answers=$('a3'), meta=$('stage3Meta'), question=$('q3'), note=$('stage3OwnerNote');
  if(!box||!answers||!meta||!question||!note)return;
  if(!activeStage3||!activeStage3.id||stage3Locks[activeStage3.id]?.answered){box.classList.add('hidden');setStage3ActiveState(false);return}
  const [ci,i]=activeStage3.id.split('_').map(Number);
  const cat=DATA.stage3[ci], q=cat?.qs?.[i];
  if(!cat||!q){box.classList.add('hidden');return}
  const owner=activeStage3.team;
  const ownerDisplay=activeStage3.teamName||teamDisplayName(owner);
  const isOwner=sameTeam(owner,teamName);
  const answered=(team.progress?.stage3?.answered||{})[activeStage3.id];
  const value=stage3Points[q[0]]||0;
  box.classList.remove('hidden');
  setStage3ActiveState(true);
  box.classList.remove('stage3-pop');
  void box.offsetWidth;
  box.classList.add('stage3-pop');
  meta.innerText=cat.cat+' - '+q[0]+' | صاحب السؤال: '+ownerDisplay;
  question.innerText=q[1];
  note.innerText=isOwner?('هذا سؤالكم: لا يمكن التخطي. صح +'+value+' / خطأ -'+value+'.'):('يمكنكم الإجابة أو التخطي. صح +'+value+' / خطأ -'+value+' / تخطي 0.');
  if(answered){answers.innerHTML='<p class="badge green">تم تسجيل اختيار فريقكم لهذا السؤال.</p>';return}
  let opts=shuffle([q[2],"يسوع","موسى","داود","بطرس","بولس","نوح"].filter((v,i,a)=>a.indexOf(v)===i)).slice(0,4);
  if(!opts.includes(q[2]))opts[0]=q[2];
  answers.innerHTML=shuffle(opts).map(o=>`<button class="answer" data-a="${o}">${o}</button>`).join('')+(isOwner?'':"<button class='btn secondary skip-stage3' id='skip3Btn'>تخطي الإجابة 0</button>");
  const skipBtn=document.getElementById('skip3Btn');
  if(skipBtn)skipBtn.onclick=()=>skip3(activeStage3.id);
  document.querySelectorAll('#a3 .answer').forEach(b=>b.onclick=()=>answer3(activeStage3.id,b));
  focusStage3Question();
}
function renderBoard3(){
  const board=$('board');
  if(!board)return;
  const active=!!(activeStage3&&activeStage3.id);
  const turnTeam=stage3Turn?.team;
  const myTurn=!active&&(!turnTeam||sameTeam(turnTeam,teamName));
  const turnName=stage3Turn?.teamName||teamDisplayName(turnTeam);
  const note='<div class="stage3-turn-note '+(myTurn?'my-turn':'')+'">'+(active?'هناك سؤال مفتوح الآن — الإجابة تظهر في الصندوق أعلى لوحة الأسئلة.':(myTurn?'دوركم الآن: اختاروا سؤالًا.':'الدور الآن لفريق: '+turnName))+'</div>';
  board.innerHTML=note+DATA.stage3.map((cat,ci)=>'<div class="board-card"><h3>'+cat.cat+'</h3>'+cat.qs.map((q,i)=>{
    const key=ci+'_'+i;
    const used=!!stage3Locks[key]?.answered;
    const isActive=activeStage3?.id===key;
    const disabled=(active||used||!myTurn);
    return '<button class="btn small-board-btn '+(used?'used-question':'')+' '+(isActive?'active-question':'')+'" data-ci="'+ci+'" data-i="'+i+'" '+(disabled?'disabled':'')+'>'+(used?'':q[0]+' '+(i+1))+'</button>';
  }).join('')+'</div>').join('');
  document.querySelectorAll('#board button').forEach(b=>b.onclick=()=>choose3(+b.dataset.ci,+b.dataset.i));
}
async function choose3(ci,i){
  const key=ci+'_'+i, ref=db.collection('stage3Locks').doc(key);
  try{
    await ensureStage3Turn();
    await db.runTransaction(async tx=>{
      const activeRef=db.collection('meta').doc('activeStage3');
      const turnRef=db.collection('meta').doc('stage3Turn');
      const active=await tx.get(activeRef);
      const turn=await tx.get(turnRef);
      const lock=await tx.get(ref);
      const activeData=active.data()||{};
      const turnData=turn.data()||{};
      if(activeData.id)throw new Error('يوجد سؤال مفتوح الآن');
      if(turnData.team&&!sameTeam(turnData.team,teamName))throw new Error('ليس دور فريقكم الآن');
      if(lock.exists&&lock.data().answered)throw new Error('تم استخدام السؤال');
      const ownerId=myTeamDocId();
      const ownerName=team?.name||teamName;
      tx.set(ref,{team:ownerId,teamName:ownerName,answered:false,createdAt:FieldValue.serverTimestamp()},{merge:true});
      tx.set(activeRef,{id:key,team:ownerId,teamName:ownerName},{merge:true});
    });
  }catch(e){alert(e.message||'لا يمكن اختيار السؤال الآن')}
}
async function answer3(key,b){
  const [ci,i]=key.split('_').map(Number);
  const q=DATA.stage3[ci].qs[i], cat=DATA.stage3[ci].cat, level=q[0];
  const ownerId=activeStage3?.team;
  const isOwner=sameTeam(ownerId,teamName);
  const ok=b.dataset.a===q[2];
  markOnly(b,ok);
  document.querySelectorAll('#a3 .answer,#skip3Btn').forEach(x=>x.disabled=true);
  const value=stage3Points[level]||0;
  const pts=ok?value:-value;
  try{
    await db.runTransaction(async tx=>{
      const ref=teamRef(), lockRef=db.collection('stage3Locks').doc(key), activeRef=db.collection('meta').doc('activeStage3');
      const snap=await tx.get(ref);
      let t=initTeamData(snap.data());
      if(t.progress?.stage3?.answered?.[key])throw new Error('تمت الإجابة');
      t.score=Math.max(0,(t.score||0)+pts);
      t.stageScores.stage3=Math.max(0,(t.stageScores.stage3||0)+pts);
      t.progress.stage3.answered[key]=true;
      t.answerLog=t.answerLog||[];
      t.answerLog.push(makeLog('على المحك',q[1],b.dataset.a,q[2],ok,pts,cat+' - '+level+(isOwner?' - صاحب الاختيار':' - فريق آخر')));
      tx.set(ref,t,{merge:true});
      if(isOwner){
        tx.set(lockRef,{answered:true,answeredAt:FieldValue.serverTimestamp()},{merge:true});
        tx.set(activeRef,{id:null,team:null,teamName:null},{merge:true});
      }
    });
    if(isOwner)await advanceStage3Turn(ownerId);
  }catch(e){alert(e.message||'تعذر تسجيل الإجابة')}
}
async function skip3(key){
  const skipBtn=document.getElementById('skip3Btn');
  if(skipBtn){skipBtn.disabled=true;skipBtn.textContent='تم التخطي...';}
  if(activeStage3?.team&&sameTeam(activeStage3.team,teamName))return alert('صاحب السؤال لا يستطيع التخطي');
  const [ci,i]=key.split('_').map(Number);
  const q=DATA.stage3[ci].qs[i], cat=DATA.stage3[ci].cat, level=q[0];
  try{
    await db.runTransaction(async tx=>{
      const ref=teamRef();
      let t=initTeamData((await tx.get(ref)).data());
      if(t.progress?.stage3?.answered?.[key])throw new Error('تم تسجيل اختياركم سابقًا');
      t.progress.stage3.answered[key]=true;
      t.answerLog=t.answerLog||[];
      t.answerLog.push(makeLog('على المحك',q[1],'تخطي',q[2],true,0,cat+' - '+level+' - تخطي',team?.name||'الفريق'));
      tx.set(ref,t,{merge:true});
    });
    showScorePop(0);
  }catch(e){alert(e.message||'تعذر التخطي')}
}
// Stage 4
function render4(){const p=team.progress?.stage4||{i:0,streak:0};if(p.ended||p.i>=DATA.stage4.length)return finishAll();const i=p.i||0, streak=p.streak||0, q=DATA.stage4[i];$("count4").innerText=`سؤال ${i+1} من ${DATA.stage4.length}`;$("q4").innerText=q.q;$("streak").innerText="متتالية: "+streak;$("progress4").style.width=(i/DATA.stage4.length*100)+"%";$("a4").innerHTML=shuffle(q.options).map(o=>`<button class="answer" data-a="${o}">${o}</button>`).join('');document.querySelectorAll('#a4 .answer').forEach(b=>b.onclick=async()=>{const ok=b.dataset.a===q.answer;markOnly(b,ok);const newStreak=ok?streak+1:0;const pts=ok?15+((newStreak-1)*2):0;await changeScore(pts,'stage4',makeLog('اثبتوا بالحق',q.q,b.dataset.a,q.answer,ok,pts,`متتالية ${newStreak}`),{progress:Object.assign({},team.progress,{stage4:{i:i+1,streak:newStreak,ended:i+1>=DATA.stage4.length}})});if(i+1>=DATA.stage4.length)setTimeout(finishAll,500);});}
document.addEventListener("click",unlockAudio,{once:true});
document.addEventListener("DOMContentLoaded",()=>{bindUiSounds();const lb=$("loginBtn");if(lb)lb.onclick=login;if(teamName)listenTeam();else $("loginScreen").classList.remove("hidden");});
window.login=login;
