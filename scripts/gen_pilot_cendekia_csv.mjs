// Generate CSV impor massal untuk Yayasan Cendekia Nusantara.
// Query DB untuk siswa/mapel/kelas aktual, lalu tulis satu CSV multi-section
// yang bisa diunggah lewat UI "Impor data massal" (foundation_admin).
//
// Pemakaian: node scripts/gen_pilot_cendekia_csv.mjs > pilot-cendekia-import.csv
// atau tanpa redirect → tulis ke docs/pilot-cendekia-import.csv

import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';

const envPath = join(homedir(), '.kabarkelas', 'secrets.env');
const env = Object.fromEntries(
  readFileSync(envPath, 'utf8').split('\n')
    .filter(l => /^[A-Z_]+=/.test(l))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim()]; })
);
const client = new pg.Client({
  host: env.SUPABASE_DB_HOST, port: Number(env.SUPABASE_DB_PORT),
  user: env.SUPABASE_DB_USER, password: env.SUPABASE_DB_PASSWORD,
  database: 'postgres', ssl: { rejectUnauthorized: false },
});

const TENANT = 'cc44dd55-0001-4a10-9a10-000000000001';
const PASSWORD = 'PilotDemo2026!';

// struktur akun (email slug + nama + role + school_code)
// guru: [slug, nama, school_code, mapel_codes]
const STAFF = [
  // yayasan
  {slug:'foundasi',   name:'Ratna Wulandari',        role:'foundation_admin', school:null},
  // CS1
  {slug:'kepala.cs1', name:'Drs. Bambang Sutrisno',  role:'principal',        school:'CS1'},
  {slug:'tu.cs1',     name:'Sri Wahyuni',           role:'school_admin',     school:'CS1'},
  {slug:'guru.andre.cs1', name:'Andre Wijaya',      role:'teacher',          school:'CS1', subjects:['MTK','PJOK']},
  {slug:'guru.dewi.cs1',   name:'Dewi Lestari',      role:'teacher',          school:'CS1', subjects:['BIN','PAI']},
  {slug:'guru.fajar.cs1',  name:'Fajar Nugroho',     role:'teacher',          school:'CS1', subjects:['IPA']},
  {slug:'guru.gita.cs1',   name:'Gita Permata',      role:'teacher',          school:'CS1', subjects:['BIN']},
  {slug:'guru.hendra.cs1', name:'Hendra Saputra',    role:'teacher',          school:'CS1', subjects:['PAI','PJOK']},
  {slug:'guru.intan.cs1',  name:'Intan Marlina',     role:'teacher',          school:'CS1', subjects:['MTK','IPA']},
  // CS2
  {slug:'kepala.cs2', name:'Drs. Joko Susilo',      role:'principal',        school:'CS2'},
  {slug:'tu.cs2',     name:'Wahyu Hidayat',         role:'school_admin',     school:'CS2'},
  {slug:'guru.gilang.cs2', name:'Gilang Ramadhan',   role:'teacher',          school:'CS2', subjects:['PAI']},
  {slug:'guru.citra.cs2',  name:'Citra Ayu Lestari', role:'teacher',          school:'CS2', subjects:['BIN','BJ']},
  {slug:'guru.dodi.cs2',   name:'Dodi Firmansyah',   role:'teacher',          school:'CS2', subjects:['IPA','IPS']},
  {slug:'guru.eka.cs2',    name:'Eka Suryadi',       role:'teacher',          school:'CS2', subjects:['IPS','BJ']},
  {slug:'guru.fani.cs2',   name:'Fani Rahayu',       role:'teacher',          school:'CS2', subjects:['MTK','BIN']},
];

