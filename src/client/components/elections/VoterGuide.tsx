import React, { useState } from "react";
import { motion } from "motion/react";
import {
  BookOpen,
  CheckSquare,
  FileText,
  HelpCircle,
  Key,
  Mail,
  Phone,
  Search,
  Shield,
  UserCheck,
  Users,
} from "lucide-react";

interface VoterGuideStep {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  details: string[];
}

const VOTER_GUIDE_STEPS: VoterGuideStep[] = [
  {
    id: "register",
    title: "Register to Vote",
    description: "Check eligibility and register as a voter",
    icon: <UserCheck size={24} />,
    details: [
      "Must be 18 years or older on January 1 of the qualifying year",
      "Must be a citizen of India",
      "Must be ordinarily resident in the constituency",
      "Register online at voters.eci.gov.in or via NVSP portal",
      "Documents needed: Age proof, Address proof, Passport photo",
    ],
  },
  {
    id: "verify",
    title: "Verify Your Details",
    description: "Confirm your name is on the electoral roll",
    icon: <CheckSquare size={24} />,
    details: [
      "Check your name on the electoral roll at electoralsearch.in",
      "Search by EPIC number, name, or mobile number",
      "Verify photo, address, and polling station details",
      "Report corrections via Form 8 (online or offline)",
      "Deadline for corrections: Before the last date of nominations",
    ],
  },
  {
    id: "locate",
    title: "Find Your Polling Booth",
    description: "Locate your assigned polling station",
    icon: <Search size={24} />,
    details: [
      "Polling booth assigned based on your registered address",
      "Find booth via ECI's 'Polling Station Locator' on voterportal.eci.gov.in",
      "Also available on Voter Helpline App (Android/iOS)",
      "Check booth number, building name, and room number",
      "Booth location maps available 2 weeks before polling",
    ],
  },
  {
    id: "documents",
    title: "Required Documents",
    description: "Carry valid ID proof on polling day",
    icon: <FileText size={24} />,
    details: [
      "EPIC (Electors Photo Identity Card) - preferred",
      "Alternative: Aadhaar, Passport, Driving License, PAN Card",
      "Service ID cards (Central/State Govt, PSU, Public Limited Companies)",
      "Passbook with photo (Bank/Post Office)",
      "Smart Card issued by RGI under NPR",
      "Health Insurance Smart Card under Ministry of Labour scheme",
      "Pension document with photo",
      "Official identity card issued to MPs/MLAs/MLCs",
    ],
  },
  {
    id: "process",
    title: "Voting Process",
    description: "Step-by-step guide for polling day",
    icon: <Key size={24} />,
    details: [
      "Arrive at polling booth during voting hours (7 AM - 6 PM typically)",
      "Join queue and wait for your turn",
      "Show ID proof to First Polling Officer for verification",
      "Second Polling Officer marks your finger with indelible ink",
      "Third Polling Officer gives you the ballot paper / enables EVM",
      "Cast your vote in the voting compartment (EVM: press button; Ballot: mark & fold)",
      "Verify VVPAT slip (visible for 7 seconds) confirms your vote",
      "Exit the polling station",
    ],
  },
  {
    id: "rights",
    title: "Your Rights as a Voter",
    description: "Know your voting rights and protections",
    icon: <Shield size={24} />,
    details: [
      "Right to vote if name is on electoral roll (Section 62, RP Act 1951)",
      "Right to secrecy of ballot - no one can know who you voted for",
      "Right to assistance if disabled/illiterate - companion allowed",
      "Right to tendered vote if someone else voted in your name",
      "Right to NOTA (None of the Above) option on EVM",
      "Right to file election petition if aggrieved (Section 81, RP Act)",
      "Right to accessible polling stations (ramps, signage, volunteers)",
    ],
  },
  {
    id: "help",
    title: "Help & Support",
    description: "Contact points for voter assistance",
    icon: <HelpCircle size={24} />,
    details: [
      "Voter Helpline: 1950 (toll-free, multilingual)",
      "ECI Website: eci.gov.in | NVSP: voters.eci.gov.in",
      "Voter Helpline App: Android/iOS - search, register, track",
      "District Election Officer (DEO) / Returning Officer (RO)",
      "Booth Level Officer (BLO) - local contact for your area",
      "State Election Commission for local body elections",
      "NGO/CSO help desks at polling stations on voting day",
    ],
  },
];

