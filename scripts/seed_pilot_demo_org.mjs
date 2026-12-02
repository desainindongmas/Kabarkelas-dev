// KabarKelas pilot demo org — fixture kompak untuk demo: 1 yayasan, 2 sekolah,
// 2 kepala sekolah, 1 admin sekolah, 3 guru, 50 siswa (2 kelas x 25), 3 orang tua.
// Termasuk: mapel, penugasan guru (TCA+TSA), jadwal, kehadiran published,
// penilaian + nilai published, tugas/kuis, pengumuman, P5, skala nilai.
//
// Pemakaian:
//   node scripts/seed_pilot_demo_org.mjs           # seed (idempotent)
//   node scripts/seed_pilot_demo_org.mjs --verify  # verifikasi saja
//
// Kredensial: ~/.kabarkelas/secrets.env (SUPABASE_DB_*).
// Password semua akun: PilotDemo2026!
// Daftar akun: docs/PILOT-Demo-Org.md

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
const TENANT = 'bb33cc44-0001-4a10-9a10-000000000001';
const TENANT_SLUG = 'yayasan-citra-bangsa';
const TENANT_NAME = 'Yayasan Citra Bangsa';
const SCHOOL_A = 'bb33cc44-0001-4a10-9a10-0000000000a1'; // SD Citra Bangsa 1
const SCHOOL_B = 'bb33cc44-0001-4a10-9a10-0000000000b1'; // SD Citra Bangsa 2
const PASSWORD = 'PilotDemo2026!';
const YEAR = '2026/2027';
const PERIOD = 'Ganjil 2026/2027';

const SCHOOL_A_NAME = 'SD Citra Bangsa 1';
const SCHOOL_B_NAME = 'SD Citra Bangsa 2';

// n -> [email, nama, memberships [[schoolId|null,'role']]]
const USERS = [
  [1, 'demo.foundasi@kabarkelas.dev',   'Admin Yayasan Demo',        [[null, 'foundation_admin']]],
  [2, 'demo.kepala1@kabarkelas.dev',    'Kepala SD Citra Bangsa 1',  [[SCHOOL_A, 'principal']]],
  [3, 'demo.kepala2@kabarkelas.dev',    'Kepala SD Citra Bangsa 2',  [[SCHOOL_B, 'principal']]],
  [4, 'demo.admin1@kabarkelas.dev',     'Admin SD Citra Bangsa 1',   [[SCHOOL_A, 'school_admin']]],
  [5, 'demo.guru-a1@kabarkelas.dev',    'Guru Demo A1',              [[SCHOOL_A, 'teacher']]],
  [6, 'demo.guru-a2@kabarkelas.dev',    'Guru Demo A2',              [[SCHOOL_A, 'teacher']]],
  [7, 'demo.guru-b1@kabarkelas.dev',    'Guru Demo B1',              [[SCHOOL_B, 'teacher']]],
  [8, 'demo.ortu-a@kabarkelas.dev',     'Orang Tua Demo A',          [[SCHOOL_A, 'guardian']]],
  [9, 'demo.ortu-b@kabarkelas.dev',     'Orang Tua Demo B',          [[SCHOOL_B, 'guardian']]],
  [10,'demo.ortu-c@kabarkelas.dev',     'Orang Tua Demo C',          [[SCHOOL_A, 'guardian'], [SCHOOL_B, 'guardian']]],
];
const uid = n => `bb33cc44-0003-4a10-9a10-${String(n).padStart(12, '0')}`;
const pid = n => `bb33cc44-0002-4a10-9a10-${String(n).padStart(12, '0')}`;

