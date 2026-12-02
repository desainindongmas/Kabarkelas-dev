// Konten pilot Yayasan Cendekia Nusantara — via RPC yang sama dengan UI.
// Peran: teacher buat assessment/homework/quiz/attendance/P5, principal approve/publish
// + announcement + report, school_admin bantu. Ortu hanya baca.
//
// Hasil campuran (draft/submitted/approved/published) agar workflow teruji.
// Grade ID diambil langsung dari DB (RPC grade_workflow tidak mengembalikan class_id).
// Jalankan: node scripts/seed_pilot_cendekia_content.mjs

import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';

const env = Object.fromEntries(
  readFileSync('.env.local','utf8').split('\n').filter(l=>/^[A-Z_]+=/.test(l))
    .map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1).trim()];})
);
const dbEnv=Object.fromEntries(readFileSync(join(homedir(),'.kabarkelas','secrets.env'),'utf8').split('\n').filter(l=>/^[A-Z_]+=/.test(l)).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1).trim()];}));
const PW='PilotDemo2026!';
const TENANT='cc44dd55-0001-4a10-9a10-000000000001';
const SCHOOL_CS1='cc44dd55-0001-4a10-9a10-0000000000a1';
const SCHOOL_CS2='cc44dd55-0001-4a10-9a10-0000000000b1';
const PERIOD_CS1='1444ec7c-d152-45f6-8820-1d73bf24baf2';
const PERIOD_CS2='8b28184e-b6aa-41fc-bf96-c7dbc5d62706';

const stats={ok:0,fail:0,errs:[]};
const ok=(n)=>stats.ok++; const fail=(n,e)=>{stats.fail++;stats.errs.push(`${n}: ${e?.message||e}`);};

async function login(email){
  const c=createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY);
  const {error}=await c.auth.signInWithPassword({email,password:PW});
  if(error) throw new Error(`login ${email}: ${error.message}`);
  return c;
}
const rpc=async(c,fn,args)=>{const{data,error}=await c.rpc(fn,args);if(error)throw error;return data;};

const pgc=new pg.Client({host:dbEnv.SUPABASE_DB_HOST,port:+dbEnv.SUPABASE_DB_PORT,user:dbEnv.SUPABASE_DB_USER,password:dbEnv.SUPABASE_DB_PASSWORD,database:'postgres',ssl:{rejectUnauthorized:false},keepAlive:true});
await pgc.connect();
const q=async(s,p)=> (await pgc.query(s,p)).rows;

const schools=await q(`SELECT id,code FROM public.schools WHERE tenant_id=$1 ORDER BY code`,[TENANT]);
const classes=await q(`SELECT c.id,c.name,c.school_id,s.code school FROM public.school_classes c JOIN public.schools s ON s.id=c.school_id WHERE c.tenant_id=$1 ORDER BY s.code,c.name`,[TENANT]);
const students=await q(`SELECT s.id,s.display_name,s.school_id,c.id class_id,c.name class_name,sc.code school FROM public.students s JOIN public.class_student_enrollments e ON e.student_id=s.id AND e.status='active' JOIN public.school_classes c ON c.id=e.class_id JOIN public.schools sc ON sc.id=c.school_id WHERE s.tenant_id=$1 ORDER BY sc.code,c.name,s.local_student_no`,[TENANT]);
const subjects=await q(`SELECT sj.id,sj.code,sj.name,sc.code school FROM public.subjects sj JOIN public.schools sc ON sc.id=sj.school_id WHERE sj.tenant_id=$1 ORDER BY sc.code,sj.code`,[TENANT]);
const tsa=await q(`SELECT t.id,t.class_id,t.subject_id,t.teacher_user_id,u.email FROM public.teacher_subject_assignments t JOIN public.users u ON u.id=t.teacher_user_id WHERE t.tenant_id=$1 AND t.status='active' ORDER BY u.email`,[TENANT]);
const users=await q(`SELECT u.id,u.email FROM public.users u JOIN public.memberships m ON m.user_id=u.id WHERE m.tenant_id=$1`,[TENANT]);
const emailOf=id=>users.find(u=>u.id===id)?.email;