interface FAQItem {
  question: string;
  answer: string;
}

const VOTER_FAQS: FAQItem[] = [
  {
    question: "Can I vote without an EPIC card?",
    answer:
      "Yes. You can vote using any of the 12 alternative photo ID documents approved by ECI (Aadhaar, Passport, Driving License, PAN Card, etc.). Your name must be on the electoral roll.",
  },
  {
    question: "What if my name is not on the voter list?",
    answer:
      "If your name is missing, you cannot vote in that election. Apply for inclusion via Form 6 (online at voters.eci.gov.in or through BLO) well before the election. The last date for applications is typically the last date of nomination filing.",
  },
  {
    question: "Can I vote at a polling station near my workplace?",
    answer:
      "No. You can only vote at the polling station assigned to your registered residential address in the electoral roll. For voters away from home, postal ballot facility exists for specific categories (service voters, elderly 80+, PwD, COVID-19 patients, etc.).",
  },
  {
    question: "What is VVPAT and how does it verify my vote?",
    answer:
      "VVPAT (Voter Verifiable Paper Audit Trail) prints a slip showing your vote (candidate name, symbol, serial number) visible through a glass window for 7 seconds. This confirms your vote was recorded correctly. The slip drops into a sealed box for later audit.",
  },
  {
    question: "Can I take a photo of my ballot/EVM screen?",
    answer:
      "No. Photography inside the polling station is prohibited under Section 128 of the RP Act 1951. Violation can attract imprisonment up to 3 months and/or fine. Secrecy of ballot is a legal right and obligation.",
  },
  {
    question: "What if the EVM malfunctions?",
    answer:
      "If an EVM malfunctions, polling officers will replace it with a reserve EVM. Votes already recorded in the faulty EVM remain safe in its memory. Polling may be extended if needed. You will be allowed to vote on the replacement machine.",
  },
  {
    question: "Can NRIs vote in Indian elections?",
    answer:
      "Yes, NRIs enrolled as overseas electors can vote in person at their designated polling station in India. They must produce their original passport at the polling station. Proxy voting for NRIs is not currently available.",
  },
  {
    question: "What is the NOTA option?",
    answer:
      "NOTA (None of the Above) allows you to reject all candidates. It's the last button on the EVM. NOTA votes are counted but don't affect the election result - the candidate with the most valid votes still wins. NOTA was introduced in 2013 per Supreme Court directive.",
  },
];