// [school, key, nama kelas, jumlah siswa, prefix no]
const CLASSES = [
  [SCHOOL_A, 'A1', 'Kelas 3A', 25, 'CBA'],
  [SCHOOL_B, 'B1', 'Kelas 4A', 25, 'CBB'],
];
// mapel per sekolah: [code, nama]
const SUBJECTS_A = [['MTK','Matematika'],['BIN','Bahasa Indonesia'],['IPA','Ilmu Pengetahuan Alam'],['PAI','Pendidikan Agama']];
const SUBJECTS_B = [['MTK','Matematika'],['BIN','Bahasa Indonesia'],['IPS','Ilmu Pengetahuan Sosial'],['PJOK','Pendidikan Jasmani']];
// TSA/TCA: [classKey, subjectCode, teacherN]  (teacher 5=A1, 6=A2, 7=B1)
const ASSIGN = [
  ['A1','MTK',5],['A1','BIN',6],['A1','IPA',5],['A1','PAI',6],
  ['B1','MTK',7],['B1','BIN',7],['B1','IPS',7],['B1','PJOK',7],
];
// jadwal: [classKey, subjectCode, teacherN, weekday, start, end, room]
const SCHEDULES = [
  ['A1','MTK',5,1,'07:00','07:35','R.3A'],['A1','BIN',6,2,'07:00','07:35','R.3A'],
  ['A1','IPA',5,3,'08:00','08:35','R.3A'],['A1','PAI',6,4,'08:00','08:35','R.3A'],
  ['B1','MTK',7,1,'07:00','07:35','R.4A'],['B1','BIN',7,2,'07:00','07:35','R.4A'],
  ['B1','IPS',7,3,'08:00','08:35','R.4A'],['B1','PJOK',7,5,'10:00','10:35','GOR'],
];
// penilaian: [classKey, subjectCode, teacherN, judul] — grades published utk semua siswa
const ASSESSMENTS = [
  ['A1','MTK',5,'UH Matematika Bab 1'],
  ['A1','BIN',6,'UH Bahasa Indonesia Bab 1'],
  ['B1','MTK',7,'UH Matematika Bab 1'],
  ['B1','BIN',7,'UH Bahasa Indonesia Bab 1'],
];
// tugas: [classKey, subjectCode, teacherN, judul]
const HOMEWORK = [
  ['A1','MTK',5,'Tugas Matematika 3A #1'],['A1','BIN',6,'Tugas Bahasa Indonesia 3A #1'],
  ['B1','MTK',7,'Tugas Matematika 4A #1'],['B1','BIN',7,'Tugas Bahasa Indonesia 4A #1'],
];
// kuis: [classKey, subjectCode, teacherN, judul]
const QUIZZES = [
  ['A1','IPA',5,'Kuis IPA 3A'],['B1','IPS',7,'Kuis IPS 4A'],
];
// pengumuman: [school, judul, isi, pembuat]
const ANNOUNCEMENTS = [
  [SCHOOL_A,'Rapor Ganjil segera terbit','Warga CB1, rapor Ganjil 2026/2027 akan terbit akhir periode. Pastikan semua penilaian sudah diinput.',2],
  [SCHOOL_B,'Libur semester','Warga CB2, libur semester dimulai 19 Desember 2026.',3],
];
// guardian links: [guardianN, schoolId, studentNoPrefix-list]
const GUARDIAN_LINKS = [
  [8, SCHOOL_A, ['CBA-001','CBA-002']],
  [9, SCHOOL_B, ['CBB-001','CBB-002']],
  [10,SCHOOL_A, ['CBA-003']],
  [10,SCHOOL_B, ['CBB-003']],
];

const FIRST = ['Aisyah','Bima','Citra','Dimas','Elang','Fitri','Gilang','Hana','Ilham','Jihan','Kirana','Lukman','Maya','Naufal','Oki','Putri','Rafi','Sinta','Taufik','Umaira','Vino','Wulan','Yusuf','Zahra','Arka'];
const LAST = ['Pratama','Sari','Ramadhan','Lestari','Mahendra','Safitri','Fadillah','Amelia','Dewi','Hakim'];
const sno = (prefix,i) => `${prefix}-${String(i).padStart(3,'0')}`;
const sname = (prefix,i) => `${FIRST[(i*5+prefix.charCodeAt(0))%FIRST.length]} ${LAST[(i*3+prefix.charCodeAt(1))%LAST.length]}`;

const q = s => `'${String(s).replace(/'/g,"''")}'`;

