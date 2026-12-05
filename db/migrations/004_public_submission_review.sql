-- Unauthenticated reports are quarantined here, never joined by reporting views.
CREATE TABLE public_submission_reviews (
  id uuid PRIMARY KEY,
  document jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  received_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by text,
  approved_org_id text REFERENCES organizations(id),
  approved_submission_id text UNIQUE REFERENCES submissions(id),
  CHECK (
    (status = 'pending' AND reviewed_at IS NULL AND reviewed_by IS NULL
      AND approved_org_id IS NULL AND approved_submission_id IS NULL)
    OR (status = 'rejected' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL
      AND approved_org_id IS NULL AND approved_submission_id IS NULL)
    OR (status = 'approved' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL
      AND approved_org_id IS NOT NULL AND approved_submission_id IS NOT NULL)
  )
);
CREATE INDEX public_submission_pending_idx ON public_submission_reviews(received_at, id) WHERE status='pending';
CREATE INDEX public_submission_received_idx ON public_submission_reviews(received_at);
