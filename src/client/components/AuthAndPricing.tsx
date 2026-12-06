import React, { useState } from "react";
import { CheckCircle2, ShieldCheck, X } from "lucide-react";
import { useApp } from "../context/AppContext";
import type { SubscriptionTier } from "../../shared/types";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

async function ensureRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (window.Razorpay) return true;
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function AuthModal() {
  const {
    authModalOpen,
    setAuthModalOpen,
    user,
    setAuth,
    adminClaimed,
    refreshMe,
    showToast,
    setUpgradeModalOpen,
    navigate,
  } = useApp();

  const [mode, setMode] = useState<"login" | "register" | "claim" | "forgot">(
    adminClaimed ? "login" : "register"
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [accountType, setAccountType] = useState<"user" | "advertiser">("user");
  const [companyName, setCompanyName] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [resetStep, setResetStep] = useState<"request" | "confirm">("request");
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!authModalOpen) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      if (mode === "forgot") {
        if (resetStep === "request") {
          const res = await fetch("/api/auth/forgot-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email }),
          });
          const json = await res.json();
          if (!res.ok) {
            setError(json.error || "Unable to issue reset code.");
            return;
          }
          if (json.previewResetToken) {
            setResetToken(json.previewResetToken);
            setInfoMsg("Verification code generated for local preview testing.");
          } else {
            setInfoMsg(json.message || "Check your email for the password reset code.");
          }
          setResetStep("confirm");
          return;
        }

        const res = await fetch("/api/auth/reset-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, token: resetToken, newPassword: password }),
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || "Reset failed.");
          return;
        }
        setMode("login");
        setResetStep("request");
        setPassword("");
        setResetToken("");
        showToast("Password reset complete. Sign in with your new password.");
        return;
      }

      const endpoint =
        mode === "claim"
          ? "/api/auth/claim-admin"
          : mode === "register"
          ? "/api/auth/register"
          : "/api/auth/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "register"
            ? {
                name,
                email,
                mobile,
                password,
                accountType,
                ...(accountType === "advertiser" && companyName.trim()
                  ? { companyName: companyName.trim() }
                  : {}),
              }
            : { name, email, mobile, password }
        ),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Authentication failed.");
        return;
      }
      setAuth(json.user, json.token);
      await refreshMe();
      setAuthModalOpen(false);
      showToast(`Welcome, ${json.user.name}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#E7DFD2] p-6 sm:p-8 shadow-2xl space-y-5 relative">
        <button
          type="button"
          onClick={() => setAuthModalOpen(false)}
          aria-label="Close Auth Modal"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-[#5f6368] hover:bg-[#FAF7F1]"
        >
          <X size={18} />
        </button>

        {user ? (
          <div className="space-y-4">
            <h2 className="font-[var(--font-heading)] text-2xl font-bold text-[#111111]">
              Your NationPath Account
            </h2>
            <div className="p-4 rounded-xl bg-[#FAF7F1] border border-[#E7DFD2] space-y-1.5 text-sm">
              <p className="font-semibold">{user.name}</p>
              <p className="text-xs text-[#5f6368]">{user.email} {user.mobile ? `· ${user.mobile}` : ""}</p>
              <p className="text-xs font-semibold text-[#163C80] pt-1">
                Plan: {user.isPro ? (user.subscriptionTier === "yearly_1999" ? "Pro Yearly (₹1,999)" : "Pro Monthly (₹199)") : "Registered Free (1 Free Chart)"}
              </p>
              {!user.isPro && (
                <p className="text-xs text-[#5f6368]">
                  Free Charts Used: {user.freeChartsUsed} / {user.freeChartLimit}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5f6368]">
                Workspaces & Portals
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAuthModalOpen(false);
                    navigate("/dashboard");
                  }}
                  className="py-2 px-3 rounded-lg border border-[#E7DFD2] bg-[#FAF7F1] text-xs font-semibold text-[#111111] hover:border-[#163C80]"
                >
                  My Reader Hub →
                </button>
                {(user.role === "advertiser" || user.role === "admin" || user.role === "superadmin") && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthModalOpen(false);
                      navigate("/advertiser");
                    }}
                    className="py-2 px-3 rounded-lg border border-[#EA661B]/40 bg-[#EA661B]/10 text-xs font-semibold text-[#EA661B]"
                  >
                    Advertiser Portal →
                  </button>
                )}
                {["superadmin", "admin", "editor", "reporter"].includes(user.role) && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthModalOpen(false);
                      navigate("/admin");
                    }}
                    className="sm:col-span-2 py-2 px-3 rounded-lg bg-[#163C80] text-white text-xs font-semibold"
                  >
                    Open CMS Command Center →
                  </button>
                )}
              </div>
            </div>

            <div className="flex gap-3">
              {!user.isPro && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthModalOpen(false);
                    setUpgradeModalOpen(true);
                  }}
                  className="flex-1 py-2.5 rounded-lg bg-[#EA661B] text-white text-xs font-semibold"
                >
                  Upgrade to Pro (₹199)
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setAuth(null, null);
                  setAuthModalOpen(false);
                  showToast("Signed out.");
                }}
                className="flex-1 py-2.5 rounded-lg border border-[#E7DFD2] text-xs font-semibold text-[#111111]"
              >
                Sign Out
              </button>
            </div>
          </div>
        ) : (
          <>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#163C80]">
                Email-Priority Access
              </span>
              <h2 className="font-[var(--font-heading)] text-2xl font-bold text-[#111111] mt-1">
                {mode === "claim"
                  ? "Claim Superadmin Account"
                  : mode === "forgot"
                  ? "Reset Password"
                  : mode === "register"
                  ? "Create Free Account"
                  : "Sign In to NationPath"}
              </h2>
              <p className="text-xs text-[#5f6368] mt-1">
                News is 100% free. Register with Email (+ optional mobile) to claim 1 Free Vedic Chart.
              </p>
            </div>

            <div className="flex gap-1 p-1 rounded-lg bg-[#F3F1EA]">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                  setInfoMsg(null);
                }}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md ${
                  mode === "login" ? "bg-white text-[#111111] shadow-sm" : "text-[#5f6368]"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                  setInfoMsg(null);
                }}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md ${
                  mode === "register" ? "bg-white text-[#111111] shadow-sm" : "text-[#5f6368]"
                }`}
              >
                Register
              </button>
              {!adminClaimed && (
                <button
                  type="button"
                  onClick={() => {
                    setMode("claim");
                    setError(null);
                    setInfoMsg(null);
                  }}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-md ${
                    mode === "claim" ? "bg-white text-[#163C80] shadow-sm" : "text-[#5f6368]"
                  }`}
                >
                  Admin Setup
                </button>
              )}
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}
            {infoMsg && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
                {infoMsg}
              </div>
            )}

            <form onSubmit={submit} className="space-y-3">
              {(mode === "register" || mode === "claim") && (
                <div>
                  <label className="block text-xs font-medium text-[#5f6368] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#5f6368] mb-1">
                  Email Address (Primary)
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-sm"
                />
              </div>

              {mode === "register" && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#5f6368] mb-1">
                      Mobile Number (Optional)
                    </label>
                    <input
                      type="tel"
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAccountType("user")}
                      className={`py-2 px-2.5 rounded-lg border text-xs font-semibold ${
                        accountType === "user"
                          ? "bg-[#163C80] text-white border-[#163C80]"
                          : "bg-[#FAF7F1] text-[#334155] border-[#E7DFD2]"
                      }`}
                    >
                      Reader (Free + 1 Chart)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAccountType("advertiser")}
                      className={`py-2 px-2.5 rounded-lg border text-xs font-semibold ${
                        accountType === "advertiser"
                          ? "bg-[#EA661B] text-white border-[#EA661B]"
                          : "bg-[#FAF7F1] text-[#334155] border-[#E7DFD2]"
                      }`}
                    >
                      Advertiser / Brand
                    </button>
                  </div>
                  {accountType === "advertiser" && (
                    <div>
                      <label className="block text-xs font-medium text-[#5f6368] mb-1">
                        Company / Brand Name
                      </label>
                      <input
                        type="text"
                        required
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="e.g. Bharat FinTech / Agency Name"
                        className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-sm"
                      />
                    </div>
                  )}
                </>
              )}

              {mode === "forgot" && resetStep === "confirm" && (
                <div>
                  <label className="block text-xs font-medium text-[#5f6368] mb-1">
                    Verification Code
                  </label>
                  <input
                    type="text"
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Paste verification code"
                    className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-xs font-mono"
                  />
                </div>
              )}

              {(mode !== "forgot" || resetStep === "confirm") && (
                <div>
                  <label className="block text-xs font-medium text-[#5f6368] mb-1">
                    {mode === "forgot" ? "New Password" : "Password"}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-lg border border-[#E7DFD2] px-3 py-2 text-sm"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-lg bg-[#163C80] text-white text-sm font-semibold hover:bg-[#234E9A]"
              >
                {busy
                  ? "Please wait..."
                  : mode === "claim"
                  ? "Claim Admin Access"
                  : mode === "forgot"
                  ? resetStep === "request"
                    ? "Send Verification Code"
                    : "Update Password"
                  : mode === "register"
                  ? "Register & Claim 1 Free Chart"
                  : "Sign In"}
              </button>

              {mode === "login" && (
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgot");
                    setResetStep("request");
                    setError(null);
                    setInfoMsg(null);
                  }}
                  className="w-full text-center text-xs text-[#163C80] hover:underline pt-1"
                >
                  Forgot password? Reset via Email
                </button>
              )}
              {mode === "forgot" && (
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setResetStep("request");
                    setError(null);
                    setInfoMsg(null);
                  }}
                  className="w-full text-center text-xs text-[#5f6368] hover:underline pt-1"
                >
                  ← Back to Sign In
                </button>
              )}
            </form>
          </>
        )}
      </div>
    </div>
  );
}

export function PricingCards({ onActivated }: { onActivated?: () => void }) {
  const { user, token, setAuth, setAuthModalOpen, showToast } = useApp();
  const [busyPlan, setBusyPlan] = useState<string | null>(null);

  const subscribe = async (planCode: Exclude<SubscriptionTier, "free">) => {
    if (!user || !token) {
      setAuthModalOpen(true);
      showToast("Please register or sign in with your email first.");
      return;
    }
    setBusyPlan(planCode);
    try {
      const orderRes = await fetch("/api/payments/razorpay/order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ planCode }),
      });
      const orderJson = await orderRes.json();
      if (!orderRes.ok) {
        showToast(orderJson.error || "Unable to initiate Razorpay order.");
        return;
      }

      if (orderJson.configured && orderJson.keyId) {
        const loaded = await ensureRazorpayScript();
        if (!loaded || !window.Razorpay) {
          showToast("Razorpay checkout script failed to load. Check network blocker.");
          return;
        }
        await new Promise<void>((resolve) => {
          const rzp = new window.Razorpay!({
            key: orderJson.keyId,
            amount: orderJson.amountPaise,
            currency: orderJson.currency,
            name: "NationPath",
            description:
              planCode === "yearly_1999"
                ? "NationPath Pro Yearly (₹1,999)"
                : "NationPath Pro Monthly (₹199)",
            order_id: orderJson.orderId,
            prefill: {
              name: user.name,
              email: user.email,
              contact: user.mobile || "",
            },
            theme: { color: "#163C80" },
            handler: async (response: {
              razorpay_order_id: string;
              razorpay_payment_id: string;
              razorpay_signature: string;
            }) => {
              const verifyRes = await fetch("/api/payments/razorpay/verify", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  planCode,
                  orderId: response.razorpay_order_id,
                  paymentId: response.razorpay_payment_id,
                  signature: response.razorpay_signature,
                }),
              });
              const verifyJson = await verifyRes.json();
              if (verifyRes.ok && verifyJson.user) {
                setAuth(verifyJson.user, token);
                showToast(verifyJson.message || "Pro subscription activated!");
                onActivated?.();
              } else {
                showToast(verifyJson.error || "Payment verification failed.");
              }
              resolve();
            },
            modal: {
              ondismiss: () => resolve(),
            },
          });
          rzp.open();
        });
        return;
      }

      // Preview fallback when Razorpay keys are not yet entered in environment
      const verifyRes = await fetch("/api/payments/razorpay/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          planCode,
          orderId: orderJson.orderId,
          paymentId: `pay_preview_${Date.now()}`,
        }),
      });
      const verifyJson = await verifyRes.json();
      if (!verifyRes.ok) {
        showToast(verifyJson.error || "Checkout failed.");
        return;
      }
      setAuth(verifyJson.user, token);
      showToast(verifyJson.message);
      onActivated?.();
    } finally {
      setBusyPlan(null);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {/* FREE TIER */}
      <div className="news-card p-7 flex flex-col justify-between space-y-6">
        <div className="space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-[#5f6368]">
            For Every Reader
          </span>
          <h3 className="font-[var(--font-heading)] text-2xl font-bold">News Free + 1 Chart</h3>
          <p className="font-mono text-3xl font-bold tabular-nums">
            ₹0 <span className="text-xs font-normal text-[#5f6368]">forever</span>
          </p>
          <ul className="space-y-2 text-sm text-[#334155] pt-3">
            <li className="flex gap-2"><CheckCircle2 size={16} className="text-[#163C80] shrink-0 mt-0.5" /> 100% Free News, Live Center & Polls</li>
            <li className="flex gap-2"><CheckCircle2 size={16} className="text-[#163C80] shrink-0 mt-0.5" /> Free Indian Election History & Live Hub</li>
            <li className="flex gap-2"><CheckCircle2 size={16} className="text-[#163C80] shrink-0 mt-0.5" /> 1 Free Kundli Chart (Email Registered)</li>
          </ul>
        </div>
        <button
          type="button"
          onClick={() => !user && setAuthModalOpen(true)}
          className="w-full py-2.5 rounded-lg border border-[#E7DFD2] text-xs font-semibold text-[#111111]"
        >
          {user ? "Active Baseline" : "Register Free with Email"}
        </button>
      </div>

      {/* MONTHLY 199 */}
      <div className="news-card p-7 border-[#163C80] flex flex-col justify-between space-y-6">
        <div className="space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-[#163C80]">
            Monthly Pro Access
          </span>
          <h3 className="font-[var(--font-heading)] text-2xl font-bold">NationPath Pro Monthly</h3>
          <p className="font-mono text-3xl font-bold tabular-nums">
            ₹199 <span className="text-xs font-normal text-[#5f6368]">/ month</span>
          </p>
          <ul className="space-y-2 text-sm text-[#334155] pt-3">
            <li className="flex gap-2"><CheckCircle2 size={16} className="text-[#163C80] shrink-0 mt-0.5" /> Unlimited Kundli Charts & Profiles</li>
            <li className="flex gap-2"><CheckCircle2 size={16} className="text-[#163C80] shrink-0 mt-0.5" /> All D1–D60 Charts (North, South & Vedic)</li>
            <li className="flex gap-2"><CheckCircle2 size={16} className="text-[#163C80] shrink-0 mt-0.5" /> All 15 Intelligence Reports + AI Deep Read</li>
            <li className="flex gap-2"><CheckCircle2 size={16} className="text-[#163C80] shrink-0 mt-0.5" /> Ad-Free News & Election Reading</li>
          </ul>
        </div>
        <button
          type="button"
          disabled={busyPlan === "monthly_199"}
          onClick={() => subscribe("monthly_199")}
          className="w-full py-2.5 rounded-lg bg-[#163C80] text-white text-xs font-semibold hover:bg-[#234E9A]"
        >
          {busyPlan === "monthly_199" ? "Processing..." : "Activate Monthly ₹199"}
        </button>
      </div>

      {/* YEARLY 1999 */}
      <div className="rounded-xl bg-[#080F1C] text-white p-7 border border-[#C9A45C] flex flex-col justify-between space-y-6">
        <div className="space-y-3">
          <span className="text-xs font-bold uppercase tracking-wider text-[#E7C978]">
            Best Value · Save ₹389
          </span>
          <h3 className="font-[var(--font-heading)] text-2xl font-bold">NationPath Pro Yearly</h3>
          <p className="font-mono text-3xl font-bold text-[#E7C978] tabular-nums">
            ₹1,999 <span className="text-xs font-normal text-white/65">/ year</span>
          </p>
          <ul className="space-y-2 text-sm text-white/85 pt-3">
            <li className="flex gap-2"><ShieldCheck size={16} className="text-[#E7C978] shrink-0 mt-0.5" /> Everything in Monthly Pro for 12 Months</li>
            <li className="flex gap-2"><ShieldCheck size={16} className="text-[#E7C978] shrink-0 mt-0.5" /> Printable D1–D60 & 15-Report PDF Suite</li>
            <li className="flex gap-2"><ShieldCheck size={16} className="text-[#E7C978] shrink-0 mt-0.5" /> Priority Election & Breaking Alert Sync</li>
            <li className="flex gap-2"><ShieldCheck size={16} className="text-[#E7C978] shrink-0 mt-0.5" /> Completely Ad-Free Experience</li>
          </ul>
        </div>
        <button
          type="button"
          disabled={busyPlan === "yearly_1999"}
          onClick={() => subscribe("yearly_1999")}
          className="w-full py-2.5 rounded-lg bg-[#EA661B] text-white text-xs font-semibold hover:opacity-90"
        >
          {busyPlan === "yearly_1999" ? "Processing..." : "Activate Yearly ₹1,999"}
        </button>
      </div>
    </div>
  );
}

export function PricingPage() {
  return (
    <main className="news-container py-12 space-y-10 max-w-6xl mx-auto">
      <header className="text-center space-y-3">
        <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#EA661B]">
          Membership & Subscriptions
        </span>
        <h1 className="news-display">Free Journalism. Deep Vedic & Platform Intelligence.</h1>
        <p className="news-body max-w-2xl mx-auto">
          All news, breaking tickers, live coverage, and Indian election results remain free forever. Registered users get 1 free Kundli chart; Pro unlocks everything.
        </p>
      </header>
      <PricingCards />
    </main>
  );
}

export function UpgradeModal() {
  const { upgradeModalOpen, setUpgradeModalOpen } = useApp();
  if (!upgradeModalOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-5xl rounded-2xl bg-[#FAF7F1] border border-[#E7DFD2] p-6 sm:p-8 shadow-2xl relative space-y-6 my-8">
        <button
          type="button"
          onClick={() => setUpgradeModalOpen(false)}
          aria-label="Close Upgrade Modal"
          className="absolute top-4 right-4 p-2 rounded-lg text-[#5f6368] hover:bg-white"
        >
          <X size={18} />
        </button>
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#163C80]">
            Upgrade Membership
          </span>
          <h2 className="font-[var(--font-heading)] text-2xl sm:text-3xl font-bold mt-1">
            Unlock All Facilities — ₹199/month or ₹1,999/year
          </h2>
        </div>
        <PricingCards onActivated={() => setUpgradeModalOpen(false)} />
      </div>
    </div>
  );
}
