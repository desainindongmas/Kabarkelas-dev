// Lanjutan konten Cendekia — alur yang benar untuk grade G11:
// student_grades dengan assessment_attempts TIDAK bisa lewat g05_transition
// (trigger g051_block_old_grade_workflow). Jalur benar: teacher finalize per
// grade → assessment_releases → report class.
//
// Jalankan: node scripts/seed_pilot_cendekia_content3.mjs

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

const pgc=new pg.Client({host:dbEnv.SUPABASE_DB_HOST,port:+dbEnv.SUPABASE_DB_PORT,user:dbEnv.SUPABASE_DB_USER,password:dbEnv.SUPABASE_DB_PASSWORD,database:'postgres',ssl:{rejectUnauthorized:false},keepAlive:true,keepAliveInitialDelayMillis:10000});
await pgc.connect();
const q=async(s,p)=> (await pgc.query(s,p)).rows;

const schools=await q(`SELECT id,code FROM public.schools WHERE tenant_id=$1 ORDER BY code`,[TENANT]);
const classes=await q(`SELECT c.id,c.name,c.school_id,s.code school FROM public.school_classes c JOIN public.schools s ON s.id=c.school_id WHERE c.tenant_id=$1 ORDER BY s.code,c.name`,[TENANT]);
const users=await q(`SELECT u.id,u.email FROM public.users u JOIN public.memberships m ON m.user_id=u.id WHERE m.tenant_id=$1`,[TENANT]);
const emailOf=id=>users.find(u=>u.id===id)?.email;
const clsById=Object.fromEntries(classes.map(c=>[c.id,c]));
const schById=Object.fromEntries(schools.map(s=>[s.id,s]));
const schoolCodeOf=schoolId=>schById[schoolId]?.code;

const clients={};
async function clientFor(email){ if(!clients[email]) clients[email]=await login(email); return clients[email]; }
const kepala={CS1:'demo.kepala.cs1@kabarkelas.dev',CS2:'demo.kepala.cs2@kabarkelas.dev'};

// guru per (class,subject) — ambil dari TSA + assessment
const assessTeachers=await q(
  `SELECT DISTINCT a.id assess_id,a.class_id,a.subject_id,a.school_id,a.title,
          tsc.teacher_user_id, u.email teacher_email
   FROM public.assessments a
   JOIN public.teacher_subject_assignments tsc ON tsc.class_id=a.class_id AND tsc.subject_id=a.subject_id
     AND tsc.tenant_id=a.tenant_id AND tsc.school_id=a.school_id AND tsc.status='active'
   JOIN public.users u ON u.id=tsc.teacher_user_id
   WHERE a.tenant_id=$1 ORDER BY a.class_id,a.subject_id`,[TENANT]);
console.log(`assessments+teacher: ${assessTeachers.length}`);

// ============================================================
// 1. FINALIZE semua grade draft → assessment_releases
//    (perlu teacher pemilik mapel; sequential per guru)
// ============================================================
const byTeacher={};
for(const at of assessTeachers)(byTeacher[at.teacher_email]=byTeacher[at.teacher_email]||[]).push(at);

for(const [email,list] of Object.entries(byTeacher)){
  const tc=await clientFor(email);
  for(const at of list){
    const grades=await q(
      `SELECT g.id FROM public.student_grades g
       WHERE g.assessment_id=$1 AND g.status='draft'
         AND NOT EXISTS(SELECT 1 FROM public.assessment_releases r WHERE r.grade_id=g.id)`,[at.assess_id]);
    for(const g of grades){
      try{ await rpc(tc,'kabarkelas_finalize_assessment',{p_grade:g.id}); ok('finalize'); }
      catch(e){fail(`finalize ${at.title}`,e);}
    }
  }
  console.log(`${email}: done (${list.length} assessments)`);
}

// ============================================================
// 2. RAPOR — CS1 Kelas 3A + CS2 Kelas 4A
// ============================================================
const reportTargets=[
  {class:'cc44dd55-0001-4a10-9a10-a000000000c1',school:SCHOOL_CS1,period:PERIOD_CS1,kepala:'demo.kepala.cs1@kabarkelas.dev'},
  {class:'cc44dd55-0001-4a10-9a10-b000000000c3',school:SCHOOL_CS2,period:PERIOD_CS2,kepala:'demo.kepala.cs2@kabarkelas.dev'},
];
// cek sisa penghalang
for(const rt of reportTargets){
  const bad=await q(
    `SELECT count(*) FROM public.student_grades g
     JOIN public.assessments a ON a.id=g.assessment_id AND a.tenant_id=g.tenant_id AND a.school_id=g.school_id
     WHERE a.class_id=$1 AND a.period_id=$2 AND g.status<>'published'
       AND NOT EXISTS(SELECT 1 FROM public.assessment_releases rel WHERE rel.grade_id=g.id)`,[rt.class,rt.period]);
  console.log(`report ${rt.class}: ${bad[0].count} grade tanpa release/published`);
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
