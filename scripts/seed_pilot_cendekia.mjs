// KabarKelas pilot "Yayasan Cendekia Nusantara" — struktur saja.
// Tenant, 2 sekolah, mapel, 4 kelas/sekolah, siswa+enrollment, periode akademik.
// User/guru/orang tua dibuat terpisah via UI "Impor data massal" (CSV dari
// scripts/gen_pilot_cendekia_csv.mjs) agar alur pilot menyerupai yayasan asli.
//
// Pemakaian:
//   node scripts/seed_pilot_cendekia.mjs           # seed (idempotent)
//   node scripts/seed_pilot_cendekia.mjs --verify  # verifikasi saja
//
// Kredensial: ~/.kabarkelas/secrets.env (SUPABASE_DB_*).

import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';

const envPath = join(homedir(), '.kabarkelas', 'secrets.env');
const env = Object.fromEntries(
  readFileSync(envPath, 'utf8').split('\n')
    .filter(l => /^[A-Z_]+=/.test(l))
    .map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim()]; })
);
for (const k of ['SUPABASE_DB_HOST', 'SUPABASE_DB_PORT', 'SUPABASE_DB_USER', 'SUPABASE_DB_PASSWORD']) {
  if (!env[k]) throw new Error(`secrets.env missing ${k}`);
}

const client = new pg.Client({
  host: env.SUPABASE_DB_HOST,
  port: Number(env.SUPABASE_DB_PORT),
  user: env.SUPABASE_DB_USER,
  password: env.SUPABASE_DB_PASSWORD,
  database: 'postgres',
  ssl: { rejectUnauthorized: false },
});

// ---------- Fixture ----------
const TENANT = 'cc44dd55-0001-4a10-9a10-000000000001';
const TENANT_SLUG = 'yayasan-cendekia-nusantara';
const TENANT_NAME = 'Yayasan Cendekia Nusantara';
const YEAR = '2026/2027';

// sekolah: [id, code, nama, prefix no. siswa, mapel]
const SCHOOLS = [
  ['cc44dd55-0001-4a10-9a10-0000000000a1', 'CS1', 'SD Cendekia Nusantara 1', 'CSA',
    [['MTK','Matematika'],['BIN','Bahasa Indonesia'],['IPA','IPA'],['PAI','Pendidikan Agama'],['PJOK','PJOK']]],
  ['cc44dd55-0001-4a10-9a10-0000000000b1', 'CS2', 'SD Cendekia Nusantara 2', 'CSB',
    [['MTK','Matematika'],['BIN','Bahasa Indonesia'],['IPA','IPA'],['IPS','IPS'],['PAI','Pendidikan Agama'],['BJ','Bahasa Inggris']]],
];
// kelas per sekolah: [suffix, nama kelas, grade]
const CLASSES = [
  ['0c1','Kelas 3A',3],['0c2','Kelas 3B',3],['0c3','Kelas 4A',4],['0c4','Kelas 4B',4],
];
const PER_SCHOOL = 25; // siswa per kelas → 100 siswa total, 100 ortu

// nama Indonesia plausible (first,last)
const FIRST = ['Ahmad','Siti','Budi','Dewi','Rizky','Putri','Agus','Maya','Fajar','Lina',
  'Dimas','Rina','Hendra','Wati','Yoga','Sari','Eko','Nia','Rangga','Fitri',
  'Bayu','Kirana','Joko','Ayu','Rafi','Dina','Ilham','Lestari','Fikri','Ratna'];
const LAST = ['Santoso','Wijaya','Kusuma','Hidayat','Nugroho','Saputra','Lestari','Pratama',
  'Anggraini','Firmansyah','Setiawan','Rahayu','Hakim','Wulandari','Kurniawan','Maulana',
  'Suryadi','Ramadhan','Permata','Gunawan','Halim','Safa','Arifin','Nababan','Siregar'];
const lastUsed = new Set();
function pickName(i){
  // kombinasi deterministik + unik per sekolah
  const f = FIRST[i % FIRST.length];
  let l = LAST[(i * 7 + 3) % LAST.length];
  let n = f+' '+l, k = 1;
  while(lastUsed.has(n)){ l = LAST[(i*7+3+k*11) % LAST.length]; n = f+' '+l; k++; }
  lastUsed.add(n);
  return n;
}
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g,'.').replace(/^\.|\.$/g,'');

const q = v => `'${String(v).replace(/'/g,"''")}'`;
const uid = hex => `'${hex}'::uuid`;