const stuByClass={}; for(const s of students)(stuByClass[s.class_id]=stuByClass[s.class_id]||[]).push(s);
const clsById=Object.fromEntries(classes.map(c=>[c.id,c]));
const subById=Object.fromEntries(subjects.map(s=>[s.id,s]));
const schById=Object.fromEntries(schools.map(s=>[s.id,s]));
const periodOf=schoolId=>schoolId===SCHOOL_CS1?PERIOD_CS1:PERIOD_CS2;
const schoolCodeOf=schoolId=>schById[schoolId]?.code;

const pairOwner={}; for(const t of tsa){const k=`${t.class_id}|${t.subject_id}`; if(!pairOwner[k])pairOwner[k]=t;}
const pairs=Object.keys(pairOwner).map(k=>{const[a,b]=k.split('|');return{class_id:a,subject_id:b,owner:pairOwner[k]};});

console.log(`master: ${classes.length} kelas, ${subjects.length} mapel, ${students.length} siswa, ${tsa.length} TSA, ${pairs.length} pasangan kelas·mapel`);

const clients={};
async function clientFor(email){ if(!clients[email]) clients[email]=await login(email); return clients[email]; }
const guruEmails=[...new Set(tsa.map(t=>t.email))];
const kepala={CS1:'demo.kepala.cs1@kabarkelas.dev',CS2:'demo.kepala.cs2@kabarkelas.dev'};

let seed=42; const rnd=()=> (seed=(seed*1103515245+12345)%2147483648)/2147483648;
const scoreFor=(max,q0=0.72)=>Math.round(max*Math.min(1,Math.max(0,q0+(rnd()-0.5)*0.3))*100)/100;

// grade rows dari DB untuk assessment tertentu
const gradesFor=async(assessId)=> q(
  `SELECT g.id grade_id,g.student_id,g.status,g.revision FROM public.student_grades g WHERE g.assessment_id=$1 ORDER BY g.student_id`,[assessId]);
const gradeStatus=async(gradeId)=> (await q(`SELECT status,revision FROM public.student_grades WHERE id=$1`,[gradeId]))[0];

// ============================================================
// 1. SKALA NILAI (principal per sekolah)
// ============================================================
for(const sc of ['CS1','CS2']){
  const c=await clientFor(kepala[sc]);
  const sch=schools.find(s=>s.code===sc);
  try{
    await rpc(c,'kabarkelas_grading_scale_create',{p_school:sch.id,p_name:'Skala 0-100',p_type:'numeric',p_scope:'school',p_config:{min:0,max:100},p_is_default:true});
    ok(`scale ${sc}`);
  }catch(e){fail(`scale ${sc}`,e);}
}

// ============================================================
// 2. JADWAL PELAJARAN
// ============================================================
const slotPlan={MTK:[1,'07:00','08:00'],BIN:[2,'07:00','08:00'],IPA:[3,'07:00','08:00'],PAI:[4,'07:00','08:00'],PJOK:[5,'07:00','08:00'],IPS:[1,'08:00','09:00'],BJ:[3,'08:00','09:00']};
for(const p of pairs){
  const cls=clsById[p.class_id], sub=subById[p.subject_id];
  const email=emailOf(p.owner.teacher_user_id); const c=await clientFor(email);
  const plan=slotPlan[sub.code]||[1,'07:00','08:00'];
  try{
    await rpc(c,'kabarkelas_schedule_create',{p_school:cls.school_id,p_class:p.class_id,p_subject:p.subject_id,
      p_weekday:plan[0],p_start:plan[1],p_end:plan[2],p_room:`R-${sub.code}-${cls.name.replace('Kelas ','')}`,p_year:'2026/2027'});
    ok(`schedule ${cls.name}·${sub.code}`);
  }catch(e){fail(`schedule ${cls.name}·${sub.code}`,e);}
}

