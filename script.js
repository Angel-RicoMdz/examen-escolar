
//const SUPABASE_URL = "PEGA_AQUI_TU_PROJECT_URL";
//const SUPABASE_KEY = "PEGA_AQUI_TU_PUBLISHABLE_KEY";

const SUPABASE_URL = "https://ppcuozicyirupdxumduj.supabase.co";
const SUPABASE_KEY = "sb_publishable_dwiQrosGYzAUk2C8EntOJg_w2G3K9Ht";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

const FORM_URL = 'https://forms.cloud.microsoft/Pages/ResponsePage.aspx?id=EZDKymp73kSGHwlaLKiDtzvEqzixbHpGj0eYlxDfb21UMTFPOFZLNkYxWElTVkxUTVRCR0FNOFlZQSQlQCN0PWcu';
const $ = id => document.getElementById(id);
const show = id => $(id).classList.remove('hidden');
const hide = id => $(id).classList.add('hidden');
const labels = {hidden:'Pestaña oculta o navegador minimizado', fullscreen_exit:'Salida de pantalla completa', reload:'Recarga de página', copy:'Intento de copiar', paste:'Intento de pegar'};
let user, role, active=false, blocked=true, started=false, ready=false, channel, timer, busy=false, pending=[], flushing=false, rows=[], history=[], cursor=null, audio, lastSeen=null, firstHistory=true, hadFullscreen=false, syncSequence=0;
const key = () => `exam-v2-${user.id}`;
function readLocal(){try{return JSON.parse(localStorage.getItem(key())||'{}')}catch{return {}}}
function saveLocal(){try{localStorage.setItem(key(),JSON.stringify({active,pending}))}catch{}}
function status(t){$('studentStatus').textContent=t}
function errorText(e){return e?.message||String(e)}
async function rpc(name,args={}){const {data,error}=await db.rpc(name,args);if(error)throw error;return data}
let msOpened=false;
function updatePreparation(){
 const allowed=ready&&!blocked&&!started;
 if(allowed){show('msPreparation');show('startExam')}else{hide('msPreparation');hide('startExam')}
 $('startExam').disabled=!allowed||!msOpened||!$('msConfirmed').checked||busy;
}
$('msLogin').addEventListener('click',()=>{msOpened=true;$('msConfirmed').disabled=false;$('msHelp').textContent='Regresa después de iniciar sesión y marca la casilla. La confirmación es manual.';updatePreparation()});
$('msConfirmed').onchange=updatePreparation;
function conceal(){hide('examArea');hide('startExam');hide('msPreparation');$('startExam').disabled=true}
function lock(){blocked=true;started=false;hadFullscreen=false;if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});conceal();$('form').src='about:blank';status('EXAMEN BLOQUEADO. Contacta a tu profesor.');}
async function syncStudent(){
 const seq=++syncSequence;
 const {data,error}=await db.from('exam_status').select('*').eq('user_id',user.id).single();
 if(seq!==syncSequence)return false;
 if(error){ready=false;conceal();status('No se pudo verificar el acceso. '+error.message);return false}
 ready=true; blocked=data.blocked; active=active||!!data.started_at; saveLocal(); $('warningCount').textContent=`Incidentes: ${data.warnings}`;
 if(blocked){lock();return false}
 if(!started){status('Acceso autorizado. Incidentes: '+data.warnings)}else{show('examArea');status('Examen activo. Incidentes: '+data.warnings)}
 updatePreparation();
 return true;
}
function record(type){if(role!=='student'||!active||blocked)return; const id=crypto.randomUUID();pending.push({event_id:id,event_type:type});saveLocal();if(type!=='reload'){ $('warning').querySelector('p').textContent=labels[type]+'. Se notificará al profesor.';show('warning'); } void flush();}
async function flush(){if(flushing||!user||role!=='student')return;flushing=true;try{while(pending.length){await rpc('log_exam_incident',pending[0]);pending.shift();saveLocal();}}catch(e){status('Incidente pendiente de sincronizar. '+errorText(e))}finally{flushing=false}}

