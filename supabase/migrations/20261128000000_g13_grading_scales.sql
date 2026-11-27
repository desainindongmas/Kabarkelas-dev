BEGIN;
-- student_grades belum punya UNIQUE(tenant_id,school_id,id) — tambahkan agar
-- grade_display_cache bisa FK komposit konsisten dengan tabel lain.
ALTER TABLE public.student_grades ADD CONSTRAINT student_grades_tenant_school_id_key UNIQUE(tenant_id,school_id,id);


-- ============ 1) GRADING SCALES (definisi skala per sekolah) ============
CREATE TABLE public.grading_scales(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL, school_id uuid NOT NULL,
  name text NOT NULL CHECK(length(trim(name))>=3),
  type text NOT NULL CHECK(type IN('numeric','letter','gpa','custom')),
  scope text NOT NULL DEFAULT 'school' CHECK(scope IN('school','subject','assessment')),
  subject_id uuid,
  assessment_id uuid,
  config jsonb NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK(status IN('active','retired')),
  version integer NOT NULL DEFAULT 1 CHECK(version>0),
  created_by uuid NOT NULL REFERENCES public.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(tenant_id,school_id) REFERENCES public.schools(tenant_id,id),
  FOREIGN KEY(tenant_id,school_id,subject_id) REFERENCES public.subjects(tenant_id,school_id,id),
  FOREIGN KEY(tenant_id,school_id,assessment_id) REFERENCES public.assessments(tenant_id,school_id,id),
  UNIQUE(tenant_id,school_id,id),
  CHECK((scope='school' AND subject_id IS NULL AND assessment_id IS NULL)
     OR (scope='subject' AND subject_id IS NOT NULL AND assessment_id IS NULL)
     OR (scope='assessment' AND assessment_id IS NOT NULL)),
  CHECK(jsonb_typeof(config)='object')
);
CREATE INDEX grading_scales_school_idx ON public.grading_scales(tenant_id,school_id,status,is_default);
CREATE INDEX grading_scales_subject_idx ON public.grading_scales(tenant_id,school_id,subject_id) WHERE subject_id IS NOT NULL;
CREATE INDEX grading_scales_assessment_idx ON public.grading_scales(tenant_id,school_id,assessment_id) WHERE assessment_id IS NOT NULL;

-- hanya satu default per sekolah
CREATE UNIQUE INDEX grading_scales_one_default ON public.grading_scales(tenant_id,school_id) WHERE is_default AND status='active';

-- ============ 2) ASSESSMENT SCALE OVERRIDE ============
CREATE TABLE public.assessment_scale_override(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL, school_id uuid NOT NULL,
  assessment_id uuid NOT NULL,
  scale_id uuid NOT NULL,
  reason text,
  created_by uuid NOT NULL REFERENCES public.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(tenant_id,school_id,assessment_id) REFERENCES public.assessments(tenant_id,school_id,id),
  FOREIGN KEY(tenant_id,school_id,scale_id) REFERENCES public.grading_scales(tenant_id,school_id,id),
  UNIQUE(tenant_id,school_id,assessment_id)
);

-- ============ 3) GRADE DISPLAY CACHE ============
CREATE TABLE public.grade_display_cache(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL, school_id uuid NOT NULL,
  grade_id uuid NOT NULL,
  scale_id uuid NOT NULL,
  raw_score numeric NOT NULL,
  display_label text NOT NULL,
  display_value numeric,
  computed_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(tenant_id,school_id,grade_id) REFERENCES public.student_grades(tenant_id,school_id,id) ON DELETE CASCADE,
  FOREIGN KEY(tenant_id,school_id,scale_id) REFERENCES public.grading_scales(tenant_id,school_id,id),
  UNIQUE(tenant_id,school_id,grade_id,scale_id)
);
CREATE INDEX grade_display_cache_grade_idx ON public.grade_display_cache(tenant_id,school_id,grade_id);

