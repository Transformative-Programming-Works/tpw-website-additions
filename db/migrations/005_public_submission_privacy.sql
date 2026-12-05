-- Neon projects may grant new public-schema tables to their Data API role by
-- default. Unsigned answers must be reachable only through the staff-review API.
ALTER TABLE public_submission_reviews ENABLE ROW LEVEL SECURITY;
-- Intentionally no policies: the trusted backend table owner retains access;
-- other roles cannot read or change pending, approved or rejected answers.
REVOKE ALL PRIVILEGES ON TABLE public_submission_reviews FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL PRIVILEGES ON TABLE public_submission_reviews FROM authenticated;
  END IF;
END;
$$;
