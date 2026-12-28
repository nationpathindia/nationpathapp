import { ExternalLink } from "lucide-react";
import { useApp } from "../context/AppContext";

export const MONETAG_DIRECT_LINK_URL = "https://uplcm.com/4/12496858";
export const MONETAG_DIRECT_LINK_ZONE = "12496858";

export function MonetagDirectLinkOffer() {
  const { user } = useApp();
  if (user?.isPro) return null;
  return (
    <section
      aria-label="Sponsored Offer"
      data-monetag-direct-link={MONETAG_DIRECT_LINK_ZONE}
      className="rounded-xl border border-dashed border-[#C9BBA3] bg-white p-5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-full bg-[#163C80] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-white">
          Sponsored
        </span>
        <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-[#111111]">Sponsored Offer</h2>
      </div>
      <p className="mt-2.5 text-sm leading-relaxed text-[#5f6368]">
        Partner offer from our advertising network. It opens in a new tab, and this NationPath page stays open.
      </p>
      <a
        href={MONETAG_DIRECT_LINK_URL}
        target="_blank"
        rel="sponsored noopener noreferrer"
        className="mt-3.5 inline-flex items-center gap-1.5 rounded-lg bg-[#EA661B] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#d65512]"
      >
        View Sponsored Offer <ExternalLink size={14} />
      </a>
    </section>
  );
}
