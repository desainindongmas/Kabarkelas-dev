BEGIN;

-- UI G13: daftar penilaian (assessment) untuk cakupan skala + override per penilaian.
-- Staf saja (teacher/principal/school_admin); guardian/foundation_admin tidak perlu.
CREATE OR REPLACE FUNCTION app.g13_scale_assessments(p_school uuid)
RETURNS TABLE(id uuid,title text,class_name text,subject_name text,status text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT app.pilot_can(p_school,ARRAY['teacher','principal','school_admin']) THEN
  RAISE EXCEPTION 'School unavailable' USING ERRCODE='42501'; END IF;
 RETURN QUERY
 SELECT a.id,a.title,c.name,s.name,a.status
 FROM public.assessments a
 JOIN public.school_classes c ON c.id=a.class_id AND c.school_id=a.school_id AND c.tenant_id=a.tenant_id
 JOIN public.subjects s ON s.id=a.subject_id AND s.school_id=a.school_id AND s.tenant_id=a.tenant_id
 WHERE a.school_id=p_school
 ORDER BY a.title
 LIMIT 500;
END $$;
CREATE OR REPLACE FUNCTION public.kabarkelas_grading_scale_assessments(p_school uuid)
RETURNS TABLE(id uuid,title text,class_name text,subject_name text,status text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT * FROM app.g13_scale_assessments(p_school) $$;

REVOKE ALL ON FUNCTION app.g13_scale_assessments(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.kabarkelas_grading_scale_assessments(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION app.g13_scale_assessments(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.kabarkelas_grading_scale_assessments(uuid) TO authenticated;

COMMIT;
