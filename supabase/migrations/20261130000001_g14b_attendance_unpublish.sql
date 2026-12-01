-- G14b: attendance un-publish — published -> confirmed (bisa edit ulang lalu publish lagi).
BEGIN;

CREATE FUNCTION public.kabarkelas_attendance_unpublish(p_session uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_s record;
BEGIN
 SELECT * INTO v_s FROM public.attendance_sessions WHERE id=p_session;
 IF NOT FOUND THEN RAISE EXCEPTION 'Session not found' USING ERRCODE='22023'; END IF;
 IF NOT app.pilot_can(v_s.school_id,ARRAY['teacher','principal','school_admin']) THEN
  RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 IF v_s.state<>'published' THEN RAISE EXCEPTION 'Only published sessions can be unpublished' USING ERRCODE='22023'; END IF;
 UPDATE public.attendance_sessions SET state='confirmed',published_at=NULL WHERE id=p_session;
END $$;

DO $$
BEGIN
 EXECUTE 'REVOKE ALL ON FUNCTION public.kabarkelas_attendance_unpublish(uuid) FROM PUBLIC,anon,authenticated';
 EXECUTE 'GRANT EXECUTE ON FUNCTION public.kabarkelas_attendance_unpublish(uuid) TO authenticated';
END $$;

COMMIT;