document.addEventListener('visibilitychange',()=>{if(document.hidden&&active&&started&&!blocked){record('hidden')}else if(!document.hidden&&user&&role==='student'){void flush();void syncStudent()}});
document.addEventListener('fullscreenchange',()=>{if(document.fullscreenElement){hadFullscreen=true;return}if(hadFullscreen&&started&&active&&!blocked){hadFullscreen=false;record('fullscreen_exit')}});
for(const type of ['copy','paste'])document.addEventListener(type,e=>{if(active&&started&&!blocked){e.preventDefault();record(type)}},true);
$('startExam').onclick=async()=>{if(busy||!msOpened||!$('msConfirmed').checked||!ready||blocked||started)return;busy=true;$('startExam').disabled=true;try{if(!await syncStudent())return;await rpc('start_supervised_exam');active=true;saveLocal();if(!await syncStudent())return;started=true;updatePreparation();show('examArea');if($('form').getAttribute('src')==='about:blank')$('form').src=FORM_URL;try{await document.documentElement.requestFullscreen()}catch{status('Examen activo; pantalla completa no disponible o rechazada.')} }catch(e){conceal();ready=false;status(errorText(e))}finally{busy=false;updatePreparation()}};
$('returnExam').onclick=async()=>{if(await syncStudent()){hide('warning');try{await document.documentElement.requestFullscreen()}catch{}}};
function beep(){if(!$('sound').checked||!audio)return;try{const o=audio.createOscillator(),g=audio.createGain();o.connect(g);g.connect(audio.destination);o.frequency.value=740;g.gain.value=.12;o.start();o.stop(audio.currentTime+.18)}catch{}}
$('sound').onchange=()=>{if($('sound').checked){try{audio=audio||new (window.AudioContext||window.webkitAudioContext)();audio.resume()}catch{}}};
function renderStudents(){const root=$('studentsList');root.replaceChildren();const q=$('filter').value.toLowerCase();for(const r of rows.filter(x=>x.email?.toLowerCase().includes(q))){const el=document.createElement('div');el.className='studentRow '+(r.blocked?'blocked':r.warnings?'incident':'');const name=document.createElement('strong');name.textContent=r.email||r.id;const p=document.createElement('p');p.textContent=`Incidentes: ${r.warnings} | ${r.blocked?'BLOQUEADO':r.started_at?'Iniciado (no implica conexión actual)':'Sin iniciar'}`;const b=document.createElement('button');b.textContent=r.blocked?'Desbloquear':'Bloquear';b.onclick=async()=>{if(!confirm(b.textContent+' a '+r.email+'?'))return;try{await rpc('set_exam_block',{target_user:r.id,new_block:r.blocked?false:true});await refresh()}catch(e){alert(errorText(e))}};el.append(name,p,b);root.append(el)}}
function renderHistory(){const root=$('history');root.replaceChildren();for(const r of history){const el=document.createElement('div');el.className='historyRow';el.textContent=`${new Date(r.created_at).toLocaleString('es-MX')} | ${rows.find(x=>x.id===r.user_id)?.email||r.user_id} | ${labels[r.event_type]||r.event_type}`;root.append(el)}}
async function refresh(){if(role!=='teacher'||busy)return;busy=true;try{const {data:p,error:e}=await db.from('profiles').select('id,email').eq('role','student');if(e)throw e;const {data:s,error:f}=await db.from('exam_status').select('*');if(f)throw f;rows=p.map(x=>({...x,...s.find(y=>y.user_id===x.id)})).filter(x=>x.user_id);renderStudents();const {data:h,error:g}=await db.from('exam_incidents').select('*').order('id',{ascending:false}).limit(100);if(g)throw g;if(!firstHistory&&h.length&&h[0].id!==lastSeen){$('alert').textContent='Nuevo incidente: '+(rows.find(x=>x.id===h[0].user_id)?.email||'Alumno')+' — '+labels[h[0].event_type];beep()}firstHistory=false;if(h.length)lastSeen=h[0].id;const merged=new Map([...history,...h].map(x=>[x.id,x]));history=[...merged.values()].sort((a,b)=>b.id-a.id);cursor=history.at(-1)?.id;renderHistory();}catch(e){$('connection').textContent='Error al actualizar: '+errorText(e)}finally{busy=false}}
$('historyMore').onclick=async()=>{if(!cursor)return;const {data,error}=await db.from('exam_incidents').select('*').lt('id',cursor).order('id',{ascending:false}).limit(100);if(error)return alert(error.message);history.push(...data);cursor=data.at(-1)?.id;renderHistory()};
$('filter').oninput=renderStudents;$('refresh').onclick=refresh;
$('unblockAll').onclick=async()=>{if(!confirm('¿Desbloquear a todos los alumnos? Se conserva el historial.'))return;try{await rpc('set_exam_block',{target_user:null,new_block:false});await refresh()}catch(e){alert(errorText(e))}};
function subscribe(){channel=db.channel('exam-v2-'+user.id).on('postgres_changes',{event:'*',schema:'public',table:'exam_status',...(role==='student'?{filter:`user_id=eq.${user.id}`}:{})},()=>role==='teacher'?refresh():syncStudent());if(role==='teacher')channel.on('postgres_changes',{event:'INSERT',schema:'public',table:'exam_incidents'},()=>refresh());channel.subscribe(s=>{if(role==='teacher')$('connection').textContent='Tiempo real: '+s+' · respaldo cada 5 segundos';if(s==='SUBSCRIBED')role==='teacher'?refresh():syncStudent()});timer=setInterval(()=>{if(role==='teacher')refresh();else{syncStudent();flush()}},5000)}
async function dashboard(){const {data,error}=await db.from('profiles').select('role').eq('id',user.id).single();if(error)throw error;role=data.role;hide('login');show('logout');if(role==='teacher'){show('admin');await refresh()}else{show('student');const local=readLocal();pending=Array.isArray(local.pending)?local.pending:[];active=!!local.active;const ok=await syncStudent();const nav=performance.getEntriesByType('navigation')[0];if(ok&&active&&nav?.type==='reload')record('reload');await flush()}subscribe()}
$('loginBtn').onclick=async()=>{try{const {data,error}=await db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(error)throw error;user=data.user;await dashboard()}catch(e){$('message').textContent=errorText(e)}};
$('logout').onclick=async()=>{if(active&&role==='student'&&!confirm('Cerrar sesión interrumpe la supervisión. ¿Continuar?'))return;clearInterval(timer);if(channel)await db.removeChannel(channel);await db.auth.signOut();location.reload()};
(async()=>{try{const {data,error}=await db.auth.getSession();if(error)throw error;if(data.session){user=data.session.user;await dashboard()}}catch(e){$('message').textContent=errorText(e)}})();