function buildSeedSql(){
  const st = [];
  // tenant + schools + subjects + classes + students + enrollments + periods
  st.push(`INSERT INTO public.tenants(id,slug,name,status) VALUES(${uid(TENANT)},${q(TENANT_SLUG)},${q(TENANT_NAME)},'active')
ON CONFLICT(slug) DO NOTHING`);
  for(const [sid,code,name] of SCHOOLS){
    st.push(`INSERT INTO public.schools(tenant_id,id,code,name,status) VALUES(${uid(TENANT)},${uid(sid)},${q(code)},${q(name)},'active')
ON CONFLICT(id) DO NOTHING`);
    for(const [sc,sn] of SCHOOLS.find(s=>s[0]===sid)[4]){
      st.push(`INSERT INTO public.subjects(tenant_id,school_id,code,name)
SELECT ${uid(TENANT)},${uid(sid)},${q(sc)},${q(sn)} WHERE NOT EXISTS(SELECT 1 FROM public.subjects WHERE tenant_id=${uid(TENANT)} AND school_id=${uid(sid)} AND code=${q(sc)})`);
    }
    for(const [suf,cname] of CLASSES){
      const cid = 'cc44dd55-0001-4a10-9a10-' + (sid.endsWith('0a1')?'a':'b') + suf.slice(1).padStart(11,'0');
      st.push(`INSERT INTO public.school_classes(tenant_id,school_id,id,name,academic_year)
VALUES(${uid(TENANT)},${uid(sid)},${uid(cid)},${q(cname)},${q(YEAR)})
ON CONFLICT(id) DO NOTHING`);
      // students + enrollments
      for(let i=1;i<=PER_SCHOOL;i++){
        const no = `${SCHOOLS.find(s=>s[0]===sid)[3]}-${cname.replace('Kelas ','')}-${String(i).padStart(2,'0')}`;
        const sname = pickName(i-1);
        // id siswa deterministik via md5
        st.push(`INSERT INTO public.students(tenant_id,school_id,id,local_student_no,display_name,status)
SELECT ${uid(TENANT)},${uid(sid)},('cc44dd55-0002-4a10-9a10-'||substr(md5(${q(sid)}||${q(no)}),1,12))::uuid,${q(no)},${q(sname)},'active'
WHERE NOT EXISTS(SELECT 1 FROM public.students WHERE tenant_id=${uid(TENANT)} AND school_id=${uid(sid)} AND local_student_no=${q(no)})`);
        st.push(`INSERT INTO public.class_student_enrollments(tenant_id,school_id,class_id,student_id,status)
SELECT ${uid(TENANT)},${uid(sid)},${uid(cid)},s.id,'active' FROM public.students s
WHERE s.tenant_id=${uid(TENANT)} AND s.school_id=${uid(sid)} AND s.local_student_no=${q(no)}
  AND NOT EXISTS(SELECT 1 FROM public.class_student_enrollments e WHERE e.class_id=${uid(cid)} AND e.student_id=s.id AND e.status='active')`);
      }
    }
    // periode: Ganjil aktif, Genap draft
    st.push(`INSERT INTO public.academic_periods(tenant_id,school_id,code,starts_on,ends_on,status)
SELECT ${uid(TENANT)},${uid(sid)},'Ganjil 2026/2027','2026-07-13','2026-12-18','active'
WHERE NOT EXISTS(SELECT 1 FROM public.academic_periods WHERE tenant_id=${uid(TENANT)} AND school_id=${uid(sid)} AND code='Ganjil 2026/2027')`);
    st.push(`INSERT INTO public.academic_periods(tenant_id,school_id,code,starts_on,ends_on,status)
SELECT ${uid(TENANT)},${uid(sid)},'Genap 2026/2027','2027-01-04','2027-06-25','draft'
WHERE NOT EXISTS(SELECT 1 FROM public.academic_periods WHERE tenant_id=${uid(TENANT)} AND school_id=${uid(sid)} AND code='Genap 2026/2027')`);
  }
  return st;
}

const VERIFY_SQL = `
SELECT 'tenants' k, count(*)::text v FROM public.tenants WHERE id='${TENANT}'
UNION ALL SELECT 'schools', count(*)::text FROM public.schools WHERE tenant_id='${TENANT}'
UNION ALL SELECT 'subjects', count(*)::text FROM public.subjects WHERE tenant_id='${TENANT}'
UNION ALL SELECT 'classes', count(*)::text FROM public.school_classes WHERE tenant_id='${TENANT}'
UNION ALL SELECT 'students', count(*)::text FROM public.students WHERE tenant_id='${TENANT}'
UNION ALL SELECT 'enrollments', count(*)::text FROM public.class_student_enrollments WHERE tenant_id='${TENANT}' AND status='active'
UNION ALL SELECT 'periods', count(*)::text FROM public.academic_periods WHERE tenant_id='${TENANT}'
UNION ALL SELECT 'orphan_students', count(*)::text FROM public.students st WHERE st.tenant_id='${TENANT}' AND NOT EXISTS(SELECT 1 FROM public.class_student_enrollments e WHERE e.student_id=st.id AND e.status='active')
ORDER BY k`;

async function main(){
  const verifyOnly=process.argv.includes('--verify');
  await client.connect();
  try{
    if(!verifyOnly){
      const stmts=buildSeedSql();
      await client.query('BEGIN');
      try{
        for(let i=0;i<stmts.length;i++){try{await client.query(stmts[i]);}catch(e){console.error('stmt#'+i+' gagal:',e.message,'\n'+stmts[i].slice(0,300));throw e;}}
        await client.query('COMMIT');
        console.log('Seed struktur Cendekia selesai ('+stmts.length+' statement).');
      }catch(e){
        await client.query('ROLLBACK');
        console.error('Statement gagal:',e.message);
        throw e;
      }
    }
    const res=await client.query(VERIFY_SQL);
    console.log('\nVerifikasi:');
    for(const r of res.rows) console.log(`  ${r.k.padEnd(22)} ${r.v}`);
  }finally{await client.end();}
}
main().catch(e=>{console.error(e);process.exit(1);});