const email = s => `demo.${s}@kabarkelas.dev`;
const csvEsc = v => { v=String(v??''); return /[",\n]/.test(v) ? '"'+v.replace(/"/g,'""')+'"' : v; };

await client.connect();
try{
  // data aktual dari DB
  const {rows:schools} = await client.query(
    `SELECT id,code,name FROM public.schools WHERE tenant_id=$1 ORDER BY code`,[TENANT]);
  const {rows:classes} = await client.query(
    `SELECT c.id,c.name,c.school_id,s.code AS school_code FROM public.school_classes c
     JOIN public.schools s ON s.id=c.school_id WHERE c.tenant_id=$1 ORDER BY s.code,c.name`,[TENANT]);
  const {rows:subjects} = await client.query(
    `SELECT sj.id,sj.code,sj.name,s.code AS school_code FROM public.subjects sj
     JOIN public.schools s ON s.id=sj.school_id WHERE sj.tenant_id=$1 ORDER BY s.code,sj.code`,[TENANT]);
  const {rows:students} = await client.query(
    `SELECT s.local_student_no,s.display_name,s.school_id,c.name AS class_name,sc.code AS school_code
     FROM public.students s
     JOIN public.class_student_enrollments e ON e.student_id=s.id AND e.status='active'
     JOIN public.school_classes c ON c.id=e.class_id
     JOIN public.schools sc ON sc.id=s.school_id
     WHERE s.tenant_id=$1 ORDER BY sc.code,c.name,s.local_student_no`,[TENANT]);

  const header = ['section','slug','name','tenant_slug','tenant_name','code','school_code',
    'email','display_name','password','role_code','local_student_no','class_name',
    'subject_code','teacher_email','guardian_email','student_no','relationship','academic_year'];
  const lines = [header.join(',')];
  const row = obj => lines.push(header.map(h=>csvEsc(obj[h]??'')).join(','));

  // tenant (upsert by slug — ID tetap dari seed)
  row({section:'tenant',slug:'yayasan-cendekia-nusantara',name:'Yayasan Cendekia Nusantara'});
  // schools (upsert by code — ID tetap dari seed)
  for(const s of schools) row({section:'school',tenant_slug:'yayasan-cendekia-nusantara',code:s.code,name:s.name});
  // subjects
  for(const sj of subjects) row({section:'subject',school_code:sj.school_code,code:sj.code,name:sj.name});
  // classes
  for(const c of classes) row({section:'class',school_code:c.school_code,name:c.name,academic_year:'2026/2027'});
  // users
  for(const st of STAFF) row({section:'user',email:email(st.slug),display_name:st.name,password:PASSWORD});
  // memberships
  for(const st of STAFF) row({section:'membership',email:email(st.slug),role_code:st.role,school_code:st.school??''});
  // students (sudah ada di DB via seed — skip import agar tidak duplikat)
  // assignments: guru x mapel x kelas
  const classBySchool = {};
  for(const c of classes) (classBySchool[c.school_code]=classBySchool[c.school_code]||[]).push(c);
  for(const st of STAFF.filter(s=>s.role==='teacher')){
    for(const cls of classBySchool[st.school]||[]){
      for(const sc of st.subjects||[]){
        row({section:'assignment',school_code:st.school,class_name:cls.name,subject_code:sc,teacher_email:email(st.slug)});
      }
    }
  }
  // guardians: 1 ortu per siswa
  for(const s of students){
    const gslug = `ortu.${s.local_student_no.toLowerCase().replace(/[^a-z0-9]+/g,'.')}`;
    row({section:'user',email:email(gslug),display_name:`Orang Tua ${s.display_name}`,password:PASSWORD});
    row({section:'membership',email:email(gslug),role_code:'guardian',school_code:s.school_code});
    row({section:'guardian',school_code:s.school_code,guardian_email:email(gslug),student_no:s.local_student_no,relationship:'parent'});
  }

  const out = lines.join('\n')+'\n';
  const dest = join(process.cwd(),'docs','pilot-cendekia-import.csv');
  writeFileSync(dest,out);
  console.log(`CSV ditulis: ${dest}`);
  console.log(`  baris: ${lines.length-1}`);
  console.log(`  users: ${STAFF.length} staff + ${students.length} ortu`);
  console.log(`  assignments: ${STAFF.filter(s=>s.role==='teacher').reduce((a,s)=>a+(s.subjects||[]).length*(classBySchool[s.school]||[]).length,0)}`);
  console.log(`  guardian links: ${students.length}`);
}finally{await client.end();}
