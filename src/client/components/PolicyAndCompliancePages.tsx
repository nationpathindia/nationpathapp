import React, { useState } from "react";
import { BookOpenCheck, Cookie, FileText, Mail, Scale, ShieldCheck } from "lucide-react";
import { useApp } from "../context/AppContext";

export function PrivacyPolicyPage() {
  const { setCookieModalOpen, navigate } = useApp();
  return (
    <main className="news-container py-12 max-w-4xl mx-auto space-y-8">
      <header className="border-b border-[#E7DFD2] pb-6 space-y-2">
        <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#163C80]">
          Legal & AdSense Compliance
        </span>
        <h1 className="news-display">Privacy Policy</h1>
        <p className="text-sm text-[#5f6368]">
          Last Updated: December 2026 · Published by Suryapath Media & Digital Network (NationPath)
        </p>
      </header>

      <section className="news-card p-6 sm:p-8 space-y-5 text-sm text-[#334155] leading-relaxed">
        <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#111111]">
          1. Information We Collect
        </h2>
        <p>
          NationPath provides open news journalism without mandatory registration. When you voluntarily register for 1 Free Kundli Chart, subscribe to our Evening Briefing, or activate a Pro Membership (₹199/month or ₹1,999/year), we collect your primary email address, optional mobile number, and explicit birth-chart calculation inputs.
        </p>

        <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#111111]">
          2. Google AdSense & Third-Party Advertising Cookies
        </h2>
        <p>
          Third-party vendors, including Google, use cookies to serve ads based on a user&apos;s prior visits to NationPath or other websites. Google&apos;s use of advertising cookies enables it and its partners to serve ads to readers based on their visit to this site and/or other sites on the Internet.
        </p>
        <p>
          Users may opt out of personalized advertising by visiting{" "}
          <span className="font-semibold text-[#163C80]">Google Ads Settings (adssettings.google.com)</span>{" "}
          or by adjusting their consent settings directly on NationPath. Pro subscribers enjoy a 100% ad-free reading experience.
        </p>

        <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#111111]">
          3. Data Protection & Your Rights (DPDP Act 2023 & GDPR)
        </h2>
        <p>
          Under India&apos;s Digital Personal Data Protection Act, 2023 and applicable global privacy laws, you may request access, correction, or deletion of your registered profile data at any time by emailing{" "}
          <span className="font-semibold">info@nationpathindia.com</span>.
        </p>

        <div className="pt-2 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setCookieModalOpen(true)}
            className="px-4 py-2.5 rounded-lg bg-[#163C80] text-white text-xs font-semibold min-h-[44px]"
          >
            Manage Cookie Preferences
          </button>
          <button
            type="button"
            onClick={() => navigate("/corrections-grievance")}
            className="px-4 py-2.5 rounded-lg border border-[#E7DFD2] text-xs font-semibold text-[#111111] min-h-[44px]"
          >
            Grievance & Redressal Desk
          </button>
        </div>
      </section>
    </main>
  );
}

export function CookiePolicyPage() {
  const { setCookieModalOpen } = useApp();
  return (
    <main className="news-container py-12 max-w-4xl mx-auto space-y-8">
      <header className="border-b border-[#E7DFD2] pb-6 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#163C80]">
          <Cookie size={16} />
          <span>Consent & Transparency</span>
        </div>
        <h1 className="news-display">Cookie Policy</h1>
        <p className="news-body">
          How NationPath uses essential, analytics, and advertising cookies responsibly.
        </p>
      </header>

      <section className="news-card p-6 sm:p-8 space-y-5">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E7DFD2] text-xs uppercase text-[#5f6368]">
                <th className="py-2.5 pr-4">Category</th>
                <th className="py-2.5 pr-4">Purpose</th>
                <th className="py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7DFD2] text-[#334155]">
              <tr>
                <td className="py-3 pr-4 font-semibold">Essential Cookies</td>
                <td className="py-3 pr-4">Session integrity, reader poll vote deduplication, and security protections.</td>
                <td className="py-3 font-medium text-[#15803D]">Always Active</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold">Audience Analytics</td>
                <td className="py-3 pr-4">Aggregate readership metrics helping editors prioritize public-interest stories.</td>
                <td className="py-3">Configurable</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold">Advertising (AdSense)</td>
                <td className="py-3 pr-4">Supports free journalism for non-Pro readers via contextual or personalized ads.</td>
                <td className="py-3">Configurable</td>
              </tr>
            </tbody>
          </table>
        </div>

        <button
          type="button"
          onClick={() => setCookieModalOpen(true)}
          className="px-5 py-2.5 rounded-lg bg-[#163C80] text-white text-xs font-semibold min-h-[44px]"
        >
          Update My Cookie Consent Settings
        </button>
      </section>
    </main>
  );
}

