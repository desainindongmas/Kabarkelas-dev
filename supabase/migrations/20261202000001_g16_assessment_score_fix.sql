-- G16 fix: kabarkelas_create_assessment menulis student_grades.score=NULL
-- (skor hanya masuk assessment_attempts). Akibatnya g05_transition menolak
-- submit/approve/publish dengan 'Score must be within assessment range'.
-- Perbaikan: (1) backfill score dari attempt 'initial', (2) fungsi insert
-- student_grades.score = v_score.
BEGIN;

-- Backfill: isi score dari attempt initial untuk grade draft/submitted/approved
-- yang score-nya masih NULL.
UPDATE public.student_grades g
SET score = a.score
FROM public.assessment_attempts a
WHERE a.grade_id = g.id
  AND a.attempt_kind = 'initial'
  AND a.tenant_id = g.tenant_id
  AND a.school_id = g.school_id
  AND g.score IS NULL
  AND g.status <> 'published';

-- Fungsi: sama seperti G11 tapi score diisi v_score, bukan NULL.
CREATE OR REPLACE FUNCTION public.kabarkelas_create_assessment(
  p_school uuid, p_class uuid, p_subject uuid, p_period uuid,
  p_title text, p_max_score numeric, p_scores jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 v_actor uuid:=app.g05_actor();
 v_assess uuid; v_student uuid; v_score numeric; v_grade uuid; v_attempt uuid;
 v_entry jsonb; v_class public.school_classes%ROWTYPE;
BEGIN
 IF p_title IS NULL OR length(btrim(p_title))<3 THEN RAISE EXCEPTION 'Title required' USING ERRCODE='22023'; END IF;
 IF p_max_score IS NULL OR p_max_score<=0 THEN RAISE EXCEPTION 'Invalid max score' USING ERRCODE='22023'; END IF;
 IF p_scores IS NULL OR jsonb_typeof(p_scores)<>'array' THEN RAISE EXCEPTION 'Scores must be array' USING ERRCODE='22023'; END IF;
 SELECT * INTO v_class FROM public.school_classes WHERE id=p_class AND school_id=p_school;
 IF NOT FOUND THEN RAISE EXCEPTION 'Class unavailable' USING ERRCODE='42501'; END IF;
 -- teacher harus assigned ke mapel ini
 IF NOT EXISTS(SELECT 1 FROM public.teacher_subject_assignments tsa
   WHERE tsa.tenant_id=v_class.tenant_id AND tsa.school_id=p_school AND tsa.class_id=p_class
     AND tsa.subject_id=p_subject AND tsa.teacher_user_id=v_actor AND tsa.status='active') THEN
  RAISE EXCEPTION 'Subject not assigned' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.academic_periods ap WHERE ap.id=p_period AND ap.school_id=p_school AND ap.status='active') THEN
  RAISE EXCEPTION 'Period unavailable' USING ERRCODE='42501'; END IF;
 INSERT INTO public.assessments(tenant_id,school_id,class_id,subject_id,period_id,title,max_score,status,created_by)
 VALUES(v_class.tenant_id,p_school,p_class,p_subject,p_period,btrim(p_title),p_max_score,'draft',v_actor)
 RETURNING id INTO v_assess;
 FOR v_entry IN SELECT value FROM jsonb_array_elements(p_scores) LOOP
  SELECT s.id INTO v_student FROM public.students s
   JOIN public.class_student_enrollments e ON e.student_id=s.id AND e.class_id=p_class AND e.status='active'
   WHERE s.school_id=p_school AND s.status='active' AND s.id=(v_entry->>'student_id')::uuid;
  IF v_student IS NULL THEN RAISE EXCEPTION 'Student not in class' USING ERRCODE='42501'; END IF;
  v_score:=(v_entry->>'score')::numeric;
  IF v_score IS NULL OR v_score<0 OR v_score>p_max_score THEN RAISE EXCEPTION 'Score out of range' USING ERRCODE='23514'; END IF;
  INSERT INTO public.student_grades(tenant_id,school_id,assessment_id,student_id,score,status,revision)
  VALUES(v_class.tenant_id,p_school,v_assess,v_student,v_score,'draft',1)
  RETURNING id INTO v_grade;
  INSERT INTO public.assessment_attempts(tenant_id,school_id,grade_id,attempt_kind,score,recorded_by,note)
  VALUES(v_class.tenant_id,p_school,v_grade,'initial',v_score,v_actor,'input awal');
 END LOOP;
 RETURN v_assess;
END $$;
REVOKE ALL ON FUNCTION public.kabarkelas_create_assessment(uuid,uuid,uuid,uuid,text,numeric,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.kabarkelas_create_assessment(uuid,uuid,uuid,uuid,text,numeric,jsonb) TO authenticated;

COMMIT;