// ============================================================
// 3. ASSESSMENT per pair — campuran status
// ============================================================
const assessPlan=[
  {title:'UH1',max:100,flow:'full'},
  {title:'UH2',max:100,flow:'full'},
  {title:'UTS', max:100,flow:'full'},
  {title:'Kuis Harian 1',max:20,flow:'partial'},
  {title:'Tugas Proyek',max:100,flow:'draft'},
];
// 1 pair per sekolah → semua draft
const draftPairs=new Set();
{
  const bySchool={}; for(const p of pairs){const sc=schoolCodeOf(clsById[p.class_id].school_id);(bySchool[sc]=bySchool[sc]||[]).push(p);}
  for(const sc of Object.keys(bySchool)) draftPairs.add(`${bySchool[sc][0].class_id}|${bySchool[sc][0].subject_id}`);
}
const isReportClass=(classId)=> classId==='cc44dd55-0001-4a10-9a10-a000000000c1' || classId==='cc44dd55-0001-4a10-9a10-b000000000c3';

for(const p of pairs){
  const key=`${p.class_id}|${p.subject_id}`;
  const cls=clsById[p.class_id], sub=subById[p.subject_id];
  const email=emailOf(p.owner.teacher_user_id); const tc=await clientFor(email);
  const period=periodOf(cls.school_id);
  const roster=stuByClass[p.class_id]||[];
  const allDraft=draftPairs.has(key);
  for(const ap of assessPlan){
    const flow=allDraft?'draft':ap.flow;
    const title=`${sub.code} ${ap.title} ${cls.name}`;
    const scores=roster.map(s=>({student_id:s.id,score:scoreFor(ap.max)}));
    let assessId;
    try{
      assessId=await rpc(tc,'kabarkelas_create_assessment',{p_school:cls.school_id,p_class:p.class_id,p_subject:p.subject_id,
        p_period:period,p_title:title,p_max_score:ap.max,p_scores:scores});
      ok(`assess ${cls.name}·${sub.code}·${ap.title}`);
    }catch(e){fail(`assess ${cls.name}·${sub.code}·${ap.title}`,e);continue;}
    const grades=await gradesFor(assessId);
    // submit oleh teacher
    if(flow!=='draft'){
      for(const g of grades){
        try{ await rpc(tc,'kabarkelas_transition_grade',{p_grade_id:g.grade_id,p_action:'submit',p_expected_revision:g.revision}); ok('submit'); }
        catch(e){fail('submit',e);}
      }
    }
    if(flow==='full'){
      const pc=await clientFor(kepala[schoolCodeOf(cls.school_id)]);
      for(const g of grades){
        let st=await gradeStatus(g.grade_id);
        if(st.status==='submitted'){
          try{ await rpc(pc,'kabarkelas_transition_grade',{p_grade_id:g.grade_id,p_action:'approve',p_expected_revision:st.revision}); ok('approve'); }catch(e){fail('approve',e);}
          st=await gradeStatus(g.grade_id);
        }
        if(st.status==='approved'){
          try{ await rpc(pc,'kabarkelas_transition_grade',{p_grade_id:g.grade_id,p_action:'publish',p_expected_revision:st.revision}); ok('publish'); }catch(e){fail('publish',e);}
        }
      }
    }
  }
}

// ============================================================
// 4. TUGAS + KUIS + SKOR (subset 24 pair)
// ============================================================
for(const p of pairs.slice(0,24)){
  const cls=clsById[p.class_id], sub=subById[p.subject_id];
  const email=emailOf(p.owner.teacher_user_id); const tc=await clientFor(email);
  const roster=stuByClass[p.class_id]||[];
  try{
    const hw=await rpc(tc,'kabarkelas_homework_create',{p_school:cls.school_id,p_class:p.class_id,p_subject:p.subject_id,
      p_title:`${sub.code} — Latihan ${cls.name}`,p_instructions:'Kerjakan soal di buku tulis, foto hasilnya.',
      p_assigned:'2026-11-20',p_due:'2026-11-28',p_max:100});
    for(const s of roster){ await rpc(tc,'kabarkelas_homework_score',{p_homework:hw,p_student:s.id,p_score:scoreFor(100,0.78)}); }
    ok(`homework ${cls.name}·${sub.code}`);
  }catch(e){fail(`homework ${cls.name}·${sub.code}`,e);}
  try{
    const qz=await rpc(tc,'kabarkelas_quiz_create',{p_school:cls.school_id,p_class:p.class_id,p_subject:p.subject_id,
      p_title:`${sub.code} — Kuis ${cls.name}`,p_quiz_on:'2026-11-25',p_start:'09:00',p_end:'10:00',p_max:100,p_notes:'Kuis tertulis'});
    for(const s of roster){ await rpc(tc,'kabarkelas_quiz_score',{p_quiz:qz,p_student:s.id,p_score:scoreFor(100,0.7)}); }
    ok(`quiz ${cls.name}·${sub.code}`);
  }catch(e){fail(`quiz ${cls.name}·${sub.code}`,e);}
}

