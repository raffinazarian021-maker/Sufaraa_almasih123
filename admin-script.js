if(sessionStorage.getItem("sufaraaAdmin")!=="1") location.href="login.html";
const stageNames={stage1:"اجمعوا الكنوز",stage2:"فتشوا الكتب",stage3:"على المحك",stage4:"اثبتوا بالحق",final:"النهائي",intro1:"شرح 1",intro2:"شرح 2",intro3:"شرح 3",intro4:"شرح 4"};
let teams=[], lastLiveOrder="", history=[], controlState={paused:false};
let adminAudioCtx=null;
function adminTone(freq=620,duration=0.045,type='sine',gain=0.01){try{adminAudioCtx=adminAudioCtx||new (window.AudioContext||window.webkitAudioContext)(); if(adminAudioCtx.state==='suspended')adminAudioCtx.resume(); const o=adminAudioCtx.createOscillator(), g=adminAudioCtx.createGain(); o.type=type; o.frequency.value=freq; g.gain.value=gain; o.connect(g); g.connect(adminAudioCtx.destination); o.start(); g.gain.exponentialRampToValueAtTime(0.0001,adminAudioCtx.currentTime+duration); o.stop(adminAudioCtx.currentTime+duration);}catch(e){}}
function bindAdminUiSounds(){document.addEventListener('pointerover',e=>{if(e.target.closest('button,.btn,.stage'))adminTone(520,.04,'sine',.008)},{passive:true});document.addEventListener('click',e=>{if(e.target.closest('button,.btn,.stage'))adminTone(680,.055,'triangle',.018)},{passive:true});}
function logout(){sessionStorage.removeItem("sufaraaAdmin");location.href="login.html"}
function esc(x){return String(x??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function showAdmin(id,btn){document.querySelectorAll('.admin-page').forEach(p=>p.classList.add('hidden'));document.getElementById(id).classList.remove('hidden');document.querySelectorAll('.admin-tabs .stage').forEach(b=>b.classList.remove('active'));if(btn)btn.classList.add('active');renderAll()}
function sortedTeams(){return [...teams].sort((a,b)=>(b.score||0)-(a.score||0))}
function listen(){db.collection('teams').onSnapshot(snap=>{teams=[];snap.forEach(d=>teams.push({id:d.id,...d.data()}));renderAll()});db.collection('history').orderBy('createdAt','desc').onSnapshot(snap=>{history=[];snap.forEach(d=>history.push({id:d.id,...d.data()}));renderHistory()});db.collection('meta').doc('control').onSnapshot(doc=>{controlState=Object.assign({paused:false},doc.data()||{});renderPauseButton();});}
function renderAll(){renderSelectors();renderLive();renderFinals();renderControl();renderHistory();}
function renderSelectors(){const sel=document.getElementById('teamSelect');if(!sel)return;const prev=sel.value||'';const list=sortedTeams();sel.innerHTML='<option value="">اختر فريقًا</option>'+list.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('');if(prev&&list.some(t=>t.id===prev))sel.value=prev;}
function ensureLiveTools(){const sec=document.getElementById('live');if(!sec || document.getElementById('liveTools'))return;const h2=sec.querySelector('h2');const tools=document.createElement('div');tools.id='liveTools';tools.className='live-tools';tools.innerHTML='<button class="btn secondary compact-live-btn" onclick="toggleLiveFullscreen()">🖥️ وضع الشاشة الكاملة</button>';if(h2) h2.insertAdjacentElement('afterend',tools);}
function toggleLiveFullscreen(){document.body.classList.toggle('live-fullscreen-mode');const card=document.getElementById('live');if(document.body.classList.contains('live-fullscreen-mode')){if(card?.requestFullscreen) card.requestFullscreen().catch(()=>{});}else{if(document.fullscreenElement) document.exitFullscreen().catch(()=>{});}}
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement) document.body.classList.remove('live-fullscreen-mode');});
document.addEventListener('keydown',e=>{if(e.key==='Escape') document.body.classList.remove('live-fullscreen-mode');});
function renderLive(){const live=document.getElementById('liveList');if(!live)return;ensureLiveTools();const list=sortedTeams();live.style.setProperty('--live-count',Math.max(1,list.length));live.className='live-list live-count-'+Math.min(20,Math.max(1,list.length));if(!list.length){live.innerHTML='<p>لا توجد فرق بعد.</p>';return}const max=Math.max(1,...list.map(t=>t.score||0));const order=list.map(t=>t.id).join('|');const changed=lastLiveOrder&&lastLiveOrder!==order;lastLiveOrder=order;live.innerHTML=list.map((t,i)=>`<div class="live-row live-row-v8 compact-live-row adaptive-live-row ${changed?'rank-changed':''} ${i===0?'first-place':''}"><div class="rank-badge">${i===0?'🏆':i+1}</div><div class="live-main"><h3>${i===0?'<span class="crown">👑</span> ':''}${esc(t.name)}</h3><p>${stageNames[t.current]||esc(t.current)||'-'} ${t.finished?' - انتهى':''}</p><div class="bar-track"><div class="bar-fill" style="width:${Math.round((t.score||0)/max*100)}%"></div></div></div><div class="score-number">${t.score||0}<br><small>نقطة</small></div></div>`).join('');}
function renderFinals(){const box=document.getElementById('finalTable');if(!box)return;const list=sortedTeams();if(!list.length){box.innerHTML='<p>لا توجد نتائج.</p>';return}box.innerHTML=`<table class="table"><thead><tr><th>الترتيب</th><th>الفريق</th><th>المرحلة 1</th><th>المرحلة 2</th><th>المرحلة 3</th><th>المرحلة 4</th><th>المجموع</th></tr></thead><tbody>${list.map((t,i)=>`<tr><td>${i+1}</td><td>${esc(t.name)}</td><td>${t.stageScores?.stage1||0}</td><td>${t.stageScores?.stage2||0}</td><td>${t.stageScores?.stage3||0}</td><td>${t.stageScores?.stage4||0}</td><td><b>${t.score||0}</b></td></tr>`).join('')}</tbody></table>`;}
function selectedTeam(){const id=document.getElementById('teamSelect')?.value;return id?teams.find(t=>t.id===id):null}
function renderControl(){renderPlayers();renderAnswerLog();}
function renderPlayers(){const box=document.getElementById('playersBox');if(!box)return;const t=selectedTeam();if(!t){box.innerHTML='اختر فريقًا لعرض أسماء اللاعبين.';return}const players=t.players||[];box.innerHTML=`<h3>تعديل أسماء الفريق واللاعبين</h3><div class="admin-name-editor"><label>اسم الفريق</label><input id="editTeamName" value="${esc(t.name||'')}">${[0,1,2,3].map(i=>`<label>اللاعب ${i+1}</label><input id="editPlayer${i}" value="${esc(players[i]?.name||'')}">`).join('')}<button class="btn" onclick="saveTeamNames()">حفظ الأسماء</button></div>`;}
async function saveTeamNames(){const t=selectedTeam();if(!t)return alert('اختر فريقًا أولًا');const name=(document.getElementById('editTeamName')?.value||t.name||'').trim();const players=[0,1,2,3].map(i=>({name:(document.getElementById('editPlayer'+i)?.value||`لاعب ${i+1}`).trim()||`لاعب ${i+1}`,order:i+1}));await db.collection('teams').doc(t.id).set({name:name||t.name,players},{merge:true});alert('تم حفظ الأسماء.');}
function renderAnswerLog(){const box=document.getElementById('answerLogBox');if(!box)return;const t=selectedTeam();if(!t){box.innerHTML='<p>اختر فريقًا لعرض الإجابات.</p>';return}const filter=document.getElementById('logStageFilter')?.value||'all';let logs=t.answerLog||[];if(filter!=='all')logs=logs.filter(l=>l.stage===filter);if(!logs.length){box.innerHTML='<p>لا توجد إجابات مسجلة حسب الاختيار الحالي.</p>';return}box.innerHTML=`<table class="table"><thead><tr><th>#</th><th>اللاعب/الفريق</th><th>المرحلة</th><th>السؤال</th><th>إجابة الفريق</th><th>الجواب الصحيح</th><th>النتيجة</th><th>النقاط</th></tr></thead><tbody>${logs.map((l,i)=>`<tr><td>${i+1}</td><td>${esc(l.playerName||'الفريق')}</td><td>${esc(l.stage)}<br><small>${esc(l.meta)}</small></td><td>${esc(l.question)}</td><td>${esc(l.selected)}</td><td><b>${esc(l.correct||'-')}</b></td><td>${l.selected==='تخطي'?'⏭️ تخطي':(l.ok?'✅ صحيح':'❌ خطأ')}</td><td>${Number(l.points||0)>0?'+'+l.points:l.points}</td></tr>`).join('')}</tbody></table>`;}
function blankProgress(stage){if(stage==='stage1')return {stage1:{i:0,startedAt:Date.now(),ended:false}};if(stage==='stage2')return {stage2:{answered:{},roles:{},matching:{}}};if(stage==='stage3')return {stage3:{answered:{}}};if(stage==='stage4')return {stage4:{i:0,streak:0,ended:false}};return {}}
async function restartTeamStage(){const t=selectedTeam();const st=document.getElementById('restartStageSelect').value;if(!t)return alert('اختر فريقًا أولًا');if(!confirm(`إعادة فريق ${t.name} إلى بداية ${stageNames[st]}؟ سيتم حذف نقاط هذه المرحلة فقط وإعادة تقدمها للبداية.`))return;const progress=Object.assign({},t.progress||{},blankProgress(st));const order=['stage1','stage2','stage3','stage4'];const idx=order.indexOf(st);const remove=new Set(order.slice(idx));let done=(t.done||[]).filter(x=>!remove.has(x));const stageScores=Object.assign({stage1:0,stage2:0,stage3:0,stage4:0},t.stageScores||{});stageScores[st]=0;const score=Object.values(stageScores).reduce((a,b)=>a+Number(b||0),0);const stageArabic={stage1:'اجمعوا الكنوز',stage2:'فتشوا الكتب',stage3:'على المحك',stage4:'اثبتوا بالحق'};const answerLog=(t.answerLog||[]).filter(l=>l.stage!==stageArabic[st]);await db.collection('teams').doc(t.id).set({current:st,finished:false,done,progress,stageScores,score,answerLog},{merge:true});if(st==='stage3'){const lockDocs=await db.collection('stage3Locks').where('team','==',t.id).get();const batch=db.batch();lockDocs.forEach(d=>batch.delete(d.ref));batch.set(db.collection('meta').doc('activeStage3'),{id:null,team:null,teamName:null},{merge:true});await batch.commit();}alert('تمت إعادة الفريق إلى بداية المرحلة وتصفير نقاطها.');}
async function moveAllTeamsToStage(){const st=document.getElementById('moveAllStageSelect')?.value||'intro1';if(!confirm(`ترحيل كل الفرق إلى: ${stageNames[st]||st}؟ لن يتم تصفير النقاط.`))return;const snap=await db.collection('teams').get();const batch=db.batch();snap.forEach(d=>batch.set(d.ref,{current:st,finished:st==='final'?true:false},{merge:true}));if(st==='stage3'){const locks=await db.collection('stage3Locks').get();locks.forEach(d=>batch.delete(d.ref));batch.set(db.collection('meta').doc('activeStage3'),{id:null,team:null,teamName:null},{merge:true});const first=snap.docs.map(d=>({id:d.id,name:(d.data()||{}).name||d.id})).sort((a,b)=>String(a.name).localeCompare(String(b.name),'ar'))[0];if(first)batch.set(db.collection('meta').doc('stage3Turn'),{team:first.id,teamName:first.name,index:0,updatedAt:FieldValue.serverTimestamp()},{merge:true});}await batch.commit();alert('تم ترحيل كل الفرق.');}
async function resetAll(){if(!confirm('هل تريد تصفير كل النتائج وإعادة المتسابقين للبداية؟'))return;const batch=db.batch();const teamDocs=await db.collection('teams').get();teamDocs.forEach(d=>batch.delete(d.ref));const lockDocs=await db.collection('stage3Locks').get();lockDocs.forEach(d=>batch.delete(d.ref));batch.set(db.collection('meta').doc('control'),{resetAt:String(Date.now())},{merge:true});batch.set(db.collection('meta').doc('activeStage3'),{id:null,team:null,teamName:null},{merge:true});batch.set(db.collection('meta').doc('stage3Turn'),{team:null,teamName:null,index:0},{merge:true});await batch.commit();alert('تم التصفير. صفحات المتسابقين ستعود للبداية تلقائيًا.');}
async function saveFinalResults(){const list=sortedTeams();if(!list.length)return alert('لا توجد نتائج لحفظها');await db.collection('history').add({date:new Date().toLocaleString('ar'),teamCount:list.length,teams:list,createdAt:FieldValue.serverTimestamp()});alert('تم حفظ النتائج في تاريخ المسابقة')}
async function deleteHistory(id){if(!confirm('حذف هذا السجل من تاريخ المسابقة؟'))return;await db.collection('history').doc(id).delete();}
function renderHistory(){const box=document.getElementById('historyList');if(!box)return;if(!history.length){box.innerHTML='<p>لا توجد نتائج محفوظة بعد. المعلومات هنا لا تتغير إلا بعد الضغط على حفظ النتائج.</p>';return}box.innerHTML=history.map(r=>{const list=r.teams||[];return `<details class="mini-card history-card"><summary><b>مسابقة بتاريخ: ${esc(r.date)}</b> <span class="badge green">عدد الفرق: ${list.length}</span></summary><button class="btn danger history-delete" onclick="deleteHistory('${r.id}')">حذف السجل</button><table class="table"><thead><tr><th>الترتيب</th><th>الفريق</th><th>اللاعبون</th><th>المرحلة 1</th><th>المرحلة 2</th><th>المرحلة 3</th><th>المرحلة 4</th><th>المجموع</th></tr></thead><tbody>${list.map((t,i)=>`<tr><td>${i+1}</td><td>${esc(t.name)}</td><td>${(t.players||[]).map(p=>esc(p.name)).join('<br>')}</td><td>${t.stageScores?.stage1||0}</td><td>${t.stageScores?.stage2||0}</td><td>${t.stageScores?.stage3||0}</td><td>${t.stageScores?.stage4||0}</td><td><b>${t.score||0}</b></td></tr>`).join('')}</tbody></table></details>`}).join('')}
async function togglePause(){await db.collection('meta').doc('control').set({paused:!controlState.paused},{merge:true});}
function renderPauseButton(){const b=document.getElementById('pauseBtn');if(b){b.textContent=controlState.paused?'استئناف المسابقة ▶️':'إيقاف مؤقت ⏸️';b.classList.toggle('danger',!controlState.paused);b.classList.toggle('success',!!controlState.paused);}}
document.addEventListener('DOMContentLoaded',()=>{bindAdminUiSounds();listen();});

