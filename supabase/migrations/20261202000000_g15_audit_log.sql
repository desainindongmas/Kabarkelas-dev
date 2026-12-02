-- G15: audit log terpadu untuk UI — gabungan academic_workflow_events +
-- development_observation_audit. Akses: principal & school_admin saja
-- (audit log berisi data lintas peran; guru/orang tua tidak perlu).
BEGIN;

CREATE FUNCTION public.kabarkelas_audit_log(p_school uuid,p_limit integer DEFAULT 100)
RETURNS TABLE(occurred_at timestamptz,source text,action text,resource_type text,resource_label text,actor_name text,detail text,reason text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT app.pilot_can(p_school,ARRAY['principal','school_admin']) THEN
  RAISE EXCEPTION 'Audit log hanya untuk kepala sekolah/admin' USING ERRCODE='42501'; END IF;
 RETURN QUERY
 -- 1) academic_workflow_events (nilai, kehadiran, rapor, dsb.)
 SELECT e.occurred_at,'workflow'::text,e.action,e.resource_type,
   CASE e.resource_type
     WHEN 'assessment' THEN (SELECT a.title FROM public.assessments a WHERE a.id=e.resource_id AND a.school_id=e.school_id)
     WHEN 'grade' THEN (SELECT s.display_name||' · '||a.title FROM public.student_grades g JOIN public.students s ON s.id=g.student_id AND s.school_id=g.school_id JOIN public.assessments a ON a.id=g.assessment_id AND a.school_id=g.school_id WHERE g.id=e.resource_id)
     WHEN 'attendance_session' THEN (SELECT 'Sesi '||to_char(s.session_date,'DD/MM/YYYY') FROM public.attendance_sessions s WHERE s.id=e.resource_id AND s.school_id=e.school_id)
     WHEN 'report_card' THEN (SELECT 'Rapor kelas '||c.name FROM public.school_report_reviews r JOIN public.school_classes c ON c.id=r.class_id AND c.school_id=r.school_id WHERE r.id=e.resource_id)
     ELSE NULL
   END,
   COALESCE(u.email,'Sistem'),
   COALESCE(e.from_state,'—')||' → '||e.to_state,
   e.reason
 FROM public.academic_workflow_events e
 LEFT JOIN public.users u ON u.id=e.actor_user_id
 WHERE e.school_id=p_school
 UNION ALL
 -- 2) development_observation_audit (koreksi/cabut observasi)
 SELECT d.created_at,'observasi'::text,d.action,'development_observation'::text,
   (SELECT s.display_name||' · '||o.indicator_label
    FROM public.student_development_observations o
    JOIN public.students s ON s.id=o.student_id AND s.school_id=o.school_id
    WHERE o.id=d.observation_id),
   COALESCE(u.email,'Sistem'),
   'revisi '||d.previous_revision||'→'||d.new_revision||' · skor '||d.previous_score||'→'||d.new_score,
   d.reason
 FROM public.development_observation_audit d
 LEFT JOIN public.users u ON u.id=d.actor_user_id
 WHERE d.school_id=p_school
 ORDER BY 1 DESC
 LIMIT LEAST(GREATEST(p_limit,1),500);
END $$;

CREATE FUNCTION public.kabarkelas_audit_log_access(p_school uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT app.pilot_can(p_school,ARRAY['principal','school_admin'])
$$;

DO $$
BEGIN
 EXECUTE 'REVOKE ALL ON FUNCTION public.kabarkelas_audit_log(uuid,integer) FROM PUBLIC,anon,authenticated';
 EXECUTE 'REVOKE ALL ON FUNCTION public.kabarkelas_audit_log_access(uuid) FROM PUBLIC,anon,authenticated';
 EXECUTE 'GRANT EXECUTE ON FUNCTION public.kabarkelas_audit_log(uuid,integer) TO authenticated';
 EXECUTE 'GRANT EXECUTE ON FUNCTION public.kabarkelas_audit_log_access(uuid) TO authenticated';
END $$;

COMMIT;
