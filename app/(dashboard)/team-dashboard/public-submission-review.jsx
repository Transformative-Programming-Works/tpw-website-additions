'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

export default function PublicSubmissionReview({ onReview }) {
  const [page, setPage] = useState(1);
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    fetch('/api/public-submissions-review/?page=' + page, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error();
        return response.json();
      }).then(data => { if (!controller.signal.aborted) setResult({ data }); })
      .catch(() => { if (!controller.signal.aborted) setResult({ error: true }); });
    return () => controller.abort();
  }, [page, attempt]);

  async function review(id, action, orgId) {
    setBusy(id);
    setMessage('');
    try {
      const response = await fetch('/api/public-submissions-review/', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, action, orgId }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setMessage(action === 'approve' ? 'Approved. The report is now included in reporting.' : 'Rejected. The report has not been added to reporting.');
      retry(value => value + 1);
      onReview();
    } catch (error) { setMessage(error.message || 'Could not save the review. Please try again.'); }
    finally { setBusy(''); }
  }

  const data = result?.data;
  return <section className="public-review" aria-labelledby="public-review-heading">
    <h2 id="public-review-heading">Public submissions awaiting review</h2>
    <p>These forms were submitted without verified organization identity. They do not appear in reporting until approved. Verify the organization and figures before approving.</p>
    <p role="status">{message}</p>
    {!result && <p role="status">Loading public submissions…</p>}
    {result?.error && <p role="alert">Could not load public submissions. <button onClick={() => retry(value => value + 1)}>Try again</button></p>}
    {data && <>
      <p>{data.total} pending {data.total === 1 ? 'submission' : 'submissions'}</p>
      {!data.items.length && <p>No public submissions on this page.</p>}
      <div className="public-review-list">{data.items.map(item =>
        <ReviewCard key={item.id} item={item} organizations={data.organizations} busy={busy} review={review} />)}</div>
      {data.pages > 1 && <nav aria-label="Public submission review pages">
        <button disabled={page <= 1 || !!busy} onClick={() => setPage(value => value - 1)}>Previous</button>
        <span>Page {page} of {data.pages}</span>
        <button disabled={page >= data.pages || !!busy} onClick={() => setPage(value => value + 1)}>Next</button>
      </nav>}
    </>}
  </section>;
}

function ReviewCard({ item, organizations, busy, review }) {
  const [orgId, setOrgId] = useState('');
  const [verified, setVerified] = useState(false);
  const doc = item.document;
  return <article className="public-review-card" aria-labelledby={'review-' + item.id}>
    <h3 id={'review-' + item.id}>{doc.organization}</h3>
    <p>Unverified organization · Q{doc.reportingPeriod.quarter} {doc.reportingPeriod.year}</p>
    <p>Received {new Date(item.receivedAt).toLocaleString()} · Reference {item.id}</p>
    <details><summary>Review submitted programs and figures</summary>
      <ul>{doc.programs.map(program => <li key={program.id}>
        <strong>{program.name}</strong> · {program.status}
        <p>{program.participants} enrolled · {program.participantsCompleted} completed · {program.courseHours} course hours</p>
        <p>Dates: {program.startDate || 'Not specified'} to {program.endDate || 'Not specified'}</p>
        <ul>{program.assignments.map(({ code, yards }) => <li key={code}>
          {doc.prisons.find(facility => facility.code === code)?.name || code}: {yards.join(', ')}
        </li>)}</ul>
      </li>)}</ul>
    </details>
    <form className="public-review-actions" onSubmit={event => {
      event.preventDefault();
      if (verified && orgId) review(item.id, 'approve', orgId);
    }}>
      <label><span id={'review-org-label-' + item.id}>Verified organization</span>
        <select aria-labelledby={'review-org-label-' + item.id} required value={orgId} disabled={!!busy} onChange={event => { setOrgId(event.target.value); setVerified(false); }}>
          <option value="">Choose an organization</option>
          {organizations.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}
        </select>
      </label>
      <label><span><input type="checkbox" checked={verified} disabled={!!busy} onChange={event => setVerified(event.target.checked)} /> I verified the organization and figures</span></label>
      <button type="submit" disabled={!!busy || !orgId || !verified}>{busy === item.id ? 'Saving…' : 'Approve report'}</button>
      <button type="button" disabled={!!busy} onClick={() => review(item.id, 'reject')}>Reject report</button>
    </form>
    <p>If the organization is not listed, <Link href="/team-dashboard/organizations/#tpw">create it through Organizations</Link> after verifying its identity, then reload this page.</p>
  </article>;
}
