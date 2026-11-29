import React, { useState } from 'react';
import { Scale, CheckCircle2, AlertCircle } from 'lucide-react';

export function DmcaPage() {
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [mediaItemId, setMediaItemId] = useState('');
  const [details, setDetails] = useState('');
  const [sworn, setSworn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim() || !subject.trim() || !details.trim() || !sworn) {
      setErrorMsg('Please complete all required fields and confirm the good-faith statement.');
      return;
    }

    setSubmitting(true);
    try {
      const resp = await fetch('/api/reports/dmca', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          subject: subject.trim(),
          mediaItemId: mediaItemId.trim() || undefined,
          details: details.trim(),
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.report?.id) {
        setErrorMsg(data?.error || 'Unable to submit DMCA notice right now.');
        return;
      }
      setReceiptId(data.report.id);
      setEmail('');
      setSubject('');
      setMediaItemId('');
      setDetails('');
      setSworn(false);
    } catch {
      setErrorMsg('Network error submitting DMCA notice.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div data-testid="page-dmca" className="max-w-3xl mx-auto px-6 sm:px-10 py-10 space-y-8 text-[var(--text-primary)]">
      <div className="space-y-3">
        <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-[#E11D48]">
          <Scale size={14} />
          <span>DMCA &amp; Copyright Policy</span>
        </div>
        <h1 className="font-editorial text-3xl font-bold">Copyright &amp; Takedown Notice</h1>
        <p className="text-xs sm:text-sm text-[#8E95A5] leading-relaxed">
          VelCine respects intellectual property rights and responds promptly to valid Digital Millennium Copyright Act (17 U.S.C. § 512) notices. VelCine indexes public catalog metadata and does not host unauthorized media files directly on its servers.
        </p>
      </div>

      {receiptId && (
        <div
          data-testid="dmca-success-banner"
          className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2.5"
        >
          <CheckCircle2 size={16} />
          <span>DMCA notice recorded under reference ID {receiptId}. Our compliance team will review promptly.</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2.5">
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="p-6 rounded-2xl bg-[#12151C] border border-white/10 space-y-4">
        <h2 className="font-editorial text-xl font-semibold">Submit DMCA Takedown Request</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 text-xs">
            <span className="text-[#8E95A5]">Rights Holder Email *</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="legal@studio.example"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA]"
            />
          </label>
          <label className="space-y-1.5 text-xs">
            <span className="text-[#8E95A5]">Catalog ID / Page Path (optional)</span>
            <input
              type="text"
              value={mediaItemId}
              onChange={(e) => setMediaItemId(e.target.value)}
              placeholder="/movie/157336"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA]"
            />
          </label>
        </div>

        <label className="block space-y-1.5 text-xs">
          <span className="text-[#8E95A5]">Copyrighted Work Title / Subject *</span>
          <input
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Title and URL of disputed link"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA]"
          />
        </label>

        <label className="block space-y-1.5 text-xs">
          <span className="text-[#8E95A5]">Identification &amp; Authorization Details *</span>
          <textarea
            rows={4}
            required
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Describe the copyrighted material and the specific third-party reference to remove..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#08090C] border border-white/10 text-xs text-[#F4F1EA]"
          />
        </label>

        <label className="flex items-start gap-2.5 text-xs text-[#8E95A5] cursor-pointer">
          <input
            type="checkbox"
            checked={sworn}
            onChange={(e) => setSworn(e.target.checked)}
            className="mt-0.5 accent-[#E11D48]"
          />
          <span>
            I declare under penalty of perjury that I am authorized to act on behalf of the copyright owner and believe the use described above is not authorized.
          </span>
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2.5 rounded-xl bg-[#E11D48] hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
        >
          {submitting ? 'Submitting Notice...' : 'Submit DMCA Notice'}
        </button>
      </form>
    </div>
  );
}