function buildSeedSql(){
  const st=[];
  st.push(`INSERT INTO public.tenants(id,slug,name,status) VALUES('${TENANT}',${q(TENANT_SLUG)},${q(TENANT_NAME)},'active') ON CONFLICT(slug) DO NOTHING`);
  st.push(`INSERT INTO public.schools(id,tenant_id,code,name,status) VALUES
    ('${SCHOOL_A}','${TENANT}','CB1',${q(SCHOOL_A_NAME)},'active'),
    ('${SCHOOL_B}','${TENANT}','CB2',${q(SCHOOL_B_NAME)},'active')
    ON CONFLICT(tenant_id,code) DO NOTHING`);

  // users + auth
  const values=USERS.map(([n,e,m])=>`(${n},${q(e)},${q(m)})`).join(',');
  const mv=USERS.flatMap(([n,,,ms])=>ms.map(([s,r])=>`('${TENANT}'::uuid,${s?`'${s}'::uuid`:'NULL::uuid'},'${uid(n)}'::uuid,${q(r)},'active')`)).join(',');
  st.push(`DO $$
DECLARE rec record; v_uid uuid; v_auth uuid; v_email text;
BEGIN
  FOR rec IN SELECT * FROM (VALUES ${values}) AS x(n,email,display_name) LOOP
    v_uid := '${pid(1)}'::uuid; -- placeholder, dioverride di bawah
    v_auth := 'bb33cc44-0003-4a10-9a10-' || lpad(rec.n::text,12,'0');
    v_email := rec.email;
    IF EXISTS(SELECT 1 FROM auth.users WHERE email=v_email) THEN
      SELECT id INTO v_uid FROM auth.users WHERE email=v_email;
    ELSE
      INSERT INTO auth.users(instance_id,id,aud,role,email,encrypted_password,
        email_confirmed_at,invited_at,confirmation_token,recovery_token,
        email_change_token_new,email_change,last_sign_in_at,
        raw_app_meta_data,raw_user_meta_data,is_super_admin,created_at,updated_at,
        phone,phone_confirmed_at,phone_change,phone_change_token,
        email_change_token_current,email_change_confirm_status,
        reauthentication_token,is_sso_user)
      VALUES('00000000-0000-0000-0000-000000000000',v_auth,
        'authenticated','authenticated',v_email,
        extensions.crypt(${q(PASSWORD)},extensions.gen_salt('bf')),
        now(),now(),'','','','',NULL,
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object('display_name',rec.display_name,'email_verified',true),
        false,now(),now(),NULL,NULL,'','','',0,'',false);
      INSERT INTO auth.identities(id,provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
      VALUES(gen_random_uuid(),v_auth::text,v_auth,
        jsonb_build_object('sub',v_auth::text,'email',v_email,'email_verified',true,'phone_verified',false),
        'email',now(),now(),now());
      v_uid := v_auth;
    END IF;
    IF NOT EXISTS(SELECT 1 FROM public.users WHERE id=v_uid) THEN
      INSERT INTO public.users(id,auth_subject,email) VALUES(v_uid,v_uid::text,v_email);
    END IF;
  END LOOP;
END $$`);

  st.push(`INSERT INTO public.memberships(tenant_id,school_id,user_id,role_code,status)
SELECT v.tenant_id,v.school_id,v.user_id,v.role_code,'active'
FROM (VALUES ${mv}) AS v(tenant_id,school_id,user_id,role_code)
WHERE NOT EXISTS(SELECT 1 FROM public.memberships m WHERE m.user_id=v.user_id AND m.role_code=v.role_code AND m.school_id IS NOT DISTINCT FROM v.school_id AND m.status='active')`);

  // periode + mapel + kelas + siswa + enrollment
  for(const [school,,sname2] of [[SCHOOL_A,null,SCHOOL_A_NAME],[SCHOOL_B,null,SCHOOL_B_NAME]]){
    st.push(`INSERT INTO public.academic_periods(tenant_id,school_id,code,starts_on,ends_on,status)
SELECT '${TENANT}','${school}',${q(PERIOD)},'2026-07-13','2026-12-18','active'
WHERE NOT EXISTS(SELECT 1 FROM public.academic_periods WHERE school_id='${school}' AND code=${q(PERIOD)})`);
  }
  for(const [school,,cls] of [[SCHOOL_A,null,CLASSES[0]],[SCHOOL_B,null,CLASSES[1]]]){
    const subs = school===SCHOOL_A?SUBJECTS_A:SUBJECTS_B;
    for(const [code,name] of subs){
      st.push(`INSERT INTO public.subjects(tenant_id,school_id,code,name) VALUES('${TENANT}','${school}',${q(code)},${q(name)}) ON CONFLICT(tenant_id,school_id,code) DO NOTHING`);
    }
  }
  for(const [school,key,cname,count,prefix] of CLASSES){
    st.push(`INSERT INTO public.school_classes(tenant_id,school_id,name,academic_year)
SELECT '${TENANT}','${school}',${q(cname)},${q(YEAR)}
WHERE NOT EXISTS(SELECT 1 FROM public.school_classes WHERE school_id='${school}' AND name=${q(cname)} AND academic_year=${q(YEAR)})`);
    for(let i=1;i<=count;i++){
      st.push(`INSERT INTO public.students(tenant_id,school_id,local_student_no,display_name,status)
VALUES('${TENANT}','${school}',${q(sno(prefix,i))},${q(sname(prefix,i))},'active')
ON CONFLICT(tenant_id,school_id,local_student_no) DO NOTHING`);
    }
    st.push(`INSERT INTO public.class_student_enrollments(tenant_id,school_id,class_id,student_id,status)
SELECT '${TENANT}','${school}',c.id,st.id,'active'
FROM public.school_classes c JOIN public.students st ON st.school_id='${school}' AND st.local_student_no LIKE ${q(prefix+'-%')}
WHERE c.school_id='${school}' AND c.name=${q(cname)}
  AND NOT EXISTS(SELECT 1 FROM public.class_student_enrollments e WHERE e.class_id=c.id AND e.student_id=st.id AND e.status='active')`);
  }

  // TSA + TCA
  for(const [ck,sc,tn] of ASSIGN){
    const cls=CLASSES.find(c=>c[1]===ck);
    st.push(`INSERT INTO public.teacher_class_assignments(tenant_id,school_id,class_id,teacher_user_id,status)
SELECT '${TENANT}','${cls[0]}',c.id,'${uid(tn)}','active' FROM public.school_classes c
WHERE c.school_id='${cls[0]}' AND c.name=${q(cls[2])}
  AND NOT EXISTS(SELECT 1 FROM public.teacher_class_assignments t WHERE t.class_id=c.id AND t.teacher_user_id='${uid(tn)}' AND t.status='active')`);
    st.push(`INSERT INTO public.teacher_subject_assignments(tenant_id,school_id,class_id,subject_id,teacher_user_id,status)
SELECT '${TENANT}','${cls[0]}',c.id,sj.id,'${uid(tn)}','active'
FROM public.school_classes c, public.subjects sj
WHERE c.school_id='${cls[0]}' AND c.name=${q(cls[2])} AND sj.school_id='${cls[0]}' AND sj.code=${q(sc)}
  AND NOT EXISTS(SELECT 1 FROM public.teacher_subject_assignments t WHERE t.class_id=c.id AND t.subject_id=sj.id AND t.teacher_user_id='${uid(tn)}' AND t.status='active')`);
  }

  // jadwal
  for(const [ck,sc,tn,wd,start,end,room] of SCHEDULES){
    const cls=CLASSES.find(c=>c[1]===ck);
    st.push(`INSERT INTO public.lesson_schedules(tenant_id,school_id,class_id,subject_id,teacher_user_id,weekday,start_time,end_time,room,academic_year)
SELECT '${TENANT}','${cls[0]}',c.id,sj.id,'${uid(tn)}',${wd},'${start}','${end}',${q(room)},${q(YEAR)}
FROM public.school_classes c, public.subjects sj
WHERE c.school_id='${cls[0]}' AND c.name=${q(cls[2])} AND sj.school_id='${cls[0]}' AND sj.code=${q(sc)}
  AND NOT EXISTS(SELECT 1 FROM public.lesson_schedules ls WHERE ls.class_id=c.id AND ls.subject_id=sj.id AND ls.weekday=${wd} AND ls.status='active')`);
  }

  // guardian links
  for(const [gn,school,nos] of GUARDIAN_LINKS){
    for(const no of nos){
      st.push(`INSERT INTO public.guardian_student_links(tenant_id,school_id,student_id,guardian_user_id,relationship_code,verification_status,verified_by,verified_at)
SELECT '${TENANT}',e.school_id,e.student_id,'${uid(gn)}','parent','verified','${uid(school===SCHOOL_A?2:3)}',now()
FROM public.class_student_enrollments e JOIN public.students st ON st.id=e.student_id AND st.school_id=e.school_id
WHERE e.school_id='${school}' AND e.status='active' AND st.local_student_no=${q(no)}
  AND NOT EXISTS(SELECT 1 FROM public.guardian_student_links g WHERE g.guardian_user_id='${uid(gn)}' AND g.student_id=e.student_id AND g.verification_status='verified')`);
    }
  }

  // assessments + grades published (semua siswa, skor deterministik)
  let aidN=1;
  for(const [ck,sc,tn,title] of ASSESSMENTS){
    const cls=CLASSES.find(c=>c[1]===ck);
    const aid=`bb33cc44-0004-4a10-9a10-${String(aidN++).padStart(12,'0')}`;
    st.push(`INSERT INTO public.assessments(id,tenant_id,school_id,class_id,subject_id,period_id,title,max_score,status,published_at,created_by)
SELECT '${aid}','${TENANT}','${cls[0]}',c.id,sj.id,ap.id,${q(title)},100,'published',now(),'${uid(tn)}'
FROM public.school_classes c, public.subjects sj, public.academic_periods ap
WHERE c.school_id='${cls[0]}' AND c.name=${q(cls[2])} AND sj.school_id='${cls[0]}' AND sj.code=${q(sc)} AND ap.school_id='${cls[0]}' AND ap.code=${q(PERIOD)}
  AND NOT EXISTS(SELECT 1 FROM public.assessments a WHERE a.id='${aid}')`);
    st.push(`INSERT INTO public.student_grades(id,tenant_id,school_id,assessment_id,student_id,score,status,published_at,revision,submitted_by,submitted_at,approved_by,approved_at,published_by)
SELECT ('bb33cc44-0005-4a10-9a10-'||substr(md5(st.id||'${aid}'),1,12))::uuid,
       '${TENANT}','${cls[0]}','${aid}',st.id,
       60+((hashtext(st.local_student_no||'${aid}')%36))::numeric,
       'published',now(),1,'${uid(tn)}',now(),'${uid(cls[0]===SCHOOL_A?2:3)}',now(),'${uid(cls[0]===SCHOOL_A?2:3)}'
FROM public.students st
JOIN public.class_student_enrollments e ON e.student_id=st.id AND e.class_id=(SELECT id FROM public.school_classes WHERE school_id='${cls[0]}' AND name=${q(cls[2])}) AND e.status='active'
WHERE st.school_id='${cls[0]}'
  AND NOT EXISTS(SELECT 1 FROM public.student_grades g WHERE g.assessment_id='${aid}' AND g.student_id=st.id)`);
  }

  // attendance: 1 sesi published per kelas (kemarin)
  let sessN=1;
  for(const [school,,cls] of [[SCHOOL_A,null,CLASSES[0]],[SCHOOL_B,null,CLASSES[1]]]){
    const sid=`bb33cc44-0006-4a10-9a10-${String(sessN++).padStart(12,'0')}`;
    st.push(`INSERT INTO public.attendance_sessions(id,tenant_id,school_id,class_id,period_id,session_date,state,published_at)
SELECT '${sid}','${TENANT}','${school}',c.id,ap.id,CURRENT_DATE-1,'published',now()
FROM public.school_classes c, public.academic_periods ap
WHERE c.school_id='${school}' AND c.name=${q(cls[2])} AND ap.school_id='${school}' AND ap.code=${q(PERIOD)}
  AND NOT EXISTS(SELECT 1 FROM public.attendance_sessions s WHERE s.id='${sid}')`);
    st.push(`INSERT INTO public.attendance_records(tenant_id,school_id,session_id,student_id,attendance_code)
SELECT '${TENANT}','${school}','${sid}',st.id,
  CASE WHEN (hashtext(st.local_student_no||'att')%20)=0 THEN 'sick' WHEN (hashtext(st.local_student_no||'att')%23)=0 THEN 'absent' ELSE 'present' END
FROM public.students st
JOIN public.class_student_enrollments e ON e.student_id=st.id AND e.class_id=(SELECT id FROM public.school_classes WHERE school_id='${school}' AND name=${q(cls[2])}) AND e.status='active'
WHERE st.school_id='${school}'
  AND NOT EXISTS(SELECT 1 FROM public.attendance_records r WHERE r.session_id='${sid}' AND r.student_id=st.id)`);
  }

  // homework + quiz + announcement + P5
  for(const [ck,sc,tn,title] of HOMEWORK){
    const cls=CLASSES.find(c=>c[1]===ck);
    st.push(`INSERT INTO public.homework_assignments(tenant_id,school_id,class_id,subject_id,teacher_user_id,title,instructions,assigned_on,due_on,max_score,status,published_at)
SELECT '${TENANT}','${cls[0]}',c.id,sj.id,'${uid(tn)}',${q(title)},'Kerjakan di buku tugas.',CURRENT_DATE,CURRENT_DATE+7,100,'published',now()
FROM public.school_classes c, public.subjects sj
WHERE c.school_id='${cls[0]}' AND c.name=${q(cls[2])} AND sj.school_id='${cls[0]}' AND sj.code=${q(sc)}
  AND NOT EXISTS(SELECT 1 FROM public.homework_assignments h WHERE h.school_id='${cls[0]}' AND h.title=${q(title)})`);
  }
  let qzN=1;
  for(const [ck,sc,tn,title] of QUIZZES){
    const cls=CLASSES.find(c=>c[1]===ck);
    st.push(`INSERT INTO public.quiz_schedules(tenant_id,school_id,class_id,subject_id,teacher_user_id,title,quiz_on,max_score,status,notes)
SELECT '${TENANT}','${cls[0]}',c.id,sj.id,'${uid(tn)}',${q(title)},CURRENT_DATE+3,100,'scheduled','Kuis dadakan'
FROM public.school_classes c, public.subjects sj
WHERE c.school_id='${cls[0]}' AND c.name=${q(cls[2])} AND sj.school_id='${cls[0]}' AND sj.code=${q(sc)}
  AND NOT EXISTS(SELECT 1 FROM public.quiz_schedules q WHERE q.school_id='${cls[0]}' AND q.title=${q(title)})`);
  }
  for(const [school,title,body,by] of ANNOUNCEMENTS){
    st.push(`INSERT INTO public.announcements(tenant_id,school_id,title,body,audience_role,audience_class_id,status,published_at,created_by)
SELECT '${TENANT}','${school}',${q(title)},${q(body)},NULL,NULL,'published',now(),'${uid(by)}'
WHERE NOT EXISTS(SELECT 1 FROM public.announcements WHERE school_id='${school}' AND title=${q(title)})`);
  }
  // P5: 3 record untuk siswa ter-link ortu
  st.push(`INSERT INTO public.p5_tahfizh_assessments(tenant_id,school_id,student_id,category,indicator,score,note,assessed_by,assessed_on)
SELECT '${TENANT}',g.school_id,g.student_id,'p5','Kerja sama kelompok',85,'Baik','${uid(5)}',CURRENT_DATE-2
FROM public.guardian_student_links g WHERE g.guardian_user_id='${uid(8)}' AND g.verification_status='verified'
  AND NOT EXISTS(SELECT 1 FROM public.p5_tahfizh_assessments p WHERE p.student_id=g.student_id AND p.category='p5')`);
  st.push(`INSERT INTO public.p5_tahfizh_assessments(tenant_id,school_id,student_id,category,indicator,score,note,assessed_by,assessed_on)
SELECT '${TENANT}',g.school_id,g.student_id,'tahfizh','Hafalan Juz 30',90,'Lancar','${uid(7)}',CURRENT_DATE-2
FROM public.guardian_student_links g WHERE g.guardian_user_id='${uid(9)}' AND g.verification_status='verified'
  AND NOT EXISTS(SELECT 1 FROM public.p5_tahfizh_assessments p WHERE p.student_id=g.student_id AND p.category='tahfizh')`);

  // skala nilai: default 0-100 + huruf untuk MTK sekolah A
  st.push(`INSERT INTO public.grading_scales(tenant_id,school_id,name,type,scope,config,is_default,created_by)
SELECT '${TENANT}','${SCHOOL_A}','Skala Standar Demo','numeric','school','{"min":0,"max":100,"decimals":0}',true,'${uid(2)}'
WHERE NOT EXISTS(SELECT 1 FROM public.grading_scales WHERE school_id='${SCHOOL_A}' AND name='Skala Standar Demo')`);
  st.push(`INSERT INTO public.grading_scales(tenant_id,school_id,name,type,scope,subject_id,config,is_default,created_by)
SELECT '${TENANT}','${SCHOOL_A}','Skala Huruf MTK','letter','subject',sj.id,
  '{"bands":[{"min":85,"max":100,"label":"A","gpa":4},{"min":70,"max":84.99,"label":"B","gpa":3},{"min":55,"max":69.99,"label":"C","gpa":2},{"min":40,"max":54.99,"label":"D","gpa":1},{"min":0,"max":39.99,"label":"E","gpa":0}]}',false,'${uid(2)}'
FROM public.subjects sj WHERE sj.school_id='${SCHOOL_A}' AND sj.code='MTK'
  AND NOT EXISTS(SELECT 1 FROM public.grading_scales WHERE school_id='${SCHOOL_A}' AND name='Skala Huruf MTK')`);

  return st;
}