// ============================================================
// 5. KEHADIRAN — 5 sesi per kelas; 1 sesi draft di kelas pertama
// ============================================================
const attDates=['2026-11-03','2026-11-04','2026-11-05','2026-11-06','2026-11-09'];
for(const cls of classes){
  const roster=stuByClass[cls.id]||[];
  const period=periodOf(cls.school_id);
  const t=tsa.find(x=>x.class_id===cls.id);
  const tc=await clientFor(emailOf(t.teacher_user_id));
  for(let i=0;i<attDates.length;i++){
    const leaveDraft=(cls.id===classes[0].id && i===4);
    try{
      const sess=await rpc(tc,'kabarkelas_attendance_create',{p_school:cls.school_id,p_class:cls.id,p_date:attDates[i],p_period:period});
      for(const s of roster){
        const r=rnd(); const code=r<0.92?'H':(r<0.96?'S':'I');
        await rpc(tc,'kabarkelas_attendance_mark',{p_session:sess,p_student:s.id,p_code:code,p_note:code==='H'?null:'alasan'});
      }
      if(!leaveDraft){
        await rpc(tc,'kabarkelas_attendance_transition',{p_session:sess,p_action:'confirm'});
        await rpc(tc,'kabarkelas_attendance_transition',{p_session:sess,p_action:'publish'});
      }
      ok(`attendance ${cls.name} ${attDates[i]}${leaveDraft?' (draft)':''}`);
    }catch(e){fail(`attendance ${cls.name} ${attDates[i]}`,e);}
  }
}

// ============================================================
// 6. P5 — siswa di kelas laporan + Kelas 3B tiap sekolah
// ============================================================
const p5cats=[['Literasi','Membaca aktif',8],['Numerasi','Koneksi matematika',7],['Karakter','Gotong royong',9],['Kreativitas','Berkarya',8]];
const p5Targets=students.filter(s=>isReportClass(s.class_id)||s.class_name==='Kelas 3B');
for(const s of p5Targets){
  const t=tsa.find(x=>x.class_id===s.class_id);
  const tc=await clientFor(emailOf(t.teacher_user_id));
  const cat=p5cats[s.id.charCodeAt(0)%p5cats.length];
  try{
    await rpc(tc,'kabarkelas_p5_record',{p_school:s.school_id,p_student:s.id,p_category:cat[0],p_indicator:cat[1],p_score:cat[2]+(rnd()*2|0),p_note:'Observasi semester Ganjil'});
    ok(`p5 ${s.display_name}`);
  }catch(e){fail(`p5 ${s.display_name}`,e);}
}

// ============================================================
// 7. PENGUMUMAN (principal) + IZIN GURU
// ============================================================
for(const sc of ['CS1','CS2']){
  const pc=await clientFor(kepala[sc]); const sch=schools.find(s=>s.code===sc);
  try{
    await rpc(pc,'kabarkelas_announce_create',{p_school:sch.id,p_title:`Pengumuman ${sch.code} — Persiapan UTS`,p_body:'Ujian Tengah Semester dilaksanakan minggu depan. Mohon persiapkan diri.',p_audience_role:null,p_audience_class:null});
    await rpc(pc,'kabarkelas_announce_create',{p_school:sch.id,p_title:`Libur nasional ${sch.code}`,p_body:'Libur nasional tanggal 25 Desember.',p_audience_role:'guardian',p_audience_class:null});
    ok(`announce ${sc}`);
  }catch(e){fail(`announce ${sc}`,e);}
}
for(const sc of ['CS1','CS2']){
  const sch=schools.find(s=>s.code===sc);
  const gEmail=guruEmails.find(e=>e.endsWith(`.${sc.toLowerCase()}@kabarkelas.dev`))||guruEmails[0];
  const g=await clientFor(gEmail);
  try{
    const lv=await rpc(g,'kabarkelas_leave_request',{p_school:sch.id,p_type:'sakit',p_start:'2026-11-24',p_end:'2026-11-25',p_reason:'Demam, istirahat sesuai anjuran dokter'});
    const pc=await clientFor(kepala[sc]);
    await rpc(pc,'kabarkelas_leave_decide',{p_leave:lv,p_approve:true,p_note:'Semoga lekas sembuh'});
    ok(`leave ${sc}`);
  }catch(e){fail(`leave ${sc}`,e);}
}

