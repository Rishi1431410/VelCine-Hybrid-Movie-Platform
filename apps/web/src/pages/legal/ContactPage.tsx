import React, { useState } from 'react';
import { MessageSquare, CheckCircle2, AlertCircle } from 'lucide-react';

export function ContactPage() {
  const [reportType, setReportType] = useState<'broken_stream' | 'bug' | 'contact'>('broken_stream');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [mediaItemId, setMediaItemId] = useState('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim() || !subject.trim() || !details.trim()) {
      setErrorMsg('Please enter your email, subject, and details.');
      return;
    }

    setSubmitting(true);
    try {
      const resp = await fetch('/api/reports/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportType,
          email: email.trim(),
          subject: subject.trim(),
          mediaItemId: mediaItemId.trim() || undefined,
          details: details.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.report?.id) {
        setErrorMsg(data?.error || 'Unable to send message right now.');
        return;
      }
      setTicketId(data.report.id);
      setSubject('');
      setMediaItemId('');
      setDetails('');
    } catch {
      setErrorMsg('Network error submitting report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div data-testid="page-contact" className="max-w-3xl mx-auto px-6 sm:px-10 py-10 space-y-6 text-[var(--text-primary)]">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-[#F59E0B]">
          <MessageSquare size={14} />
          <span>Contact &amp; Issue Reporting</span>
        </div>
        <h1 className="font-editorial text-3xl font-bold">Report a Broken Stream or Contact Support</h1>
      </div>

      {ticketId && (
        <div
          data-testid="contact-success-banner"
          className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2.5"
        >
          <CheckCircle2 size={16} />
          <span>Report received (Reference {ticketId}). Visible to administrators in the Reports Inbox.</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2.5">
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="p-6 rounded-2xl bg-[#12151C] border border-white/10 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 text-xs">
            <span className="text-[#8E95A5]">Category</span>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as any)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA]"
            >
              <option value="broken_stream">Broken Stream / Wrong Video</option>
              <option value="bug">UI / Player Bug</option>
              <option value="contact">General Contact</option>
            </select>
          </label>
          <label className="space-y-1.5 text-xs">
            <span className="text-[#8E95A5]">Your Email *</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="viewer@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA]"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 text-xs">
            <span className="text-[#8E95A5]">Subject / Movie Title *</span>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Summary of issue"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA]"
            />
          </label>
          <label className="space-y-1.5 text-xs">
            <span className="text-[#8E95A5]">Title ID (optional)</span>
            <input
              type="text"
              value={mediaItemId}
              onChange={(e) => setMediaItemId(e.target.value)}
              placeholder="e.g. tmdb_157336"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA]"
            />
          </label>
        </div>

        <label className="block space-y-1.5 text-xs">
          <span className="text-[#8E95A5]">Details *</span>
          <textarea
            rows={4}
            required
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Share browser/server info and what went wrong..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA]"
          />
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2.5 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
        >
          {submitting ? 'Sending...' : 'Send Report'}
        </button>
      </form>
    </div>
  );
}