export function TermsPage() {
  return (
    <main className="news-container py-12 max-w-4xl mx-auto space-y-8">
      <header className="border-b border-[#E7DFD2] pb-6 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#163C80]">
          <FileText size={16} />
          <span>Platform Governance</span>
        </div>
        <h1 className="news-display">Terms of Use</h1>
      </header>
      <section className="news-card p-6 sm:p-8 space-y-5 text-sm text-[#334155] leading-relaxed">
        <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#111111]">1. Acceptance of Terms</h2>
        <p>
          By accessing www.nationpathindia.com, its mobile Progressive Web App (PWA), election archives, or Vedic Astrology tools, you agree to comply with these Terms of Use and applicable laws of India.
        </p>
        <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#111111]">2. Free News & Paid Subscriptions (INR)</h2>
        <p>
          All news articles, live coverage streams, visual stories, and election dashboards are free to read. Registered email users receive 1 Free Kundli chart calculation. Pro plans (₹199/month or ₹1,999/year) unlock unlimited charts, D1–D60 divisional charts, all 15 Intelligence Reports, and ad-free reading for the active billing period.
        </p>
        <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#111111]">3. Intellectual Property</h2>
        <p>
          Original journalism, structured 22-segment briefs, election graphics, and software architecture belong to Suryapath Media & Digital Network. Brief excerpts may be quoted with clear attribution and backlink to NationPath.
        </p>
      </section>
    </main>
  );
}

export function DisclaimerPage() {
  return (
    <main className="news-container py-12 max-w-4xl mx-auto space-y-8">
      <header className="border-b border-[#E7DFD2] pb-6 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#163C80]">
          <Scale size={16} />
          <span>Public Disclosures</span>
        </div>
        <h1 className="news-display">Editorial, Election & Astrology Disclaimer</h1>
      </header>
      <section className="news-card p-6 sm:p-8 space-y-5 text-sm text-[#334155] leading-relaxed">
        <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#111111]">1. Journalism & Market Reports</h2>
        <p>
          All macroeconomic, stock market, policy, and defence coverage is published strictly for public information and educational context and does not constitute SEBI-registered investment or legal advice.
        </p>
        <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#111111]">2. Indian Election Results</h2>
        <p>
          Historical and live counting feeds cross-reference official Election Commission of India (ECI) trends and verified newsroom sources. Final statutory certification always rests with Returning Officers and the ECI.
        </p>
        <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#111111]">3. Vedic Astrology & 15 Intelligence Reports</h2>
        <p>
          Kundli charts (D1–D60), Dashas, Panchang, and Intelligence Reports follow classical Sidereal Lahiri calculations for cultural, spiritual, and personal reflection. They do not substitute medical, psychological, financial, or legal counsel.
        </p>
      </section>
    </main>
  );
}