/* ===== V9.4.4 Admin team management + score control overrides ===== */
function teamDocIdFromName(n){return encodeURIComponent((n||'').trim());}
function defaultProgress(){return {stage1:{i:0,startedAt:0,remaining:300,ended:false},stage2:{answered:{},roles:{},matching:{}},stage3:{answered:{}},stage4:{i:0,streak:0,ended:false}};}
function cleanNumber(v){const n=Number(v);return Number.isFinite(n)?n:0;}
function renderControl(){ensureAdminManagementPanels();renderPlayers();renderScoreEditor();renderAnswerLog();}
function ensureAdminManagementPanels(){
  const control=document.getElementById('control');
  if(!control||document.getElementById('adminExtraTools'))return;
  const anchor=document.getElementById('playersBox');
  const panel=document.createElement('div');
  panel.id='adminExtraTools';
  panel.className='admin-management-grid';
  panel.innerHTML=`
    <div class="mini-card admin-tool-card">
      <h3>إضافة فريق جديد</h3>
      <label>اسم الفريق</label><input id="newTeamName" placeholder="اسم الفريق">
      <div class="admin-players-grid">
        <input id="newPlayer0" placeholder="اللاعب 1"><input id="newPlayer1" placeholder="اللاعب 2">
        <input id="newPlayer2" placeholder="اللاعب 3"><input id="newPlayer3" placeholder="اللاعب 4">
      </div>
      <button class="btn" onclick="addTeamFromAdmin()">إضافة الفريق</button>
    </div>
    <div class="mini-card admin-tool-card">
      <h3>إدارة الفريق المحدد</h3>
      <p class="muted">اختر فريقًا من الأعلى، ثم يمكنك حذف الفريق أو تعديل علاماته عند حدوث خطأ.</p>
      <button class="btn danger" onclick="deleteSelectedTeam()">حذف الفريق وبياناته</button>
    </div>`;
  if(anchor) anchor.insertAdjacentElement('beforebegin',panel); else control.appendChild(panel);
}
function renderPlayers(){
  const box=document.getElementById('playersBox');
  if(!box)return;
  const t=selectedTeam();
  if(!t){box.innerHTML='اختر فريقًا لعرض أسماء اللاعبين.';return;}
  const players=t.players||[];
  box.innerHTML=`<h3>تعديل أسماء الفريق واللاعبين</h3><div class="admin-name-editor"><label>اسم الفريق</label><input id="editTeamName" value="${esc(t.name||'')}">${[0,1,2,3].map(i=>`<label>اللاعب ${i+1}</label><input id="editPlayer${i}" value="${esc(players[i]?.name||'')}">`).join('')}<button class="btn" onclick="saveTeamNames()">حفظ الأسماء</button></div><div id="scoreEditorBox" class="mini-card score-editor-card"></div>`;
}
function renderScoreEditor(){
  const box=document.getElementById('scoreEditorBox');
  if(!box)return;
  const t=selectedTeam();
  if(!t){box.innerHTML='<p>اختر فريقًا لتعديل العلامات.</p>';return;}
  const ss=Object.assign({stage1:0,stage2:0,stage3:0,stage4:0},t.stageScores||{});
  box.innerHTML=`<h3>تعديل العلامات</h3><div class="admin-score-editor">
    <label>المرحلة الأولى</label><input type="number" id="score_stage1" value="${esc(ss.stage1)}">
    <label>المرحلة الثانية</label><input type="number" id="score_stage2" value="${esc(ss.stage2)}">
    <label>المرحلة الثالثة</label><input type="number" id="score_stage3" value="${esc(ss.stage3)}">
    <label>المرحلة الرابعة</label><input type="number" id="score_stage4" value="${esc(ss.stage4)}">
    <label>المجموع اليدوي</label><input type="number" id="score_total" value="${esc(t.score||0)}">
    <button class="btn" onclick="saveTeamScores(false)">حفظ المجموع اليدوي</button>
    <button class="btn secondary" onclick="saveTeamScores(true)">احسب المجموع من المراحل واحفظ</button>
  </div>`;
}
async function addTeamFromAdmin(){
  const name=(document.getElementById('newTeamName')?.value||'').trim();
  if(!name)return alert('اكتب اسم الفريق');
  const players=[0,1,2,3].map(i=>({name:(document.getElementById('newPlayer'+i)?.value||`لاعب ${i+1}`).trim()||`لاعب ${i+1}`,order:i+1}));
  const id=teamDocIdFromName(name);
  const ref=db.collection('teams').doc(id);
  const exists=await ref.get();
  if(exists.exists&&!confirm('هذا الفريق موجود. هل تريد تحديث بياناته؟'))return;
  await ref.set({name,players,score:0,stageScores:{stage1:0,stage2:0,stage3:0,stage4:0},current:'intro1',done:[],finished:false,progress:defaultProgress(),answerLog:[]},{merge:true});
  ['newTeamName','newPlayer0','newPlayer1','newPlayer2','newPlayer3'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
  alert('تمت إضافة الفريق.');
}
async function deleteSelectedTeam(){
  const t=selectedTeam();
  if(!t)return alert('اختر فريقًا أولًا');
  if(!confirm(`حذف فريق ${t.name} وكل بياناته؟ لا يمكن التراجع عن هذه العملية.`))return;
  const batch=db.batch();
  batch.delete(db.collection('teams').doc(t.id));
  const locks=await db.collection('stage3Locks').where('team','==',t.id).get();
  locks.forEach(d=>batch.delete(d.ref));
  const active=await db.collection('meta').doc('activeStage3').get();
  if(active.data()?.team===t.id)batch.set(db.collection('meta').doc('activeStage3'),{id:null,team:null,teamName:null},{merge:true});
  const turn=await db.collection('meta').doc('stage3Turn').get();
  if(turn.data()?.team===t.id)batch.set(db.collection('meta').doc('stage3Turn'),{team:null,teamName:null,index:0},{merge:true});
  await batch.commit();
  alert('تم حذف الفريق.');
}
async function saveTeamScores(recalculate=true){
  const t=selectedTeam();
  if(!t)return alert('اختر فريقًا أولًا');
  const stageScores={stage1:cleanNumber(document.getElementById('score_stage1')?.value),stage2:cleanNumber(document.getElementById('score_stage2')?.value),stage3:cleanNumber(document.getElementById('score_stage3')?.value),stage4:cleanNumber(document.getElementById('score_stage4')?.value)};
  const computed=stageScores.stage1+stageScores.stage2+stageScores.stage3+stageScores.stage4;
  const total=recalculate?computed:cleanNumber(document.getElementById('score_total')?.value);
  await db.collection('teams').doc(t.id).set({stageScores,score:Math.max(0,total)},{merge:true});
  alert('تم تعديل العلامات.');
}
