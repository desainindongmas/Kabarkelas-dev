-- G14: edit/hapus untuk modul pilot — tugas, kuis, jadwal, arsip pengumuman.
-- Pola mengikuti G12: RPC SECURITY DEFINER langsung di public + GRANT authenticated.
BEGIN;

-- ============ IZIN ==========
-- tugas/kuis: pembuat (teacher_user_id) atau principal/school_admin.
--   Hapus tugas/kuis ikut menghapus assignment_scores terkait (nilai tugas/kuis,
--   BUKAN student_grades — itu jalur penilaian akademik terpisah).
-- jadwal: pembuat atau principal/school_admin; hanya status='active'.
-- pengumuman: hanya principal/school_admin (sama seperti create); update isi
--   tetap 'published'; archive memindahkan ke status 'archived'.

-- ============ TUGAS ============
CREATE FUNCTION public.kabarkelas_homework_update(p_homework uuid,p_title text,p_instructions text,p_assigned date,p_due date,p_max numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_h record;
BEGIN
 SELECT * INTO v_h FROM public.homework_assignments WHERE id=p_homework;
 IF NOT FOUND THEN RAISE EXCEPTION 'Homework not found' USING ERRCODE='22023'; END IF;
 IF v_h.teacher_user_id<>app.current_user_id()
    AND NOT app.pilot_can(v_h.school_id,ARRAY['principal','school_admin']) THEN
  RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 IF length(trim(p_title))<3 OR p_due<p_assigned OR p_max<=0 THEN RAISE EXCEPTION 'Invalid homework' USING ERRCODE='22023'; END IF;
 UPDATE public.homework_assignments
  SET title=trim(p_title),instructions=NULLIF(trim(p_instructions),''),assigned_on=p_assigned,due_on=p_due,max_score=p_max
  WHERE id=p_homework;
END $$;

CREATE FUNCTION public.kabarkelas_homework_delete(p_homework uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_h record;
BEGIN
 SELECT * INTO v_h FROM public.homework_assignments WHERE id=p_homework;
 IF NOT FOUND THEN RAISE EXCEPTION 'Homework not found' USING ERRCODE='22023'; END IF;
 IF v_h.teacher_user_id<>app.current_user_id()
    AND NOT app.pilot_can(v_h.school_id,ARRAY['principal','school_admin']) THEN
  RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 DELETE FROM public.assignment_scores WHERE tenant_id=v_h.tenant_id AND school_id=v_h.school_id AND homework_id=p_homework;
 DELETE FROM public.homework_assignments WHERE id=p_homework;
END $$;

-- ============ KUIS ============
CREATE FUNCTION public.kabarkelas_quiz_update(p_quiz uuid,p_title text,p_quiz_on date,p_start time,p_end time,p_max numeric,p_notes text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_q record;
BEGIN
 SELECT * INTO v_q FROM public.quiz_schedules WHERE id=p_quiz;
 IF NOT FOUND THEN RAISE EXCEPTION 'Quiz not found' USING ERRCODE='22023'; END IF;
 IF v_q.teacher_user_id<>app.current_user_id()
    AND NOT app.pilot_can(v_q.school_id,ARRAY['principal','school_admin']) THEN
  RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 IF length(trim(p_title))<3 OR p_quiz_on IS NULL OR p_max<=0 THEN RAISE EXCEPTION 'Invalid quiz' USING ERRCODE='22023'; END IF;
 IF (p_start IS NULL)<>(p_end IS NULL) OR (p_start IS NOT NULL AND p_end<=p_start) THEN
  RAISE EXCEPTION 'Invalid quiz time' USING ERRCODE='22023'; END IF;
 UPDATE public.quiz_schedules
  SET title=trim(p_title),quiz_on=p_quiz_on,start_time=p_start,end_time=p_end,max_score=p_max,notes=NULLIF(trim(p_notes),'')
  WHERE id=p_quiz;
END $$;

CREATE FUNCTION public.kabarkelas_quiz_delete(p_quiz uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_q record;
BEGIN
 SELECT * INTO v_q FROM public.quiz_schedules WHERE id=p_quiz;
 IF NOT FOUND THEN RAISE EXCEPTION 'Quiz not found' USING ERRCODE='22023'; END IF;
 IF v_q.teacher_user_id<>app.current_user_id()
    AND NOT app.pilot_can(v_q.school_id,ARRAY['principal','school_admin']) THEN
  RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 DELETE FROM public.assignment_scores WHERE tenant_id=v_q.tenant_id AND school_id=v_q.school_id AND quiz_id=p_quiz;
 DELETE FROM public.quiz_schedules WHERE id=p_quiz;
END $$;

-- ============ JADWAL ============
CREATE FUNCTION public.kabarkelas_schedule_update(p_schedule uuid,p_class uuid,p_subject uuid,p_weekday smallint,p_start time,p_end time,p_room text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_s record;
BEGIN
 SELECT * INTO v_s FROM public.lesson_schedules WHERE id=p_schedule;
 IF NOT FOUND THEN RAISE EXCEPTION 'Schedule not found' USING ERRCODE='22023'; END IF;
 IF v_s.status<>'active' THEN RAISE EXCEPTION 'Schedule already ended' USING ERRCODE='22023'; END IF;
 IF v_s.teacher_user_id<>app.current_user_id()
    AND NOT app.pilot_can(v_s.school_id,ARRAY['principal','school_admin']) THEN
  RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 IF p_weekday<1 OR p_weekday>7 OR p_end<=p_start THEN RAISE EXCEPTION 'Invalid schedule' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.school_classes c WHERE c.id=p_class AND c.school_id=v_s.school_id)
    OR NOT EXISTS(SELECT 1 FROM public.subjects sj WHERE sj.id=p_subject AND sj.school_id=v_s.school_id) THEN
  RAISE EXCEPTION 'Class or subject invalid' USING ERRCODE='22023'; END IF;
 -- guru hanya boleh jadwal mapel yang ditugaskan (sama seperti create)
 IF v_s.teacher_user_id=app.current_user_id() AND NOT app.pilot_can(v_s.school_id,ARRAY['principal','school_admin']) THEN
  IF NOT EXISTS(SELECT 1 FROM public.teacher_class_assignments tc JOIN public.teacher_subject_assignments tsa
     ON tsa.class_id=tc.class_id AND tsa.subject_id=p_subject AND tsa.teacher_user_id=tc.teacher_user_id AND tsa.status='active' AND tsa.school_id=tc.school_id AND tsa.tenant_id=tc.tenant_id
     WHERE tc.school_id=v_s.school_id AND tc.class_id=p_class AND tc.teacher_user_id=app.current_user_id() AND tc.status='active') THEN
   RAISE EXCEPTION 'Not assigned to this class/subject' USING ERRCODE='42501'; END IF;
 END IF;
 UPDATE public.lesson_schedules
  SET class_id=p_class,subject_id=p_subject,weekday=p_weekday,start_time=p_start,end_time=p_end,room=NULLIF(trim(p_room),'')
  WHERE id=p_schedule;
END $$;

-- ============ PENGUMUMAN ============
CREATE FUNCTION public.kabarkelas_announce_update(p_announcement uuid,p_title text,p_body text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_a record;
BEGIN
 SELECT * INTO v_a FROM public.announcements WHERE id=p_announcement;
 IF NOT FOUND THEN RAISE EXCEPTION 'Announcement not found' USING ERRCODE='22023'; END IF;
 IF NOT app.pilot_can(v_a.school_id,ARRAY['principal','school_admin']) THEN
  RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 IF length(trim(p_title))<3 OR length(trim(p_body))<10 THEN
  RAISE EXCEPTION 'Title/body too short' USING ERRCODE='22023'; END IF;
 UPDATE public.announcements SET title=trim(p_title),body=trim(p_body) WHERE id=p_announcement;
END $$;

CREATE FUNCTION public.kabarkelas_announce_archive(p_announcement uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_a record;
BEGIN
 SELECT * INTO v_a FROM public.announcements WHERE id=p_announcement;
 IF NOT FOUND THEN RAISE EXCEPTION 'Announcement not found' USING ERRCODE='22023'; END IF;
 IF NOT app.pilot_can(v_a.school_id,ARRAY['principal','school_admin']) THEN
  RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 UPDATE public.announcements SET status='archived',published_at=NULL WHERE id=p_announcement;
END $$;

-- ============ Grants ============
DO $$
DECLARE fn text;
BEGIN
 FOREACH fn IN ARRAY ARRAY[
  'public.kabarkelas_homework_update(uuid,text,text,date,date,numeric)',
  'public.kabarkelas_homework_delete(uuid)',
  'public.kabarkelas_quiz_update(uuid,text,date,time,time,numeric,text)',
  'public.kabarkelas_quiz_delete(uuid)',
  'public.kabarkelas_schedule_update(uuid,uuid,uuid,smallint,time,time,text)',
  'public.kabarkelas_announce_update(uuid,text,text)',
  'public.kabarkelas_announce_archive(uuid)'
 ] LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',fn);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated',fn);
 END LOOP;
END $$;

COMMIT;