const VERIFY_SQL = `
SELECT 'tenants' k, count(*)::text v FROM public.tenants WHERE id='${TENANT}'
UNION ALL SELECT 'schools', count(*)::text FROM public.schools WHERE tenant_id='${TENANT}'
UNION ALL SELECT 'users', count(*)::text FROM public.users u JOIN public.memberships m ON m.user_id=u.id WHERE m.tenant_id='${TENANT}'
UNION ALL SELECT 'memberships', count(*)::text FROM public.memberships WHERE tenant_id='${TENANT}'
UNION ALL SELECT 'classes', count(*)::text FROM public.school_classes WHERE tenant_id='${TENANT}'
UNION ALL SELECT 'students', count(*)::text FROM public.students WHERE tenant_id='${TENANT}'
UNION ALL SELECT 'enrollments', count(*)::text FROM public.class_student_enrollments WHERE tenant_id='${TENANT}' AND status='active'
UNION ALL SELECT 'tsa', count(*)::text FROM public.teacher_subject_assignments WHERE tenant_id='${TENANT}' AND status='active'
UNION ALL SELECT 'tca', count(*)::text FROM public.teacher_class_assignments WHERE tenant_id='${TENANT}' AND status='active'
UNION ALL SELECT 'schedules', count(*)::text FROM public.lesson_schedules WHERE tenant_id='${TENANT}' AND status='active'
UNION ALL SELECT 'attendance_sessions', count(*)::text FROM public.attendance_sessions WHERE tenant_id='${TENANT}' AND state='published'
UNION ALL SELECT 'attendance_records', count(*)::text FROM public.attendance_records WHERE tenant_id='${TENANT}'
UNION ALL SELECT 'assessments', count(*)::text FROM public.assessments WHERE tenant_id='${TENANT}' AND status='published'
UNION ALL SELECT 'student_grades', count(*)::text FROM public.student_grades WHERE tenant_id='${TENANT}' AND status='published'
UNION ALL SELECT 'homework', count(*)::text FROM public.homework_assignments WHERE tenant_id='${TENANT}'
UNION ALL SELECT 'quizzes', count(*)::text FROM public.quiz_schedules WHERE tenant_id='${TENANT}'
UNION ALL SELECT 'announcements', count(*)::text FROM public.announcements WHERE tenant_id='${TENANT}'
UNION ALL SELECT 'guardian_links', count(*)::text FROM public.guardian_student_links WHERE tenant_id='${TENANT}' AND verification_status='verified'
UNION ALL SELECT 'p5', count(*)::text FROM public.p5_tahfizh_assessments WHERE tenant_id='${TENANT}'
UNION ALL SELECT 'grading_scales', count(*)::text FROM public.grading_scales WHERE tenant_id='${TENANT}'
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
        console.log('Seed pilot demo org selesai ('+stmts.length+' statement).');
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