-- ============ 4) RLS ============
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['grading_scales','assessment_scale_override','grade_display_cache'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated',t);
 END LOOP;
END $$;

-- ============ 5) ROLE HELPERS ============
CREATE OR REPLACE FUNCTION app.g13_can_manage_scales(p_school uuid,p_actor uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(
  SELECT 1 FROM public.memberships m
  JOIN public.schools s ON s.id=m.school_id AND s.tenant_id=m.tenant_id AND s.status='active'
  JOIN public.tenants t ON t.id=m.tenant_id AND t.status='active'
  WHERE m.school_id=p_school AND m.user_id=p_actor AND m.status='active'
    AND m.role_code IN('principal','school_admin')
 )
$$;

CREATE OR REPLACE FUNCTION app.g13_can_read_scales(p_school uuid,p_actor uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(
  SELECT 1 FROM public.memberships m
  JOIN public.schools s ON s.id=m.school_id AND s.tenant_id=m.tenant_id AND s.status='active'
  JOIN public.tenants t ON t.id=m.tenant_id AND t.status='active'
  WHERE m.school_id=p_school AND m.user_id=p_actor AND m.status='active'
    AND m.role_code IN('principal','school_admin','teacher','guardian','foundation_admin','foundation_analyst')
 )
$$;

-- ============ 6) VALIDASI CONFIG ============
CREATE OR REPLACE FUNCTION app.g13_validate_scale_config(p_type text,p_config jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_min numeric; v_max numeric;
BEGIN
 IF p_config IS NULL OR jsonb_typeof(p_config)<>'object' THEN RETURN false; END IF;
 CASE p_type
  WHEN 'numeric' THEN
   v_min:=COALESCE((p_config->>'min')::numeric,0);
   v_max:=COALESCE((p_config->>'max')::numeric,100);
   RETURN v_min<v_max AND v_max<=1000;
  WHEN 'gpa' THEN
   v_min:=COALESCE((p_config->>'min')::numeric,0);
   v_max:=COALESCE((p_config->>'max')::numeric,4);
   RETURN v_min<v_max AND v_max<=10;
  WHEN 'letter' THEN
   RETURN jsonb_typeof(p_config->'bands')='array' AND jsonb_array_length(p_config->'bands')>=2;
  WHEN 'custom' THEN
   RETURN jsonb_typeof(p_config->'bands')='array' AND jsonb_array_length(p_config->'bands')>=1;
  ELSE RETURN false;
 END CASE;
EXCEPTION WHEN OTHERS THEN RETURN false;
END $$;

-- ============ 7) RESOLVE SKALA AKTIF UNTUK ASSESSMENT ============
CREATE OR REPLACE FUNCTION app.g13_resolve_scale(p_assessment uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_a public.assessments%ROWTYPE; v_scale uuid;
BEGIN
 SELECT * INTO v_a FROM public.assessments WHERE id=p_assessment;
 IF NOT FOUND THEN RETURN NULL; END IF;
 -- 1. override per assessment
 SELECT so.scale_id INTO v_scale FROM public.assessment_scale_override so
  JOIN public.grading_scales gs ON gs.id=so.scale_id AND gs.tenant_id=so.tenant_id AND gs.school_id=so.school_id AND gs.status='active'
  WHERE so.assessment_id=p_assessment AND so.tenant_id=v_a.tenant_id AND so.school_id=v_a.school_id;
 IF v_scale IS NOT NULL THEN RETURN v_scale; END IF;
 -- 2. scope assessment
 SELECT gs.id INTO v_scale FROM public.grading_scales gs
  WHERE gs.scope='assessment' AND gs.assessment_id=p_assessment AND gs.tenant_id=v_a.tenant_id AND gs.school_id=v_a.school_id AND gs.status='active'
  LIMIT 1;
 IF v_scale IS NOT NULL THEN RETURN v_scale; END IF;
 -- 3. scope subject (mapel assessment)
 SELECT gs.id INTO v_scale FROM public.grading_scales gs
  WHERE gs.scope='subject' AND gs.subject_id=v_a.subject_id AND gs.tenant_id=v_a.tenant_id AND gs.school_id=v_a.school_id AND gs.status='active'
  LIMIT 1;
 IF v_scale IS NOT NULL THEN RETURN v_scale; END IF;
 -- 4. default school
 SELECT gs.id INTO v_scale FROM public.grading_scales gs
  WHERE gs.tenant_id=v_a.tenant_id AND gs.school_id=v_a.school_id AND gs.scope='school' AND gs.is_default AND gs.status='active'
  LIMIT 1;
 IF v_scale IS NOT NULL THEN RETURN v_scale; END IF;
 -- 5. fallback: scale school manapun yang active
 SELECT gs.id INTO v_scale FROM public.grading_scales gs
  WHERE gs.tenant_id=v_a.tenant_id AND gs.school_id=v_a.school_id AND gs.scope='school' AND gs.status='active'
  ORDER BY gs.is_default DESC, gs.created_at LIMIT 1;
 RETURN v_scale;
END $$;

-- ============ 8) KONVERSI SKOR → LABEL ============
CREATE OR REPLACE FUNCTION app.g13_compute_label(p_score numeric,p_type text,p_config jsonb)
RETURNS TABLE(display_label text,display_value numeric) LANGUAGE plpgsql IMMUTABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_min numeric; v_max numeric; v_band record; v_val numeric; v_label text;
BEGIN
 IF p_score IS NULL THEN RETURN; END IF;
 CASE p_type
  WHEN 'numeric' THEN
   v_min:=COALESCE((p_config->>'min')::numeric,0);
   v_max:=COALESCE((p_config->>'max')::numeric,100);
   v_val:=LEAST(GREATEST(p_score,v_min),v_max);
   RETURN QUERY SELECT v_val::text, v_val;
  WHEN 'gpa' THEN
   v_min:=COALESCE((p_config->>'min')::numeric,0);
   v_max:=COALESCE((p_config->>'max')::numeric,4);
   v_val:=ROUND(LEAST(GREATEST(p_score,v_min),v_max),2);
   -- cari band untuk label
   FOR v_band IN SELECT value AS band FROM jsonb_array_elements(p_config->'bands') LOOP
    IF p_score >= COALESCE((v_band.band->>'min')::numeric,-999) THEN
     RETURN QUERY SELECT COALESCE(v_band.band->>'label',v_val::text), v_val;
     RETURN;
    END IF;
   END LOOP;
   RETURN QUERY SELECT v_val::text, v_val;
  WHEN 'letter' THEN
   FOR v_band IN SELECT value AS band FROM jsonb_array_elements(p_config->'bands') LOOP
    IF p_score >= COALESCE((v_band.band->>'min')::numeric,-999) AND p_score <= COALESCE((v_band.band->>'max')::numeric,999) THEN
     RETURN QUERY SELECT COALESCE(v_band.band->>'label','?'), COALESCE((v_band.band->>'gpa')::numeric,v_val);
     RETURN;
    END IF;
   END LOOP;
   -- fallback: cari band dengan min tertinggi yang <= score
   SELECT b->>'label' INTO v_label FROM jsonb_array_elements(p_config->'bands') b
    WHERE p_score >= COALESCE((b->>'min')::numeric,-999)
    ORDER BY (b->>'min')::numeric DESC LIMIT 1;
   IF v_label IS NOT NULL THEN
    RETURN QUERY SELECT v_label, NULL;
   ELSE
    RETURN QUERY SELECT '?', NULL;
   END IF;
  WHEN 'custom' THEN
   FOR v_band IN SELECT value AS band FROM jsonb_array_elements(p_config->'bands') LOOP
    IF p_score >= COALESCE((v_band.band->>'min')::numeric,-999) THEN
     RETURN QUERY SELECT COALESCE(v_band.band->>'label','?'), NULL;
     RETURN;
    END IF;
   END LOOP;
   RETURN QUERY SELECT '?', NULL;
  ELSE
   RETURN QUERY SELECT p_score::text, p_score;
 END CASE;
END $$;

-- ============ 9) HITUNG & SIMPAN DISPLAY LABEL ============
CREATE OR REPLACE FUNCTION app.g13_compute_grade_display(p_grade uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_g public.student_grades%ROWTYPE; v_scale public.grading_scales%ROWTYPE;
        v_scale_id uuid; v_label text; v_value numeric;
BEGIN
 SELECT * INTO v_g FROM public.student_grades WHERE id=p_grade;
 IF NOT FOUND OR v_g.score IS NULL THEN RETURN NULL; END IF;
 v_scale_id:=app.g13_resolve_scale(v_g.assessment_id);
 IF v_scale_id IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO v_scale FROM public.grading_scales WHERE id=v_scale_id;
 SELECT display_label,display_value INTO v_label,v_value
  FROM app.g13_compute_label(v_g.score,v_scale.type,v_scale.config);
 INSERT INTO public.grade_display_cache(tenant_id,school_id,grade_id,scale_id,raw_score,display_label,display_value,computed_at)
 VALUES(v_g.tenant_id,v_g.school_id,p_grade,v_scale_id,v_g.score,COALESCE(v_label,'?'),v_value,now())
 ON CONFLICT(tenant_id,school_id,grade_id,scale_id) DO UPDATE
  SET raw_score=EXCLUDED.raw_score,display_label=EXCLUDED.display_label,display_value=EXCLUDED.display_value,computed_at=now();
 RETURN v_scale_id;
END $$;

-- ============ 10) CRUD SCALES ============
CREATE OR REPLACE FUNCTION app.g13_scale_list(p_school uuid)
RETURNS TABLE(id uuid,name text,type text,scope text,subject_id uuid,subject_name text,assessment_id uuid,config jsonb,is_default boolean,status text,version integer,created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid:=app.current_user_id();
BEGIN
 IF NOT app.g13_can_read_scales(p_school,v_actor) THEN
  RAISE EXCEPTION 'School unavailable' USING ERRCODE='42501'; END IF;
 RETURN QUERY
 SELECT gs.id,gs.name,gs.type,gs.scope,gs.subject_id,s.name,gs.assessment_id,gs.config,gs.is_default,gs.status,gs.version,gs.created_at
 FROM public.grading_scales gs
 LEFT JOIN public.subjects s ON s.id=gs.subject_id AND s.tenant_id=gs.tenant_id AND s.school_id=gs.school_id
 WHERE gs.school_id=p_school AND gs.status='active'
 ORDER BY gs.is_default DESC, gs.scope, gs.name;
END $$;

CREATE OR REPLACE FUNCTION app.g13_scale_create(p_school uuid,p_name text,p_type text,p_scope text,p_config jsonb,p_subject uuid DEFAULT NULL,p_assessment uuid DEFAULT NULL,p_is_default boolean DEFAULT false)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid:=app.current_user_id(); v_tenant uuid; v_id uuid;
BEGIN
 IF NOT app.g13_can_manage_scales(p_school,v_actor) THEN
  RAISE EXCEPTION 'Only principal or school admin can manage scales' USING ERRCODE='42501'; END IF;
 SELECT tenant_id INTO v_tenant FROM public.schools WHERE id=p_school;
 IF v_tenant IS NULL THEN RAISE EXCEPTION 'School not found' USING ERRCODE='42501'; END IF;
 IF NOT app.g13_validate_scale_config(p_type,p_config) THEN
  RAISE EXCEPTION 'Invalid scale config for type' USING ERRCODE='22023'; END IF;
 -- validasi scope
 IF p_scope='subject' AND p_subject IS NULL THEN RAISE EXCEPTION 'subject_id required for scope=subject' USING ERRCODE='22023'; END IF;
 IF p_scope='assessment' AND p_assessment IS NULL THEN RAISE EXCEPTION 'assessment_id required for scope=assessment' USING ERRCODE='22023'; END IF;
 -- clear default lain jika set default
 IF p_is_default THEN
  UPDATE public.grading_scales SET is_default=false WHERE tenant_id=v_tenant AND school_id=p_school AND is_default AND status='active';
 END IF;
 INSERT INTO public.grading_scales(tenant_id,school_id,name,type,scope,subject_id,assessment_id,config,is_default,created_by)
 VALUES(v_tenant,p_school,trim(p_name),p_type,p_scope,p_subject,p_assessment,p_config,p_is_default,v_actor)
 RETURNING id INTO v_id;
 RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION app.g13_scale_update(p_scale uuid,p_name text,p_config jsonb,p_is_default boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid:=app.current_user_id(); v_s public.grading_scales%ROWTYPE;
BEGIN
 SELECT * INTO v_s FROM public.grading_scales WHERE id=p_scale;
 IF NOT FOUND THEN RAISE EXCEPTION 'Scale not found' USING ERRCODE='42501'; END IF;
 IF NOT app.g13_can_manage_scales(v_s.school_id,v_actor) THEN
  RAISE EXCEPTION 'Only principal or school admin can manage scales' USING ERRCODE='42501'; END IF;
 IF NOT app.g13_validate_scale_config(v_s.type,p_config) THEN
  RAISE EXCEPTION 'Invalid scale config' USING ERRCODE='22023'; END IF;
 IF p_is_default THEN
  UPDATE public.grading_scales SET is_default=false WHERE tenant_id=v_s.tenant_id AND school_id=v_s.school_id AND is_default AND status='active' AND id<>p_scale;
 END IF;
 UPDATE public.grading_scales SET name=trim(p_name),config=p_config,is_default=p_is_default,version=version+1,updated_at=now() WHERE id=p_scale;
 RETURN p_scale;
END $$;

CREATE OR REPLACE FUNCTION app.g13_scale_retire(p_scale uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid:=app.current_user_id(); v_s public.grading_scales%ROWTYPE;
BEGIN
 SELECT * INTO v_s FROM public.grading_scales WHERE id=p_scale;
 IF NOT FOUND THEN RAISE EXCEPTION 'Scale not found' USING ERRCODE='42501'; END IF;
 IF NOT app.g13_can_manage_scales(v_s.school_id,v_actor) THEN
  RAISE EXCEPTION 'Only principal or school admin can manage scales' USING ERRCODE='42501'; END IF;
 UPDATE public.grading_scales SET status='retired',is_default=false,updated_at=now() WHERE id=p_scale;
 RETURN p_scale;
END $$;

CREATE OR REPLACE FUNCTION app.g13_scale_set_default(p_scale uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid:=app.current_user_id(); v_s public.grading_scales%ROWTYPE;
BEGIN
 SELECT * INTO v_s FROM public.grading_scales WHERE id=p_scale;
 IF NOT FOUND THEN RAISE EXCEPTION 'Scale not found' USING ERRCODE='42501'; END IF;
 IF NOT app.g13_can_manage_scales(v_s.school_id,v_actor) THEN
  RAISE EXCEPTION 'Only principal or school admin can manage scales' USING ERRCODE='42501'; END IF;
 UPDATE public.grading_scales SET is_default=false WHERE tenant_id=v_s.tenant_id AND school_id=v_s.school_id AND is_default AND status='active';
 UPDATE public.grading_scales SET is_default=true,updated_at=now() WHERE id=p_scale;
 RETURN p_scale;
END $$;

-- ============ 11) OVERRIDE ============
CREATE OR REPLACE FUNCTION app.g13_override_set(p_assessment uuid,p_scale uuid,p_reason text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid:=app.current_user_id(); v_a public.assessments%ROWTYPE; v_s public.grading_scales%ROWTYPE; v_id uuid;
BEGIN
 SELECT * INTO v_a FROM public.assessments WHERE id=p_assessment;
 IF NOT FOUND THEN RAISE EXCEPTION 'Assessment not found' USING ERRCODE='42501'; END IF;
 IF NOT app.g13_can_manage_scales(v_a.school_id,v_actor) THEN
  RAISE EXCEPTION 'Only principal or school admin can set overrides' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_s FROM public.grading_scales WHERE id=p_scale AND status='active';
 IF NOT FOUND OR v_s.school_id<>v_a.school_id OR v_s.tenant_id<>v_a.tenant_id THEN
  RAISE EXCEPTION 'Scale not found' USING ERRCODE='42501'; END IF;
 INSERT INTO public.assessment_scale_override(tenant_id,school_id,assessment_id,scale_id,reason,created_by)
 VALUES(v_a.tenant_id,v_a.school_id,p_assessment,p_scale,left(p_reason,500),v_actor)
 ON CONFLICT(tenant_id,school_id,assessment_id) DO UPDATE SET scale_id=EXCLUDED.scale_id,reason=EXCLUDED.reason,created_by=EXCLUDED.created_by,created_at=now()
 RETURNING id INTO v_id;
 RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION app.g13_override_remove(p_assessment uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid:=app.current_user_id(); v_a public.assessments%ROWTYPE;
BEGIN
 SELECT * INTO v_a FROM public.assessments WHERE id=p_assessment;
 IF NOT FOUND THEN RAISE EXCEPTION 'Assessment not found' USING ERRCODE='42501'; END IF;
 IF NOT app.g13_can_manage_scales(v_a.school_id,v_actor) THEN
  RAISE EXCEPTION 'Only principal or school admin can remove overrides' USING ERRCODE='42501'; END IF;
 DELETE FROM public.assessment_scale_override WHERE tenant_id=v_a.tenant_id AND school_id=v_a.school_id AND assessment_id=p_assessment;
 RETURN p_assessment;
END $$;

-- ============ 12) PUBLIC WRAPPERS ============
CREATE OR REPLACE FUNCTION public.kabarkelas_grading_scale_list(p_school uuid)
RETURNS TABLE(id uuid,name text,type text,scope text,subject_id uuid,subject_name text,assessment_id uuid,config jsonb,is_default boolean,status text,version integer,created_at timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT * FROM app.g13_scale_list(p_school) $$;

CREATE OR REPLACE FUNCTION public.kabarkelas_grading_scale_create(p_school uuid,p_name text,p_type text,p_scope text,p_config jsonb,p_subject uuid DEFAULT NULL,p_assessment uuid DEFAULT NULL,p_is_default boolean DEFAULT false)
RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT app.g13_scale_create(p_school,p_name,p_type,p_scope,p_config,p_subject,p_assessment,p_is_default) $$;

CREATE OR REPLACE FUNCTION public.kabarkelas_grading_scale_update(p_scale uuid,p_name text,p_config jsonb,p_is_default boolean)
RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT app.g13_scale_update(p_scale,p_name,p_config,p_is_default) $$;

CREATE OR REPLACE FUNCTION public.kabarkelas_grading_scale_retire(p_scale uuid)
RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT app.g13_scale_retire(p_scale) $$;

CREATE OR REPLACE FUNCTION public.kabarkelas_grading_scale_set_default(p_scale uuid)
RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT app.g13_scale_set_default(p_scale) $$;

CREATE OR REPLACE FUNCTION public.kabarkelas_grading_scale_resolve(p_assessment uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT app.g13_resolve_scale(p_assessment) $$;

CREATE OR REPLACE FUNCTION public.kabarkelas_grading_scale_compute(p_grade uuid)
RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT app.g13_compute_grade_display(p_grade) $$;

CREATE OR REPLACE FUNCTION public.kabarkelas_grading_scale_override_set(p_assessment uuid,p_scale uuid,p_reason text DEFAULT NULL)
RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT app.g13_override_set(p_assessment,p_scale,p_reason) $$;

CREATE OR REPLACE FUNCTION public.kabarkelas_grading_scale_override_remove(p_assessment uuid)
RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT app.g13_override_remove(p_assessment) $$;

-- ============ 13) GRANT ============
REVOKE ALL ON FUNCTION app.g13_can_manage_scales(uuid,uuid),app.g13_can_read_scales(uuid,uuid),app.g13_validate_scale_config(text,jsonb),app.g13_resolve_scale(uuid),app.g13_compute_label(numeric,text,jsonb),app.g13_compute_grade_display(uuid),app.g13_scale_list(uuid),app.g13_scale_create(uuid,text,text,text,jsonb,uuid,uuid,boolean),app.g13_scale_update(uuid,text,jsonb,boolean),app.g13_scale_retire(uuid),app.g13_scale_set_default(uuid),app.g13_override_set(uuid,uuid,text),app.g13_override_remove(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION app.g13_can_manage_scales(uuid,uuid),app.g13_can_read_scales(uuid,uuid),app.g13_validate_scale_config(text,jsonb),app.g13_resolve_scale(uuid),app.g13_compute_label(numeric,text,jsonb),app.g13_compute_grade_display(uuid),app.g13_scale_list(uuid),app.g13_scale_create(uuid,text,text,text,jsonb,uuid,uuid,boolean),app.g13_scale_update(uuid,text,jsonb,boolean),app.g13_scale_retire(uuid),app.g13_scale_set_default(uuid),app.g13_override_set(uuid,uuid,text),app.g13_override_remove(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.kabarkelas_grading_scale_list(uuid),public.kabarkelas_grading_scale_create(uuid,text,text,text,jsonb,uuid,uuid,boolean),public.kabarkelas_grading_scale_update(uuid,text,jsonb,boolean),public.kabarkelas_grading_scale_retire(uuid),public.kabarkelas_grading_scale_set_default(uuid),public.kabarkelas_grading_scale_resolve(uuid),public.kabarkelas_grading_scale_compute(uuid),public.kabarkelas_grading_scale_override_set(uuid,uuid,text),public.kabarkelas_grading_scale_override_remove(uuid) TO authenticated;

COMMIT;