// ============================================================
// 8. RAPOR — CS1 Kelas 3A + CS2 Kelas 4A
// ============================================================
const reportTargets=[
  {class:'cc44dd55-0001-4a10-9a10-a000000000c1',school:SCHOOL_CS1,period:PERIOD_CS1,kepala:'demo.kepala.cs1@kabarkelas.dev'},
  {class:'cc44dd55-0001-4a10-9a10-b000000000c3',school:SCHOOL_CS2,period:PERIOD_CS2,kepala:'demo.kepala.cs2@kabarkelas.dev'},
];
// pastikan semua grade di kelas target published
for(const rt of reportTargets){
  const pend=await q(
    `SELECT g.id,g.status,g.revision FROM public.student_grades g
     JOIN public.assessments a ON a.id=g.assessment_id AND a.tenant_id=g.tenant_id AND a.school_id=g.school_id
     WHERE a.class_id=$1 AND a.period_id=$2 AND g.status<>'published'`,[rt.class,rt.period]);
  console.log(`report ${rt.class}: ${pend.length} grade belum published`);
  const pc=await clientFor(rt.kepala);
  for(const g of pend){
    if(g.status==='submitted'||g.status==='approved'){
      const action=g.status==='submitted'?'approve':'publish';
      try{ await rpc(pc,'kabarkelas_transition_grade',{p_grade_id:g.id,p_action:action,p_expected_revision:g.revision}); console.log(`  fixed ${g.status}→`); }
      catch(e){console.log(`  fixfail ${g.status}: ${e.message}`);}
    } else console.log(`  skip draft grade ${g.id}`);
  }
}
const tca=await q(`SELECT t.class_id,t.teacher_user_id,u.email FROM public.teacher_class_assignments t JOIN public.users u ON u.id=t.teacher_user_id WHERE t.tenant_id=$1 AND t.status='active'`,[TENANT]);
const homeroomOf=classId=>{const t=tca.find(x=>x.class_id===classId);return{uid:t.teacher_user_id,email:t.email};};

for(const rt of reportTargets){
  const cls=clsById[rt.class];
  const pc=await clientFor(rt.kepala);
  const hr=homeroomOf(rt.class); const hc=await clientFor(hr.email);
  try{
    const reportId=await rpc(pc,'kabarkelas_create_class_report',{p_class:rt.class,p_period:rt.period,p_homeroom:hr.uid});
    ok(`report create ${cls.name} (${cls.school} ${hr.email})`);
    const rev0=(await q(`SELECT revision FROM public.school_report_reviews WHERE id=$1`,[reportId]))[0]?.revision??1;
    let rev=rev0;
    const step=async(actorClient,action)=>{const r=await rpc(actorClient,'kabarkelas_transition_class_report',{p_report:reportId,p_action:action,p_revision:rev});rev=r.revision;return r;};
    try{ await step(hc,'teacher_finalize'); ok('report teacher_finalize'); }catch(e){fail('report teacher_finalize',e);}
    try{ await step(hc,'homeroom_review'); ok('report homeroom_review'); }catch(e){fail('report homeroom_review',e);}
    try{ await step(pc,'principal_sign'); ok('report principal_sign'); }catch(e){fail('report principal_sign',e);}
    try{ await step(pc,'release'); ok('report release'); }catch(e){fail('report release',e);}
  }catch(e){fail(`report ${cls.name}`,e);}
}

console.log('\n===== HASIL =====');
console.log(`OK: ${stats.ok}, FAIL: ${stats.fail}`);
for(const e of stats.errs.slice(0,50)) console.log(' -',e);
await pgc.end();