export function VoterGuide() {
  const [activeStep, setActiveStep] = useState<string>("register");
  const [activeFaq, setActiveFaq] = useState<number | null>(null);

  return (
    <div className="news-container py-10 space-y-10">
      {/* Header */}
      <header className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FFF6EF] border border-[#EA661B]/30 text-[#EA661B] text-sm font-semibold">
          <Users size={16} />
          <span>Voter Education & Participation Guide</span>
        </div>
        <h1 className="news-display">Your Complete Guide to Voting in India</h1>
        <p className="text-lg text-[#5f6368] max-w-3xl mx-auto">
          Everything you need to know about registering, verifying, and casting your vote in Indian elections.
          Empower yourself with accurate information from the Election Commission of India.
        </p>
      </header>

      {/* Step Navigation */}
      <nav className="overflow-x-auto pb-4" aria-label="Voter guide steps">
        <ul className="flex gap-2 min-w-max px-4" role="tablist">
          {VOTER_GUIDE_STEPS.map((step) => (
            <li key={step.id} role="presentation">
              <button
                role="tab"
                aria-selected={activeStep === step.id}
                aria-controls={`panel-${step.id}`}
                id={`tab-${step.id}`}
                onClick={() => setActiveStep(step.id)}
                className={`px-4 py-2.5 rounded-xl text-sm font-semibold border transition whitespace-nowrap flex items-center gap-2 ${
                  activeStep === step.id
                    ? "bg-[#163C80] text-white border-[#163C80]"
                    : "bg-white text-[#5f6368] border-[#E7DFD2] hover:border-[#163C80] hover:text-[#111111]"
                }`}
              >
                <span className="shrink-0">{step.icon}</span>
                <span>{step.title}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {/* Step Content Panels */}
      <div className="space-y-6" role="tabpanel">
        {VOTER_GUIDE_STEPS.map((step) => (
          <motion.div
            key={step.id}
            id={`panel-${step.id}`}
            role="tabpanel"
            aria-labelledby={`tab-${step.id}`}
            hidden={activeStep !== step.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="news-card p-6 sm:p-8 space-y-6"
          >
            <div className="flex items-start gap-4">
              <div className="p-3 rounded-xl bg-[#FFF6EF] border border-[#EA661B]/30 shrink-0 text-[#EA661B]">
                {step.icon}
              </div>
              <div>
                <h2 className="news-section-title">{step.title}</h2>
                <p className="text-[#5f6368] mt-1">{step.description}</p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {step.details.map((detail, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-lg bg-[#FAF7F1] border border-[#E7DFD2] flex items-start gap-3"
                >
                  <span className="text-[#EA661B] shrink-0 mt-0.5">→</span>
                  <p className="text-sm text-[#111111]">{detail}</p>
                </div>
              ))}
            </div>
          </motion.div>
        ))}
      </div>

      {/* FAQ Section */}
      <section className="news-card p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <HelpCircle size={28} className="text-[#EA661B]" />
          <h2 className="news-section-title">Frequently Asked Questions</h2>
        </div>
        <p className="text-sm text-[#5f6368]">
          Click any question to expand. Based on ECI guidelines and Representation of the People Act, 1951.
        </p>

        <div className="space-y-3">
          {VOTER_FAQS.map((faq, idx) => (
            <motion.div
              key={idx}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: activeFaq === idx ? "auto" : 0, opacity: activeFaq === idx ? 1 : 0 }}
              transition={{ duration: 0.3, ease: "easeInOut" }}
              className="border border-[#E7DFD2] rounded-xl overflow-hidden bg-white"
            >
              <button
                type="button"
                onClick={() => setActiveFaq(activeFaq === idx ? null : idx)}
                className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-[#FAF7F1] transition"
                aria-expanded={activeFaq === idx}
              >
                <span className="font-semibold text-[#111111] pr-4">{faq.question}</span>
                <motion.span
                  animate={{ rotate: activeFaq === idx ? 180 : 0 }}
                  transition={{ duration: 0.2 }}
                  className="text-[#EA661B] shrink-0"
                >
                  ▼
                </motion.span>
              </button>
              <div className="px-6 pb-5 pr-4 text-sm text-[#5f6368] leading-relaxed border-t border-[#E7DFD2]">
                {faq.answer}
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Quick Links */}
      <section className="news-card p-6 sm:p-8 space-y-6">
        <h2 className="news-section-title">Official Resources & Quick Links</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <a
            href="https://voters.eci.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="p-5 rounded-xl border border-[#E7DFD2] bg-white hover:border-[#163C80] hover:shadow-lg transition flex flex-col items-center gap-2 text-center"
          >
            <UserCheck size={28} className="text-[#EA661B]" />
            <span className="font-semibold text-[#111111]">NVSP Portal</span>
            <span className="text-xs text-[#5f6368]">Register & Verify</span>
          </a>
          <a
            href="https://electoralsearch.in"
            target="_blank"
            rel="noopener noreferrer"
            className="p-5 rounded-xl border border-[#E7DFD2] bg-white hover:border-[#163C80] hover:shadow-lg transition flex flex-col items-center gap-2 text-center"
          >
            <Search size={28} className="text-[#163C80]" />
            <span className="font-semibold text-[#111111]">Electoral Roll Search</span>
            <span className="text-xs text-[#5f6368]">Check Your Name</span>
          </a>
          <a
            href="https://voterportal.eci.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="p-5 rounded-xl border border-[#E7DFD2] bg-white hover:border-[#163C80] hover:shadow-lg transition flex flex-col items-center gap-2 text-center"
          >
            <Mail size={28} className="text-[#15803D]" />
            <span className="font-semibold text-[#111111]">Voter Portal</span>
            <span className="text-xs text-[#5f6368]">Booth Locator</span>
          </a>
          <a
            href="https://eci.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="p-5 rounded-xl border border-[#E7DFD2] bg-white hover:border-[#163C80] hover:shadow-lg transition flex flex-col items-center gap-2 text-center"
          >
            <Shield size={28} className="text-[#64748B]" />
            <span className="font-semibold text-[#111111]">ECI Official Site</span>
            <span className="text-xs text-[#5f6368]">All Election Info</span>
          </a>
          <a
            href="tel:1950"
            className="p-5 rounded-xl border border-[#E7DFD2] bg-white hover:border-[#EA661B] hover:shadow-lg transition flex flex-col items-center gap-2 text-center"
          >
            <Phone size={28} className="text-[#EA661B]" />
            <span className="font-semibold text-[#111111]">Voter Helpline</span>
            <span className="text-xs text-[#5f6368]">1950 (Toll-Free)</span>
          </a>
          <a
            href="https://play.google.com/store/apps/details?id=com.eci.voterhelpline"
            target="_blank"
            rel="noopener noreferrer"
            className="p-5 rounded-xl border border-[#E7DFD2] bg-white hover:border-[#163C80] hover:shadow-lg transition flex flex-col items-center gap-2 text-center"
          >
            <BookOpen size={28} className="text-[#15803D]" />
            <span className="font-semibold text-[#111111]">Voter Helpline App</span>
            <span className="text-xs text-[#5f6368]">Android / iOS</span>
          </a>
          <a
            href="https://www.nvsp.in/Forms/Form8"
            target="_blank"
            rel="noopener noreferrer"
            className="p-5 rounded-xl border border-[#E7DFD2] bg-white hover:border-[#163C80] hover:shadow-lg transition flex flex-col items-center gap-2 text-center"
          >
            <FileText size={28} className="text-[#64748B]" />
            <span className="font-semibold text-[#111111]">Form 8 (Corrections)</span>
            <span className="text-xs text-[#5f6368]">Update Details</span>
          </a>
          <a
            href="https://www.nvsp.in/Forms/Form6"
            target="_blank"
            rel="noopener noreferrer"
            className="p-5 rounded-xl border border-[#E7DFD2] bg-white hover:border-[#163C80] hover:shadow-lg transition flex flex-col items-center gap-2 text-center"
          >
            <Key size={28} className="text-[#EA661B]" />
            <span className="font-semibold text-[#111111]">Form 6 (New Registration)</span>
            <span className="text-xs text-[#5f6368]">First-time Voters</span>
          </a>
        </div>
      </section>

      {/* Disclaimer */}
      <footer className="text-center text-xs text-[#5f6368] border-t border-[#E7DFD2] pt-6">
        <p>
          Information sourced from Election Commission of India (ECI) official publications and the Representation of the
          People Act, 1951. Always verify latest guidelines at <a href="https://eci.gov.in" className="text-[#163C80] hover:underline">eci.gov.in</a>.
        </p>
      </footer>
    </div>
  );
}