export function CorrectionsGrievancePage() {
  const { showToast } = useApp();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [type, setType] = useState<"correction" | "grievance">("correction");
  const [articleUrl, setArticleUrl] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, type, articleUrl, message }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "Please check all required fields.");
      return;
    }
    setSubmitted(true);
    setName("");
    setEmail("");
    setArticleUrl("");
    setMessage("");
    showToast("Correction / Grievance ticket logged with Editorial Desk.");
  };

  return (
    <main className="news-container py-12 max-w-4xl mx-auto space-y-8">
      <header className="border-b border-[#E7DFD2] pb-6 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#163C80]">
          <BookOpenCheck size={16} />
          <span>Google News Standards & IT Rules 2021</span>
        </div>
        <h1 className="news-display">Corrections & Grievance Redressal</h1>
        <p className="news-body">
          Transparent accountability for factual accuracy, right of reply, and regulatory compliance under Rule 18 & Rule 11 of the IT (Digital Media Ethics Code) Rules, 2021.
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
        <section className="md:col-span-5 news-card p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#163C80] font-semibold">
            <ShieldCheck size={18} />
            <h2>Grievance Officer (India)</h2>
          </div>
          <div className="text-sm text-[#334155] space-y-2">
            <p><strong>Publisher:</strong> Suryapath Media & Digital Network</p>
            <p><strong>Platform:</strong> NationPath (www.nationpathindia.com)</p>
            <p><strong>Email:</strong> grievance@nationpathindia.com / info@nationpathindia.com</p>
            <p className="text-xs text-[#5f6368] pt-2">
              All verified factual errors are corrected promptly with an explicit Correction Note and timestamp on the published article. Grievances are acknowledged within 24 hours and resolved within 15 days.
            </p>
          </div>
        </section>

        <form onSubmit={submit} className="md:col-span-7 news-card p-6 space-y-4">
          <h2 className="font-[var(--font-heading)] text-xl font-bold">Submit Correction or Grievance</h2>
          {submitted && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              Your submission has been logged with our Editorial Verification Desk.
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your full name"
              className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={type}
              onChange={(e) => setType(e.target.value as "correction" | "grievance")}
              className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-sm bg-[#FAF7F1]"
            >
              <option value="correction">Factual Correction Request</option>
              <option value="grievance">Formal Grievance (IT Rules 2021)</option>
            </select>
            <input
              type="text"
              value={articleUrl}
              onChange={(e) => setArticleUrl(e.target.value)}
              placeholder="Article URL or headline (optional)"
              className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-sm"
            />
          </div>
          <textarea
            rows={4}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe the correction or grievance with supporting public sources..."
            className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-[#163C80] text-white text-sm font-semibold min-h-[44px]"
          >
            Submit to Editorial Desk
          </button>
        </form>
      </div>
    </main>
  );
}

export function ContactPage() {
  const { showToast } = useApp();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, type: "contact", message }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error || "Message failed.");
      return;
    }
    setName("");
    setEmail("");
    setMessage("");
    showToast("Message delivered to NationPath Newsroom.");
  };

  return (
    <main className="news-container py-12 max-w-4xl mx-auto space-y-8">
      <header className="border-b border-[#E7DFD2] pb-6 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#163C80]">
          <Mail size={16} />
          <span>Newsroom & Partnerships</span>
        </div>
        <h1 className="news-display">Contact NationPath</h1>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
        <div className="md:col-span-5 news-card p-6 space-y-3 text-sm text-[#334155]">
          <h2 className="font-[var(--font-heading)] text-lg font-bold text-[#111111]">Editorial & Corporate</h2>
          <p><strong>Editorial Desk:</strong> info@nationpathindia.com</p>
          <p><strong>Advertising & Syndication:</strong> ads@nationpathindia.com</p>
          <p><strong>Organization:</strong> Suryapath Media & Digital Network, India</p>
        </div>
        <form onSubmit={submit} className="md:col-span-7 news-card p-6 space-y-4">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full Name"
            className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-sm"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email Address"
            className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-sm"
          />
          <textarea
            rows={4}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="News tip, feedback, or partnership inquiry..."
            className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-[#163C80] text-white text-sm font-semibold min-h-[44px]"
          >
            Send Message
          </button>
        </form>
      </div>
    </main>
  );
}
