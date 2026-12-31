import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  FileText,
  Filter,
  Lock,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Receipt,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import type {
  AdApprovalRecord,
  AdBillingSummary,
  AdCampaignRecord,
  AdCreativeRecord,
  AdDailyRollup,
  AdDeviceType,
  AdFormatType,
  AdInvoiceLineItem,
  AdInvoiceRecord,
  AdInvoiceStatus,
  AdPlacementRecord,
  AdRotationMode,
  AdSectionKey,
  AdSlot,
  AdSponsorshipRecord,
  AdSponsorshipScope,
  AdSystemSettings,
  AdvertiserRecord,
  Category,
  ResolvedAdUnit,
} from "../../shared/types";
import { AD_SECTION_LABELS, AdPreviewFrame, invalidateAdCache } from "./AdSlotRenderer";

export type AdminAdvertisingView =
  | "ad-dashboard"
  | "ad-advertisers"
  | "ad-campaigns"
  | "ad-slots"
  | "ad-homepage"
  | "ad-article"
  | "ad-live"
  | "ad-trending"
  | "ad-election"
  | "ad-astro"
  | "ad-category"
  | "ad-mobile"
  | "ad-sponsorships"
  | "ad-creatives"
  | "ad-reports"
  | "ad-approvals"
  | "ad-settings"
  | "ad-invoices"
  | "ad-billing";

interface SectionStatRow {
  section: AdSectionKey;
  totalPlacements: number;
  enabledPlacements: number;
  activeCampaigns: number;
  impressions: number;
  clicks: number;
  ctrPct: number;
}

interface AdvertisingOverviewPayload {
  placements: AdPlacementRecord[];
  campaigns: AdCampaignRecord[];
  creatives: AdCreativeRecord[];
  sponsorships: AdSponsorshipRecord[];
  approvals: AdApprovalRecord[];
  dailyRollups: AdDailyRollup[];
  advertisers: AdvertiserRecord[];
  legacyAds: AdSlot[];
  settings: AdSystemSettings;
  categories: Category[];
  summary: {
    totalPlacements: number;
    enabledPlacements: number;
    totalCampaigns: number;
    activeCampaigns: number;
    scheduledCampaigns: number;
    pendingApprovals: number;
    activeSponsorships: number;
    totalCreatives: number;
    totalImpressions: number;
    totalUniqueImpressions: number;
    totalClicks: number;
    overallCtrPct: number;
    totalSpendInr: number;
    sectionStats: SectionStatRow[];
  };
}

const VIEW_TO_SECTION: Partial<Record<AdminAdvertisingView, AdSectionKey>> = {
  "ad-homepage": "homepage",
  "ad-article": "article",
  "ad-live": "live_blog",
  "ad-trending": "trending",
  "ad-election": "election",
  "ad-astro": "astro",
  "ad-category": "category",
};

export function AdminAdvertisingSuite({
  activeView,
  onSelectView,
  token,
  showToast,
  onGlobalMutated,
}: {
  activeView: AdminAdvertisingView;
  onSelectView: (view: AdminAdvertisingView) => void;
  token: string;
  showToast: (msg: string) => void;
  onGlobalMutated: () => Promise<void>;
}) {
  const [data, setData] = useState<AdvertisingOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewUnit, setPreviewUnit] = useState<ResolvedAdUnit | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/advertising/overview", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json: AdvertisingOverviewPayload = await res.json();
        setData(json);
        setBannerError(null);
      } else {
        setBannerError("Could not load advertising inventory.");
      }
    } catch {
      setBannerError("Network error while loading advertising suite.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  const [providerHealth, setProviderHealth] = useState<{
    provider: string;
    enabled: boolean;
    status: string;
    notes: string;
  }[] | null>(null);

  const loadProviderHealth = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/advertising/providers/health", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setProviderHealth(json.providers);
      }
    } catch {
      // Health check is informational; fail silently
    }
  }, [token]);

  useEffect(() => {
    void loadOverview();
    void loadProviderHealth();
  }, [loadOverview, loadProviderHealth]);

  const syncAll = async () => {
    invalidateAdCache();
    await Promise.all([loadOverview(), onGlobalMutated()]);
  };

  // --- PLACEMENT STATE ---
  const [editingPlacementId, setEditingPlacementId] = useState<string | null>(null);
  const [plDraft, setPlDraft] = useState<{
    name: string;
    desktopSize: string;
    tabletSize: string;
    mobileSize: string;
    defaultParagraphIndex?: number;
    defaultLiveInterval?: number;
  }>({ name: "", desktopSize: "970x90", tabletSize: "728x90", mobileSize: "320x100" });

  const [newPl, setNewPl] = useState<{
    code: string;
    name: string;
    section: AdSectionKey;
    deviceScope: "desktop_tablet" | "mobile" | "all";
    desktopSize: string;
    tabletSize: string;
    mobileSize: string;
    format: AdFormatType;
    description: string;
  }>({
    code: "",
    name: "",
    section: "homepage",
    deviceScope: "all",
    desktopSize: "970x90",
    tabletSize: "728x90",
    mobileSize: "320x100",
    format: "banner",
    description: "",
  });

  useEffect(() => {
    const mappedSection = VIEW_TO_SECTION[activeView];
    if (mappedSection) {
      setNewPl((prev) => ({ ...prev, section: mappedSection }));
    }
  }, [activeView]);

  // --- ADVERTISER STATE ---
  const [newAdv, setNewAdv] = useState({
    companyName: "",
    agencyName: "",
    contactEmail: "",
    gstNumber: "",
    budgetInr: 100000,
  });

  // --- CAMPAIGN BUILDER STATE ---
  const [campForm, setCampForm] = useState({
    advertiserId: "",
    name: "",
    objective: "Brand Reach & Performance",
    placementCodes: ["H01"] as string[],
    targetCategorySlugs: [] as string[],
    targetPagePathsText: "",
    targetDevices: ["desktop", "tablet", "mobile"] as AdDeviceType[],
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    priority: 60,
    rotationMode: "weighted" as AdRotationMode,
    weight: 60,
    dailyCap: "",
    totalImpressionCap: "",
    budgetInr: 50000,
    cpcInr: 12,
    isSponsored: false,
    isPolitical: false,
    isExclusive: false,
    sponsorshipScope: "homepage_exclusive" as AdSponsorshipScope,
    eciCertificateRef: "",
    disclosureText: "",
    creativeTitle: "",
    creativeType: "image" as "image" | "sponsored_card" | "adsense",
    desktopImageUrl: "",
    tabletImageUrl: "",
    mobileImageUrl: "",
    headline: "",
    description: "",
    ctaLabel: "Explore",
    destinationUrl: "https://nationpathindia.com",
    adsenseSlotId: "",
  });

  useEffect(() => {
    if (data?.advertisers?.length && !campForm.advertiserId) {
      setCampForm((prev) => ({ ...prev, advertiserId: data.advertisers[0].id }));
    }
  }, [data?.advertisers, campForm.advertiserId]);

  // --- CREATIVE LIBRARY STATE ---
  const [creativeForm, setCreativeForm] = useState({
    campaignId: "",
    title: "",
    type: "image" as "image" | "sponsored_card" | "adsense",
    desktopImageUrl: "",
    tabletImageUrl: "",
    mobileImageUrl: "",
    headline: "",
    description: "",
    ctaLabel: "Learn More",
    destinationUrl: "https://nationpathindia.com",
    adsenseSlotId: "",
  });
  useEffect(() => {
    if (data?.campaigns?.length && !creativeForm.campaignId) {
      setCreativeForm((prev) => ({ ...prev, campaignId: data.campaigns[0].id }));
    }
  }, [data?.campaigns, creativeForm.campaignId]);

  // --- SPONSORSHIP FORM ---
  const [spForm, setSpForm] = useState({
    campaignId: "",
    scope: "homepage_exclusive" as AdSponsorshipScope,
    targetCategorySlug: "",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  });
  useEffect(() => {
    if (data?.campaigns?.length && !spForm.campaignId) {
      setSpForm((prev) => ({ ...prev, campaignId: data.campaigns[0].id }));
    }
  }, [data?.campaigns, spForm.campaignId]);

  // --- REPORTS FILTERS ---
  const [repSection, setRepSection] = useState("");
  const [repCampaignId, setRepCampaignId] = useState("");
  const [repAdvertiserId, setRepAdvertiserId] = useState("");
  const [repDevice, setRepDevice] = useState("");
  const [repStart, setRepStart] = useState("");
  const [repEnd, setRepEnd] = useState("");

  // --- SETTINGS FORM ---
  const [settingsForm, setSettingsForm] = useState<AdSystemSettings | null>(null);
  useEffect(() => {
    if (data?.settings) setSettingsForm(data.settings);
  }, [data?.settings]);

  // --- INVOICE & BILLING STATE ---
  const [invoices, setInvoices] = useState<AdInvoiceRecord[]>([]);
  const [billingSummary, setBillingSummary] = useState<AdBillingSummary | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<AdInvoiceRecord | null>(null);
  const [invoiceModal, setInvoiceModal] = useState(false);
  const [paymentModal, setPaymentModal] = useState<{ invoiceId: string; balanceInr: number } | null>(null);
  const [newInvoice, setNewInvoice] = useState<{
    advertiserId: string;
    dueDate: string;
    lineItems: AdInvoiceLineItem[];
    campaignIds: string[];
    notes: string;
  }>({
    advertiserId: "",
    dueDate: new Date(Date.now() + 15 * 86400 * 1000).toISOString().slice(0, 10),
    lineItems: [{ lineType: "cpc" as const, description: "", quantity: 1, unitPriceInr: 0, amountInr: 0 }],
    campaignIds: [],
    notes: "",
  });
  const [billingAdvId, setBillingAdvId] = useState("");

  // Upload creative image via Admin Media Library endpoint
  const uploadCreativeFile = (
    file: File | undefined,
    onDone: (url: string) => void
  ) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== "string") return;
      const res = await fetch("/api/admin/media/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          dataUrl: reader.result,
          title: file.name.slice(0, 120),
          folder: "ads",
          altText: file.name.slice(0, 240),
        }),
      });
      const json = await res.json();
      if (res.ok && json.asset?.url) {
        onDone(json.asset.url);
        showToast("Creative asset uploaded to Media Library.");
      } else {
        showToast(json.error || "Upload failed.");
      }
    };
    reader.readAsDataURL(file);
  };

  // --- INVOICE & BILLING HANDLERS ---
  const loadInvoices = async (advertiserId?: string, status?: string) => {
    const params = new URLSearchParams();
    if (advertiserId) params.set("advertiserId", advertiserId);
    if (status) params.set("status", status);
    const res = await fetch(`/api/admin/advertising/invoices?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const json = await res.json();
      setInvoices(json.invoices || []);
    } else {
      showToast("Failed to load invoices.");
    }
  };

  useEffect(() => {
    if (activeView === "ad-billing") void loadInvoices();
  }, [activeView]);

  const loadBillingSummary = async (advertiserId: string) => {
    const res = await fetch(`/api/admin/advertising/billing/${advertiserId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const json = await res.json();
      setBillingSummary(json.summary);
    } else {
      showToast("Failed to load billing summary.");
    }
  };

  const createInvoice = async () => {
    const res = await fetch("/api/admin/advertising/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(newInvoice),
    });
    if (res.ok) {
      const json = await res.json();
      setInvoiceModal(false);
      setNewInvoice({
        advertiserId: "",
        dueDate: new Date(Date.now() + 15 * 86400 * 1000).toISOString().slice(0, 10),
        lineItems: [{ lineType: "cpc" as const, description: "", quantity: 1, unitPriceInr: 0, amountInr: 0 }],
        campaignIds: [],
        notes: "",
      });
      await loadInvoices();
      showToast(`Invoice ${json.invoice.invoiceNumber} created.`);
    } else {
      const json = await res.json().catch(() => ({}));
      showToast(json.error || "Failed to create invoice.");
    }
  };

  const recordInvoicePayment = async (invoiceId: string, amountInr: number, paymentReference: string) => {
    const res = await fetch(`/api/admin/advertising/invoices/${invoiceId}/payment`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ amountInr, paymentReference }),
    });
    if (res.ok) {
      const json = await res.json();
      setInvoices((prev) => prev.map((i) => (i.id === invoiceId ? json.invoice : i)));
      setSelectedInvoice(null);
      if (billingAdvId) await loadBillingSummary(billingAdvId);
      showToast(`Payment of ₹${amountInr} recorded.`);
    } else {
      const json = await res.json().catch(() => ({}));
      showToast(json.error || "Failed to record payment.");
    }
  };

  const addInvoiceLine = () => {
    setNewInvoice((prev) => ({
      ...prev,
      lineItems: [
        ...prev.lineItems,
        { lineType: "cpc" as const, description: "", quantity: 1, unitPriceInr: 0, amountInr: 0 },
      ],
    }));
  };

  const removeInvoiceLine = (idx: number) => {
    setNewInvoice((prev) => ({
      ...prev,
      lineItems: prev.lineItems.filter((_, i) => i !== idx),
    }));
  };

  const updateInvoiceLine = (idx: number, field: string, value: string | number) => {
    setNewInvoice((prev) => {
      const items = [...prev.lineItems];
      items[idx] = { ...items[idx], [field]: value };
      return { ...prev, lineItems: items };
    });
  };

  const recordPaymentModal = (inv: AdInvoiceRecord) => {
    setPaymentModal({ invoiceId: inv.id, balanceInr: inv.balanceInr });
  };

  const processPayment = async () => {
    if (!paymentModal) return;
    const amount = Number((document.getElementById(`pay-amount-${paymentModal.invoiceId}`) as HTMLInputElement)?.value || 0);
    const ref = (document.getElementById(`pay-ref-${paymentModal.invoiceId}`) as HTMLInputElement)?.value || "";
    if (!amount || amount <= 0) {
      showToast("Enter a valid payment amount.");
      return;
    }
    if (!ref) {
      showToast("Enter a payment reference.");
      return;
    }
    await recordInvoicePayment(paymentModal.invoiceId, amount, ref);
    setPaymentModal(null);
  };

  // --- HANDLERS ---
  const togglePlacementEnabled = async (pl: AdPlacementRecord) => {
    const res = await fetch(`/api/admin/advertising/placements/${pl.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ enabled: !pl.enabled }),
    });
    if (res.ok) {
      showToast(`${pl.code} ${pl.enabled ? "disabled" : "enabled"}.`);
      await syncAll();
    }
  };

  const savePlacementEdit = async (pl: AdPlacementRecord) => {
    const res = await fetch(`/api/admin/advertising/placements/${pl.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(plDraft),
    });
    if (res.ok) {
      setEditingPlacementId(null);
      showToast(`Placement ${pl.code} updated.`);
      await syncAll();
    } else {
      const json = await res.json();
      showToast(json.error || "Failed to update placement.");
    }
  };

  const createCustomPlacement = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/advertising/placements", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(newPl),
    });
    const json = await res.json();
    if (res.ok) {
      setNewPl((prev) => ({ ...prev, code: "", name: "", description: "" }));
      showToast(`Custom placement ${json.placement.code} created.`);
      await syncAll();
    } else {
      showToast(json.error || "Could not create placement.");
    }
  };

  const deleteCustomPlacement = async (pl: AdPlacementRecord) => {
    const res = await fetch(`/api/admin/advertising/placements/${pl.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast(`Placement ${pl.code} deleted.`);
      await syncAll();
    }
  };

  const openPlacementPreview = (pl: AdPlacementRecord) => {
    const matchingCampaign = data?.campaigns.find(
      (c) =>
        (c.placementCodes.includes(pl.code) || c.sections.includes(pl.section)) &&
        c.status === "active"
    );
    const matchingCreative = matchingCampaign
      ? data?.creatives.find((cr) => cr.campaignId === matchingCampaign.id)
      : data?.creatives[0];

    setPreviewUnit({
      placementCode: pl.code,
      placementName: pl.name,
      section: pl.section,
      format: pl.format,
      dimensions: {
        desktop: pl.desktopSize,
        tablet: pl.tabletSize,
        mobile: pl.mobileSize,
      },
      campaignId: matchingCampaign?.id || "preview-campaign",
      creativeId: matchingCreative?.id || "preview-creative",
      advertiserId: matchingCampaign?.advertiserId || "preview-adv",
      advertiserName: matchingCampaign?.advertiserName || "NationPath Partner Preview",
      type: matchingCreative?.type || "sponsored_card",
      title: matchingCreative?.title || `${pl.name} (${pl.code})`,
      headline: matchingCreative?.headline || `${pl.name} — Multi-Device Ad Preview`,
      description:
        matchingCreative?.description ||
        `Rendering slot ${pl.code} for ${AD_SECTION_LABELS[pl.section]} across Desktop (${pl.desktopSize}), Tablet (${pl.tabletSize}) & Mobile (${pl.mobileSize}).`,
      ctaLabel: matchingCreative?.ctaLabel || "Learn More",
      imageUrl: matchingCreative?.desktopImageUrl || matchingCreative?.mobileImageUrl,
      desktopImageUrl: matchingCreative?.desktopImageUrl,
      tabletImageUrl: matchingCreative?.tabletImageUrl,
      mobileImageUrl: matchingCreative?.mobileImageUrl,
      altText: matchingCreative?.altText || pl.name,
      destinationUrl: matchingCreative?.destinationUrl || "https://nationpathindia.com",
      adsenseSlotId: matchingCreative?.adsenseSlotId,
      openInNewTab: true,
      isSponsored: Boolean(matchingCampaign?.isSponsored),
      isPolitical: Boolean(matchingCampaign?.isPolitical),
      isExclusive: Boolean(matchingCampaign?.isExclusive),
      labelText: matchingCampaign?.isPolitical
        ? "Paid Political Advertisement · ECI Certified"
        : matchingCampaign?.isSponsored
        ? "Sponsored"
        : "Advertisement",
      disclosureText: matchingCampaign?.disclosureText,
    });
  };

  const openCreativePreview = (cr: AdCreativeRecord) => {
    const camp = data?.campaigns.find((c) => c.id === cr.campaignId);
    const firstPl = data?.placements.find((p) => camp?.placementCodes.includes(p.code));
    setPreviewUnit({
      placementCode: firstPl?.code || "H01",
      placementName: firstPl?.name || "Campaign Preview",
      section: firstPl?.section || camp?.sections[0] || "homepage",
      format: firstPl?.format || "banner",
      dimensions: {
        desktop: firstPl?.desktopSize || "970x90",
        tablet: firstPl?.tabletSize || "728x90",
        mobile: firstPl?.mobileSize || "320x100",
      },
      campaignId: cr.campaignId,
      creativeId: cr.id,
      advertiserId: cr.advertiserId,
      advertiserName: camp?.advertiserName || "Advertiser",
      type: cr.type,
      title: cr.title,
      headline: cr.headline || cr.title,
      description: cr.description,
      ctaLabel: cr.ctaLabel || "Explore",
      imageUrl: cr.desktopImageUrl || cr.tabletImageUrl || cr.mobileImageUrl,
      desktopImageUrl: cr.desktopImageUrl,
      tabletImageUrl: cr.tabletImageUrl,
      mobileImageUrl: cr.mobileImageUrl,
      altText: cr.altText,
      destinationUrl: cr.destinationUrl,
      adsenseSlotId: cr.adsenseSlotId,
      openInNewTab: cr.openInNewTab,
      isSponsored: Boolean(camp?.isSponsored),
      isPolitical: Boolean(camp?.isPolitical),
      isExclusive: Boolean(camp?.isExclusive),
      labelText: camp?.isPolitical
        ? "Paid Political Advertisement · ECI Certified"
        : camp?.isSponsored
        ? "Sponsored"
        : "Advertisement",
      disclosureText: camp?.disclosureText,
    });
  };

  const createAdvertiser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/advertisers", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(newAdv),
    });
    const json = await res.json();
    if (res.ok) {
      setNewAdv({ companyName: "", agencyName: "", contactEmail: "", gstNumber: "", budgetInr: 100000 });
      showToast("Advertiser / Agency added.");
      await syncAll();
    } else {
      showToast(json.error || "Could not create advertiser.");
    }
  };

  const patchAdvertiserCompliance = async (
    advId: string,
    patch: Partial<AdvertiserRecord>
  ) => {
    const res = await fetch(`/api/admin/advertising/advertisers/${advId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      showToast("Advertiser compliance status updated.");
      await syncAll();
    }
  };

  const createCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    const pagePaths = campForm.targetPagePathsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await fetch("/api/admin/advertising/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        advertiserId: campForm.advertiserId,
        name: campForm.name,
        objective: campForm.objective,
        placementCodes: campForm.placementCodes,
        targetCategorySlugs: campForm.targetCategorySlugs,
        targetPagePaths: pagePaths,
        targetDevices: campForm.targetDevices,
        startDate: campForm.startDate,
        endDate: campForm.endDate,
        priority: Number(campForm.priority),
        rotationMode: campForm.rotationMode,
        weight: Number(campForm.weight),
        dailyCap: campForm.dailyCap ? Number(campForm.dailyCap) : undefined,
        totalImpressionCap: campForm.totalImpressionCap ? Number(campForm.totalImpressionCap) : undefined,
        budgetInr: Number(campForm.budgetInr),
        cpcInr: Number(campForm.cpcInr),
        isSponsored: campForm.isSponsored,
        isPolitical: campForm.isPolitical,
        isExclusive: campForm.isExclusive,
        sponsorshipScope: campForm.isExclusive ? campForm.sponsorshipScope : undefined,
        eciCertificateRef: campForm.eciCertificateRef || undefined,
        disclosureText: campForm.disclosureText || undefined,
        autoApprove: !campForm.isPolitical,
        initialCreative: {
          title: campForm.creativeTitle || campForm.name,
          type: campForm.creativeType,
          desktopImageUrl: campForm.desktopImageUrl || undefined,
          tabletImageUrl: campForm.tabletImageUrl || undefined,
          mobileImageUrl: campForm.mobileImageUrl || undefined,
          headline: campForm.headline || campForm.name,
          description: campForm.description || undefined,
          ctaLabel: campForm.ctaLabel || "Explore",
          destinationUrl: campForm.destinationUrl || "/",
          adsenseSlotId: campForm.adsenseSlotId || undefined,
        },
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setBannerError(json.error || "Could not create campaign.");
      showToast(json.error || "Campaign creation blocked.");
      return;
    }
    setCampForm((prev) => ({
      ...prev,
      name: "",
      creativeTitle: "",
      headline: "",
      description: "",
      desktopImageUrl: "",
      tabletImageUrl: "",
      mobileImageUrl: "",
      isExclusive: false,
      isPolitical: false,
    }));
    showToast(`Campaign "${json.campaign.name}" created (${json.campaign.status}).`);
    await syncAll();
  };

  const toggleCampaignStatus = async (camp: AdCampaignRecord) => {
    const nextStatus = camp.status === "paused" || camp.status === "suspended" ? "active" : "paused";
    const res = await fetch(`/api/admin/advertising/campaigns/${camp.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: nextStatus }),
    });
    const json = await res.json();
    if (res.ok) {
      showToast(`Campaign ${nextStatus}.`);
      await syncAll();
    } else {
      showToast(json.error || "Update failed.");
    }
  };

  const deleteCampaign = async (id: string) => {
    const res = await fetch(`/api/admin/advertising/campaigns/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Campaign deleted.");
      await syncAll();
    }
  };

  const approveCampaignAction = async (
    camp: AdCampaignRecord,
    action: "approve" | "reject" | "suspend" | "resume",
    verifyAdvertiserEci = false
  ) => {
    setBannerError(null);
    const res = await fetch(`/api/admin/advertising/campaigns/${camp.id}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        action,
        verifyAdvertiserEci,
        eciCertificateRef: camp.eciCertificateRef,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setBannerError(json.error || "Approval action rejected.");
      showToast(json.error || "Approval action rejected.");
      return;
    }
    showToast(`Campaign "${camp.name}" -> ${json.campaign.status}.`);
    await syncAll();
  };

  const createCreative = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/advertising/creatives", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(creativeForm),
    });
    const json = await res.json();
    if (res.ok) {
      setCreativeForm((prev) => ({
        ...prev,
        title: "",
        desktopImageUrl: "",
        tabletImageUrl: "",
        mobileImageUrl: "",
        headline: "",
        description: "",
      }));
      showToast("Creative uploaded and linked to campaign.");
      await syncAll();
    } else {
      showToast(json.error || "Failed to add creative.");
    }
  };

  const toggleCreativeStatus = async (cr: AdCreativeRecord) => {
    const res = await fetch(`/api/admin/advertising/creatives/${cr.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: cr.status === "active" ? "paused" : "active" }),
    });
    if (res.ok) {
      showToast(`Creative ${cr.status === "active" ? "paused" : "activated"}.`);
      await syncAll();
    }
  };

  const deleteCreative = async (id: string) => {
    const res = await fetch(`/api/admin/advertising/creatives/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Creative removed.");
      await syncAll();
    }
  };

  const bookSponsorship = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);
    const res = await fetch("/api/admin/advertising/sponsorships", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        campaignId: spForm.campaignId,
        scope: spForm.scope,
        targetCategorySlug: spForm.targetCategorySlug || undefined,
        startDate: spForm.startDate,
        endDate: spForm.endDate,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setBannerError(json.error || "Could not reserve sponsorship.");
      showToast(json.error || "Exclusive sponsorship conflict.");
      return;
    }
    showToast(`Exclusive lock booked (${spForm.scope}).`);
    await syncAll();
  };

  const cancelSponsorship = async (id: string) => {
    const res = await fetch(`/api/admin/advertising/sponsorships/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      showToast("Exclusive sponsorship lock released.");
      await syncAll();
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    const res = await fetch("/api/admin/advertising/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(settingsForm),
    });
    if (res.ok) {
      showToast("Advertising delivery rules saved.");
      await syncAll();
    } else {
      showToast("Failed to save settings.");
    }
  };

  const downloadReportsCsv = async () => {
    const params = new URLSearchParams();
    if (repSection) params.set("section", repSection);
    if (repCampaignId) params.set("campaignId", repCampaignId);
    if (repAdvertiserId) params.set("advertiserId", repAdvertiserId);
    if (repDevice) params.set("device", repDevice);
    if (repStart) params.set("startDate", repStart);
    if (repEnd) params.set("endDate", repEnd);

    const res = await fetch(`/api/admin/advertising/reports/export.csv?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      showToast("Failed to export CSV.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nationpath-ad-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("CSV analytics report downloaded.");
  };

  const filteredPlacements = useMemo(() => {
    if (!data) return [];
    if (activeView === "ad-mobile") {
      return data.placements.filter(
        (p) => p.deviceScope === "mobile" || p.code.includes("-M") || p.code.startsWith("M0")
      );
    }
    const mapped = VIEW_TO_SECTION[activeView];
    if (mapped) {
      return data.placements.filter((p) => p.section === mapped);
    }
    return data.placements;
  }, [data, activeView]);

  const filteredRollups = useMemo(() => {
    if (!data) return [];
    return data.dailyRollups.filter((r) => {
      if (repSection && r.section !== repSection) return false;
      if (repCampaignId && r.campaignId !== repCampaignId) return false;
      if (repAdvertiserId && r.advertiserId !== repAdvertiserId) return false;
      if (repDevice && r.device !== repDevice) return false;
      if (repStart && r.date < repStart) return false;
      if (repEnd && r.date > repEnd) return false;
      return true;
    });
  }, [data, repSection, repCampaignId, repAdvertiserId, repDevice, repStart, repEnd]);

  if (loading && !data) {
    return (
      <div className="admin-card p-10 text-center text-sm text-[var(--admin-text-muted)]">
        Loading Central Advertising Management Suite...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="admin-card p-6 text-xs text-red-700">
        {bannerError || "Unable to load Advertising Management Suite."}
      </div>
    );
  }

  const isSlotView =
    activeView === "ad-slots" ||
    activeView === "ad-mobile" ||
    Boolean(VIEW_TO_SECTION[activeView]);

  const sectionForView = VIEW_TO_SECTION[activeView];

  return (
    <div className="space-y-6">
      {/* SUITE HEADER & SUB-NAV TABS */}
      <header className="admin-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--admin-primary)] block">
              Commercial Revenue & Inventory Control
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--admin-text)] mt-0.5">
              NationPath Dynamic Advertising Management
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-slate-400 inline-flex items-center gap-1.5"
            >
              <RefreshCw size={13} /> Sync Live
            </button>
            <button
              type="button"
              onClick={() => onSelectView("ad-campaigns")}
              className="px-3.5 py-2 rounded-lg bg-[var(--admin-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus size={13} /> New Campaign
            </button>
          </div>
        </div>

        {/* Quick View Pills */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
          {([
            ["ad-dashboard", "Overview"],
            ["ad-campaigns", "Campaigns"],
            ["ad-slots", `All Slots (${data.summary.totalPlacements})`],
            ["ad-homepage", "Homepage"],
            ["ad-article", "Articles"],
            ["ad-live", "Live Blog"],
            ["ad-trending", "Trending"],
            ["ad-election", "Election"],
            ["ad-astro", "Astro"],
            ["ad-category", "Categories"],
            ["ad-mobile", "Mobile"],
            ["ad-sponsorships", "Sponsorships"],
            ["ad-creatives", "Creatives"],
            ["ad-advertisers", "Advertisers"],
            ["ad-approvals", `Approvals (${data.summary.pendingApprovals})`],
            ["ad-reports", "Reports"],
            ["ad-settings", "Settings"],
          ] as Array<[AdminAdvertisingView, string]>).map(([viewId, label]) => (
            <button
              key={viewId}
              type="button"
              onClick={() => onSelectView(viewId)}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition ${
                activeView === viewId
                  ? "bg-[#163C80] text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {bannerError && (
        <div className="admin-card p-4 border-red-300 bg-red-50 text-xs text-red-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} className="shrink-0" />
            <span>{bannerError}</span>
          </div>
          <button type="button" onClick={() => setBannerError(null)} aria-label="Dismiss error">
            <X size={14} />
          </button>
        </div>
      )}

      {/* ====================================================================
          1. AD DASHBOARD OVERVIEW
      ==================================================================== */}
      {activeView === "ad-dashboard" && (
        <div className="space-y-6">
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {[
              {
                label: "Enabled Placements",
                value: `${data.summary.enabledPlacements} / ${data.summary.totalPlacements}`,
                sub: "Across 8 sections",
              },
              {
                label: "Active / Scheduled",
                value: `${data.summary.activeCampaigns} / ${data.summary.scheduledCampaigns}`,
                sub: `${data.summary.totalCampaigns} total campaigns`,
              },
              {
                label: "Total / Unique Views",
                value: `${data.summary.totalImpressions.toLocaleString("en-IN")}`,
                sub: `${data.summary.totalUniqueImpressions.toLocaleString("en-IN")} deduplicated`,
              },
              {
                label: "Clicks & Overall CTR",
                value: `${data.summary.totalClicks.toLocaleString("en-IN")}`,
                sub: `${data.summary.overallCtrPct}% CTR`,
              },
              {
                label: "Pending Approvals",
                value: String(data.summary.pendingApprovals),
                sub: `${data.summary.activeSponsorships} exclusive locks`,
              },
            ].map((kpi) => (
              <div key={kpi.label} className="admin-card p-4 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--admin-text-muted)]">
                  {kpi.label}
                </p>
                <p className="text-xl font-bold font-mono tabular-nums text-[var(--admin-text)]">
                  {kpi.value}
                </p>
                <p className="text-[11px] text-[var(--admin-text-secondary)]">{kpi.sub}</p>
              </div>
            ))}
          </section>

          <section className="admin-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--admin-text)]">
                Ad Network Integration Health
              </h2>
              <span className="text-xs text-[var(--admin-text-muted)]">
                Real provider configuration status
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-[11px] uppercase text-slate-500">
                    <th className="py-2.5 pr-3">Provider</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                    <th className="py-2.5 px-3 text-left text-[10px]">Enabled Formats</th>
                    <th className="py-2.5 pl-3 text-left text-[10px]">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {(providerHealth ?? []).map((p) => {
                    const statusColor =
                      p.status === "configured"
                        ? "text-[#163C80] bg-[#163C80]/10"
                        : p.status === "inactive"
                          ? "text-slate-500 bg-slate-50"
                          : "text-[#EA661B] bg-[#EA661B]/10";
                    return (
                      <tr key={p.provider} className="hover:bg-slate-50">
                        <td className="py-3 pr-3 font-semibold text-slate-900">
                          {p.provider}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold ${statusColor}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                p.status === "configured"
                                  ? "bg-[#163C80]"
                                  : p.status === "inactive"
                                    ? "bg-slate-400"
                                    : "bg-[#EA661B]"
                              }`}
                            />
                            {p.enabled ? "Enabled" : "Disabled"}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-left text-[10px] text-slate-600">
                          {p.notes}
                        </td>
                        <td className="py-3 pl-3 text-left text-[10px] text-slate-500">
                          {p.notes}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="admin-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--admin-text)]">
                Section Inventory & Performance Breakdown
              </h2>
              <span className="text-xs text-[var(--admin-text-muted)]">
                Each section resolves independently without hardcoding
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-[11px] uppercase text-slate-500">
                    <th className="py-2.5 pr-3">Section</th>
                    <th className="py-2.5 px-3 text-right">Enabled Slots</th>
                    <th className="py-2.5 px-3 text-right">Active Campaigns</th>
                    <th className="py-2.5 px-3 text-right">Impressions</th>
                    <th className="py-2.5 px-3 text-right">Clicks</th>
                    <th className="py-2.5 px-3 text-right">CTR</th>
                    <th className="py-2.5 pl-3 text-right">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {data.summary.sectionStats.map((row) => {
                    const targetViewMap: Record<AdSectionKey, AdminAdvertisingView> = {
                      homepage: "ad-homepage",
                      article: "ad-article",
                      live_blog: "ad-live",
                      trending: "ad-trending",
                      election: "ad-election",
                      astro: "ad-astro",
                      category: "ad-category",
                      mobile: "ad-mobile",
                    };
                    return (
                      <tr key={row.section} className="hover:bg-slate-50">
                        <td className="py-3 pr-3 font-semibold text-slate-900">
                          {AD_SECTION_LABELS[row.section]}
                        </td>
                        <td className="py-3 px-3 text-right font-mono">
                          {row.enabledPlacements} / {row.totalPlacements}
                        </td>
                        <td className="py-3 px-3 text-right font-mono">{row.activeCampaigns}</td>
                        <td className="py-3 px-3 text-right font-mono">
                          {row.impressions.toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 px-3 text-right font-mono">
                          {row.clicks.toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-[#163C80]">
                          {row.ctrPct}%
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() => onSelectView(targetViewMap[row.section])}
                            className="text-xs font-semibold text-[#163C80] hover:underline"
                          >
                            Open Inventory →
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ====================================================================
          2. ADVERTISERS & POLITICAL COMPLIANCE CRM
      ==================================================================== */}
      {activeView === "ad-advertisers" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={createAdvertiser} className="lg:col-span-4 admin-card p-5 space-y-3.5">
            <h2 className="text-base font-bold text-[var(--admin-text)]">
              Add Advertiser / Agency
            </h2>
            <input
              type="text"
              required
              value={newAdv.companyName}
              onChange={(e) => setNewAdv((p) => ({ ...p, companyName: e.target.value }))}
              placeholder="Brand / Company Name *"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={newAdv.agencyName}
              onChange={(e) => setNewAdv((p) => ({ ...p, agencyName: e.target.value }))}
              placeholder="Media Agency Name"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="email"
              required
              value={newAdv.contactEmail}
              onChange={(e) => setNewAdv((p) => ({ ...p, contactEmail: e.target.value }))}
              placeholder="Billing / Contact Email *"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={newAdv.gstNumber}
              onChange={(e) => setNewAdv((p) => ({ ...p, gstNumber: e.target.value }))}
              placeholder="GSTIN (Optional)"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
            />
            <label className="block text-xs">
              <span className="font-semibold text-slate-600 block mb-1">Credit / Budget (INR)</span>
              <input
                type="number"
                min={0}
                value={newAdv.budgetInr}
                onChange={(e) => setNewAdv((p) => ({ ...p, budgetInr: Number(e.target.value) }))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono"
              />
            </label>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#163C80] text-white text-xs font-semibold"
            >
              Register Advertiser Account
            </button>
          </form>

          <section className="lg:col-span-8 admin-card p-5 space-y-4">
            <h2 className="text-base font-bold text-[var(--admin-text)]">
              Registered Advertisers & ECI Eligibility ({data.advertisers.length})
            </h2>
            <div className="space-y-3">
              {data.advertisers.map((adv) => (
                <div
                  key={adv.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{adv.companyName}</span>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-white border border-slate-200">
                        {adv.status.toUpperCase()}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                          adv.politicalEligibility === "verified"
                            ? "bg-emerald-100 text-emerald-800"
                            : adv.politicalEligibility === "suspended"
                            ? "bg-red-100 text-red-800"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        ECI: {adv.politicalEligibility || "none"}
                      </span>
                    </div>
                    <p className="text-slate-600">
                      {adv.contactEmail}
                      {adv.agencyName ? ` · Agency: ${adv.agencyName}` : ""}
                      {adv.gstNumber ? ` · GST: ${adv.gstNumber}` : ""}
                      {adv.eciRegistrationNo ? ` · ECI Cert: ${adv.eciRegistrationNo}` : ""}
                    </p>
                    <p className="font-mono text-slate-500 tabular-nums">
                      Budget ₹{adv.budgetInr.toLocaleString("en-IN")} · Active Slots {adv.activeSlots}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label={`Political eligibility for ${adv.companyName}`}
                      value={adv.politicalEligibility || "none"}
                      onChange={(e) =>
                        void patchAdvertiserCompliance(adv.id, {
                          politicalEligibility: e.target.value as AdvertiserRecord["politicalEligibility"],
                        })
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="none">ECI: None</option>
                      <option value="pending">ECI: Pending</option>
                      <option value="verified">ECI: Verified</option>
                      <option value="suspended">ECI: Suspended</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        void patchAdvertiserCompliance(adv.id, {
                          status: adv.status === "active" ? "paused" : "active",
                        })
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
                    >
                      {adv.status === "active" ? "Pause" : "Activate"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ====================================================================
          3. CAMPAIGNS BUILDER & MANAGER
      ==================================================================== */}
      {activeView === "ad-campaigns" && (
        <div className="space-y-6">
          <form onSubmit={createCampaign} className="admin-card p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[var(--admin-text)]">
                Create Campaign & Responsive Creatives
              </h2>
              <span className="text-xs text-slate-500">
                Supports scheduling, section/category/device targeting, rotation & exclusivity
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 block">Advertiser *</span>
                <select
                  required
                  value={campForm.advertiserId}
                  onChange={(e) => setCampForm((p) => ({ ...p, advertiserId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 bg-white"
                >
                  {data.advertisers.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.companyName} (ECI: {a.politicalEligibility || "none"})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-slate-700 block">Campaign Name *</span>
                <input
                  type="text"
                  required
                  value={campForm.name}
                  onChange={(e) => setCampForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Budget 2026 Banking Takeover"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-slate-700 block">Rotation Mode</span>
                <select
                  value={campForm.rotationMode}
                  onChange={(e) =>
                    setCampForm((p) => ({ ...p, rotationMode: e.target.value as AdRotationMode }))
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 bg-white"
                >
                  <option value="weighted">Weighted</option>
                  <option value="sequential">Sequential</option>
                  <option value="random">Random</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 block">Start Date *</span>
                <input
                  type="date"
                  required
                  value={campForm.startDate}
                  onChange={(e) => setCampForm((p) => ({ ...p, startDate: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 block">End Date *</span>
                <input
                  type="date"
                  required
                  value={campForm.endDate}
                  onChange={(e) => setCampForm((p) => ({ ...p, endDate: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 block">Priority (1–100)</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={campForm.priority}
                  onChange={(e) => setCampForm((p) => ({ ...p, priority: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 block">Budget (INR)</span>
                <input
                  type="number"
                  min={0}
                  value={campForm.budgetInr}
                  onChange={(e) => setCampForm((p) => ({ ...p, budgetInr: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 block">Max Impressions Cap</span>
                <input
                  type="number"
                  min={1}
                  placeholder="Unlimited"
                  value={campForm.totalImpressionCap}
                  onChange={(e) => setCampForm((p) => ({ ...p, totalImpressionCap: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
                />
              </label>
            </div>

            {/* Placement Multi-Selector */}
            <div className="space-y-2 text-xs">
              <span className="font-semibold text-slate-700 block">
                Target Ad Placements ({campForm.placementCodes.length} selected)
              </span>
              <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 p-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 bg-slate-50">
                {data.placements.map((pl) => {
                  const checked = campForm.placementCodes.includes(pl.code);
                  return (
                    <label
                      key={pl.id}
                      className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer ${
                        checked ? "bg-white border-[#163C80] font-semibold" : "border-transparent hover:bg-white"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setCampForm((p) => ({
                            ...p,
                            placementCodes: e.target.checked
                              ? [...p.placementCodes, pl.code]
                              : p.placementCodes.filter((c) => c !== pl.code),
                          }))
                        }
                      />
                      <span className="truncate">
                        <strong className="font-mono text-[#163C80]">{pl.code}</strong> · {pl.section}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Targeting & Flags */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="space-y-1.5">
                <span className="font-semibold text-slate-700 block">Target Categories (Optional)</span>
                <div className="max-h-28 overflow-y-auto rounded-lg border border-slate-200 p-2 flex flex-wrap gap-1.5">
                  {data.categories.map((cat) => {
                    const active = campForm.targetCategorySlugs.includes(cat.slug);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          setCampForm((p) => ({
                            ...p,
                            targetCategorySlugs: active
                              ? p.targetCategorySlugs.filter((s) => s !== cat.slug)
                              : [...p.targetCategorySlugs, cat.slug],
                          }))
                        }
                        className={`px-2 py-1 rounded text-[11px] font-semibold border ${
                          active ? "bg-[#163C80] text-white border-[#163C80]" : "bg-white border-slate-200"
                        }`}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <span className="font-semibold text-slate-700 block">Target Devices</span>
                <div className="flex gap-3">
                  {(["desktop", "tablet", "mobile"] as AdDeviceType[]).map((dev) => (
                    <label key={dev} className="inline-flex items-center gap-1.5 capitalize">
                      <input
                        type="checkbox"
                        checked={campForm.targetDevices.includes(dev)}
                        onChange={(e) =>
                          setCampForm((p) => ({
                            ...p,
                            targetDevices: e.target.checked
                              ? [...p.targetDevices, dev]
                              : p.targetDevices.filter((d) => d !== dev),
                          }))
                        }
                      />
                      <span>{dev}</span>
                    </label>
                  ))}
                </div>
                <input
                  type="text"
                  value={campForm.targetPagePathsText}
                  onChange={(e) => setCampForm((p) => ({ ...p, targetPagePathsText: e.target.value }))}
                  placeholder="Specific page paths (comma-separated, optional)"
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5"
                />
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 p-3 bg-slate-50">
                <label className="flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={campForm.isSponsored}
                    onChange={(e) => setCampForm((p) => ({ ...p, isSponsored: e.target.checked }))}
                  />
                  <span>Sponsored Campaign Label</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-red-700">
                  <input
                    type="checkbox"
                    checked={campForm.isPolitical}
                    onChange={(e) => setCampForm((p) => ({ ...p, isPolitical: e.target.checked }))}
                  />
                  <span>Political / Election Ad (Requires ECI Approval)</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-[#163C80]">
                  <input
                    type="checkbox"
                    checked={campForm.isExclusive}
                    onChange={(e) => setCampForm((p) => ({ ...p, isExclusive: e.target.checked }))}
                  />
                  <span>Exclusive Section / Site Sponsorship</span>
                </label>
                {campForm.isExclusive && (
                  <select
                    value={campForm.sponsorshipScope}
                    onChange={(e) =>
                      setCampForm((p) => ({ ...p, sponsorshipScope: e.target.value as AdSponsorshipScope }))
                    }
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 bg-white"
                  >
                    <option value="homepage_exclusive">Homepage Exclusive</option>
                    <option value="live_blog_exclusive">Live Blog Exclusive</option>
                    <option value="trending_exclusive">Trending Exclusive</option>
                    <option value="election_exclusive">Election Exclusive</option>
                    <option value="astro_exclusive">Astro Exclusive</option>
                    <option value="category_exclusive">Category Exclusive</option>
                    <option value="full_website_exclusive">Full Website Exclusive</option>
                  </select>
                )}
              </div>
            </div>

            {campForm.isPolitical && (
              <div className="grid sm:grid-cols-2 gap-4 text-xs p-4 rounded-xl bg-red-50 border border-red-200">
                <input
                  type="text"
                  value={campForm.eciCertificateRef}
                  onChange={(e) => setCampForm((p) => ({ ...p, eciCertificateRef: e.target.value }))}
                  placeholder="ECI MCMC Pre-Certification Ref (e.g. ECI/MCMC/2026/042)"
                  className="rounded-lg border border-red-200 bg-white px-3 py-2"
                />
                <input
                  type="text"
                  value={campForm.disclosureText}
                  onChange={(e) => setCampForm((p) => ({ ...p, disclosureText: e.target.value }))}
                  placeholder="Paid For By Disclosure Text"
                  className="rounded-lg border border-red-200 bg-white px-3 py-2"
                />
              </div>
            )}

            {/* Creative Inputs */}
            <div className="border-t border-slate-200 pt-4 space-y-3 text-xs">
              <p className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                Primary Creative Asset
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <select
                  value={campForm.creativeType}
                  onChange={(e) =>
                    setCampForm((p) => ({
                      ...p,
                      creativeType: e.target.value as "image" | "sponsored_card" | "adsense",
                    }))
                  }
                  className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
                >
                  <option value="image">Display Image Banner</option>
                  <option value="sponsored_card">Native Sponsored Card</option>
                  <option value="adsense">AdSense Slot Fallback</option>
                </select>
                <input
                  type="text"
                  value={campForm.headline}
                  onChange={(e) => setCampForm((p) => ({ ...p, headline: e.target.value }))}
                  placeholder="Ad Headline / Banner Title"
                  className="rounded-lg border border-slate-200 px-3 py-2 sm:col-span-2"
                />
                <input
                  type="text"
                  required
                  value={campForm.destinationUrl}
                  onChange={(e) => setCampForm((p) => ({ ...p, destinationUrl: e.target.value }))}
                  placeholder="Click-through URL (https://...)"
                  className="rounded-lg border border-slate-200 px-3 py-2 font-mono"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {([
                  ["desktopImageUrl", "Desktop Image URL"],
                  ["tabletImageUrl", "Tablet Image URL"],
                  ["mobileImageUrl", "Mobile Image URL"],
                ] as const).map(([field, label]) => (
                  <div key={field} className="space-y-1">
                    <span className="font-semibold text-slate-600 block">{label}</span>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={campForm[field]}
                        onChange={(e) => setCampForm((p) => ({ ...p, [field]: e.target.value }))}
                        placeholder="https://..."
                        className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5"
                      />
                      <label className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-white font-semibold cursor-pointer inline-flex items-center gap-1 shrink-0">
                        <Upload size={12} />
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) =>
                            uploadCreativeFile(e.target.files?.[0], (url) =>
                              setCampForm((p) => ({ ...p, [field]: url }))
                            )
                          }
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#EA661B] text-white text-xs font-semibold hover:opacity-90"
              >
                Save & Deploy Campaign
              </button>
            </div>
          </form>

          {/* CAMPAIGNS LIST */}
          <section className="admin-card p-5 space-y-4">
            <h2 className="text-base font-bold text-[var(--admin-text)]">
              All Campaigns ({data.campaigns.length})
            </h2>
            {data.campaigns.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No V2 campaigns created yet. Create one above to serve section-targeted ads.
              </p>
            ) : (
              <div className="space-y-3">
                {data.campaigns.map((camp) => {
                  const ctr =
                    camp.impressions > 0 ? ((camp.clicks / camp.impressions) * 100).toFixed(2) : "0.00";
                  const cr = data.creatives.find((c) => c.campaignId === camp.id);
                  return (
                    <div
                      key={camp.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-slate-900">{camp.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded font-semibold uppercase text-[10px] ${
                              camp.status === "active"
                                ? "bg-emerald-100 text-emerald-800"
                                : camp.status === "scheduled"
                                ? "bg-sky-100 text-sky-800"
                                : camp.status === "pending_approval"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {camp.status}
                          </span>
                          {camp.isExclusive && (
                            <span className="px-2 py-0.5 rounded bg-[#163C80] text-white text-[10px] font-semibold">
                              EXCLUSIVE
                            </span>
                          )}
                          {camp.isPolitical && (
                            <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 text-[10px] font-semibold">
                              POLITICAL · ECI
                            </span>
                          )}
                        </div>
                        <p className="text-slate-600">
                          {camp.advertiserName} · Slots:{" "}
                          <span className="font-mono font-semibold">{camp.placementCodes.join(", ")}</span> ·
                          Priority {camp.priority}
                        </p>
                        <p className="font-mono text-slate-500 tabular-nums">
                          {camp.startDate.slice(0, 10)} → {camp.endDate.slice(0, 10)} ·{" "}
                          {camp.impressions.toLocaleString("en-IN")} imp ({camp.uniqueImpressions} uniq) ·{" "}
                          {camp.clicks} clicks · {ctr}% CTR
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {cr && (
                          <button
                            type="button"
                            onClick={() => openCreativePreview(cr)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold inline-flex items-center gap-1"
                          >
                            <Eye size={12} /> Preview
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void toggleCampaignStatus(camp)}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold inline-flex items-center gap-1"
                        >
                          {camp.status === "paused" || camp.status === "suspended" ? (
                            <>
                              <Play size={12} /> Resume
                            </>
                          ) : (
                            <>
                              <Pause size={12} /> Pause
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteCampaign(camp.id)}
                          className="p-1.5 rounded-lg border border-red-200 bg-white text-red-600"
                          aria-label="Delete campaign"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ====================================================================
          4. PLACEMENTS & SECTION-SPECIFIC INVENTORIES
      ==================================================================== */}
      {isSlotView && (
        <div className="space-y-6">
          {/* Quick Section Guidance & Rules */}
          {sectionForView === "astro" && (
            <div className="admin-card p-4 border-amber-300 bg-amber-50 text-xs text-amber-900 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-amber-700 shrink-0" />
                <span>
                  <strong>Astro Privacy & Visual Isolation:</strong> Zero birth date/time/location data is ever passed to Astro ad calls. Keep Astro campaigns isolated ({data.settings.isolateAstroCampaigns ? "Active" : "Disabled"}).
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSelectView("ad-settings")}
                className="font-semibold underline shrink-0"
              >
                Tune Rules →
              </button>
            </div>
          )}

          {sectionForView === "article" && (
            <div className="admin-card p-4 bg-slate-50 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-4">
              <span>
                In-content slots <strong>N03</strong> & <strong>N04</strong> inject after paragraph{" "}
                <strong>#{data.settings.articleParagraphFirstAdAfter}</strong> and{" "}
                <strong>#{data.settings.articleParagraphSecondAdAfter}</strong>. Never placed inside headings, blockquotes, or captions.
              </span>
              <button
                type="button"
                onClick={() => onSelectView("ad-settings")}
                className="font-semibold text-[#163C80] underline"
              >
                Configure Paragraph Offsets →
              </button>
            </div>
          )}

          {sectionForView === "live_blog" && (
            <div className="admin-card p-4 bg-slate-50 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-4">
              <span>
                Live Feed slot <strong>LB06</strong> / <strong>LB-M02</strong> injects cleanly every{" "}
                <strong>{data.settings.liveBlogInsertEveryN}</strong> verified live updates without altering chronological ordering.
              </span>
              <button
                type="button"
                onClick={() => onSelectView("ad-settings")}
                className="font-semibold text-[#163C80] underline"
              >
                Adjust Frequency →
              </button>
            </div>
          )}

          {/* Create Custom Placement Form */}
          <form onSubmit={createCustomPlacement} className="admin-card p-5 space-y-4">
            <h2 className="text-sm font-bold text-[var(--admin-text)]">
              Create Custom Ad Placement (No Code Changes Required)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
              <input
                type="text"
                required
                value={newPl.code}
                onChange={(e) => setNewPl((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                placeholder="Code (e.g. H09) *"
                className="rounded-lg border border-slate-200 px-3 py-2 font-mono uppercase"
              />
              <input
                type="text"
                required
                value={newPl.name}
                onChange={(e) => setNewPl((p) => ({ ...p, name: e.target.value }))}
                placeholder="Placement Name *"
                className="rounded-lg border border-slate-200 px-3 py-2 sm:col-span-2"
              />
              <select
                value={newPl.section}
                onChange={(e) => setNewPl((p) => ({ ...p, section: e.target.value as AdSectionKey }))}
                className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
              >
                {Object.entries(AD_SECTION_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newPl.desktopSize}
                onChange={(e) => setNewPl((p) => ({ ...p, desktopSize: e.target.value }))}
                placeholder="Desktop (970x90)"
                className="rounded-lg border border-slate-200 px-3 py-2 font-mono"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#163C80] text-white font-semibold"
              >
                + Add Placement
              </button>
            </div>
          </form>

          {/* Placements Table */}
          <section className="admin-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--admin-text)]">
                {sectionForView
                  ? `${AD_SECTION_LABELS[sectionForView]} Inventory`
                  : activeView === "ad-mobile"
                  ? "Mobile Website Placements"
                  : "All Centralized Ad Placements"}{" "}
                ({filteredPlacements.length})
              </h2>
            </div>

            <div className="space-y-2.5">
              {filteredPlacements.map((pl) => {
                const isEditing = editingPlacementId === pl.id;
                return (
                  <div
                    key={pl.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3 text-xs"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-[#163C80] text-white">
                            {pl.code}
                          </span>
                          <span className="font-bold text-sm text-slate-900">{pl.name}</span>
                          <span className="text-[11px] text-slate-500 uppercase font-semibold">
                            {pl.section} · {pl.format}
                          </span>
                        </div>
                        <p className="text-slate-600">
                          Desktop: <strong className="font-mono">{pl.desktopSize}</strong> · Tablet:{" "}
                          <strong className="font-mono">{pl.tabletSize}</strong> · Mobile:{" "}
                          <strong className="font-mono">{pl.mobileSize}</strong>
                          {pl.description ? ` — ${pl.description}` : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openPlacementPreview(pl)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold inline-flex items-center gap-1"
                        >
                          <Eye size={12} /> Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingPlacementId(null);
                            } else {
                              setEditingPlacementId(pl.id);
                              setPlDraft({
                                name: pl.name,
                                desktopSize: pl.desktopSize,
                                tabletSize: pl.tabletSize,
                                mobileSize: pl.mobileSize,
                                defaultParagraphIndex: pl.defaultParagraphIndex,
                                defaultLiveInterval: pl.defaultLiveInterval,
                              });
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
                        >
                          {isEditing ? "Cancel" : "Edit Specs"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void togglePlacementEnabled(pl)}
                          className={`px-3 py-1.5 rounded-lg font-semibold ${
                            pl.enabled
                              ? "bg-emerald-600 text-white"
                              : "bg-slate-300 text-slate-800"
                          }`}
                        >
                          {pl.enabled ? "Enabled" : "Disabled"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteCustomPlacement(pl)}
                          className="p-1.5 rounded-lg border border-red-200 bg-white text-red-600"
                          aria-label={`Delete ${pl.code}`}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-2 border-t border-slate-200">
                        <input
                          type="text"
                          value={plDraft.name}
                          onChange={(e) => setPlDraft((d) => ({ ...d, name: e.target.value }))}
                          placeholder="Placement Name"
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 sm:col-span-2"
                        />
                        <input
                          type="text"
                          value={plDraft.desktopSize}
                          onChange={(e) => setPlDraft((d) => ({ ...d, desktopSize: e.target.value }))}
                          placeholder="Desktop WxH"
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono"
                        />
                        <input
                          type="text"
                          value={plDraft.mobileSize}
                          onChange={(e) => setPlDraft((d) => ({ ...d, mobileSize: e.target.value }))}
                          placeholder="Mobile WxH"
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => void savePlacementEdit(pl)}
                          className="px-3 py-1.5 rounded-lg bg-[#163C80] text-white font-semibold"
                        >
                          Save Specs
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ====================================================================
          5. EXCLUSIVE SPONSORSHIPS
      ==================================================================== */}
      {activeView === "ad-sponsorships" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={bookSponsorship} className="lg:col-span-4 admin-card p-5 space-y-4 text-xs">
            <div className="flex items-center gap-2">
              <Lock size={16} className="text-[#163C80]" />
              <h2 className="text-base font-bold text-[var(--admin-text)]">
                Book Exclusive Sponsorship
              </h2>
            </div>
            <label className="block space-y-1">
              <span className="font-semibold text-slate-700 block">Campaign *</span>
              <select
                required
                value={spForm.campaignId}
                onChange={(e) => setSpForm((p) => ({ ...p, campaignId: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 bg-white"
              >
                {data.campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.advertiserName})
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-slate-700 block">Sponsorship Scope</span>
              <select
                value={spForm.scope}
                onChange={(e) => setSpForm((p) => ({ ...p, scope: e.target.value as AdSponsorshipScope }))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 bg-white"
              >
                <option value="homepage_exclusive">Homepage Exclusive</option>
                <option value="live_blog_exclusive">Live Blog Exclusive</option>
                <option value="trending_exclusive">Trending Page Exclusive</option>
                <option value="election_exclusive">Election Page Exclusive</option>
                <option value="astro_exclusive">Astro Intelligence Exclusive</option>
                <option value="category_exclusive">Category Exclusive</option>
                <option value="full_website_exclusive">Full Website Exclusive Takeover</option>
              </select>
            </label>
            {spForm.scope === "category_exclusive" && (
              <select
                value={spForm.targetCategorySlug}
                onChange={(e) => setSpForm((p) => ({ ...p, targetCategorySlug: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 bg-white"
              >
                <option value="">All Categories</option>
                {data.categories.map((cat) => (
                  <option key={cat.id} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                required
                value={spForm.startDate}
                onChange={(e) => setSpForm((p) => ({ ...p, startDate: e.target.value }))}
                className="rounded-lg border border-slate-200 px-3 py-2 font-mono"
              />
              <input
                type="date"
                required
                value={spForm.endDate}
                onChange={(e) => setSpForm((p) => ({ ...p, endDate: e.target.value }))}
                className="rounded-lg border border-slate-200 px-3 py-2 font-mono"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#163C80] text-white font-semibold"
            >
              Reserve Exclusive Takeover Lock
            </button>
          </form>

          <section className="lg:col-span-8 admin-card p-5 space-y-4">
            <h2 className="text-base font-bold text-[var(--admin-text)]">
              Active & Scheduled Sponsorship Locks ({data.sponsorships.length})
            </h2>
            {data.sponsorships.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                No exclusive sponsorship locks active. Book one on the left; overlapping reservations are automatically rejected.
              </p>
            ) : (
              <div className="space-y-3">
                {data.sponsorships.map((sp) => (
                  <div
                    key={sp.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-4 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#163C80] text-white font-semibold uppercase text-[10px]">
                          {sp.scope}
                        </span>
                        <span className="font-bold text-slate-900">{sp.advertiserName}</span>
                        <span className="font-mono text-[11px] text-slate-500">{sp.status.toUpperCase()}</span>
                      </div>
                      <p className="font-mono text-slate-600">
                        {sp.startDate.slice(0, 10)} → {sp.endDate.slice(0, 10)}
                        {sp.targetCategorySlug ? ` · Category: ${sp.targetCategorySlug}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void cancelSponsorship(sp.id)}
                      className="px-3 py-1.5 rounded-lg border border-red-200 bg-white text-red-600 font-semibold"
                    >
                      Release Lock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ====================================================================
          6. CREATIVE LIBRARY
      ==================================================================== */}
      {activeView === "ad-creatives" && (
        <div className="space-y-6">
          <form onSubmit={createCreative} className="admin-card p-5 space-y-4 text-xs">
            <h2 className="text-base font-bold text-[var(--admin-text)]">
              Add Creative to Campaign
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select
                required
                value={creativeForm.campaignId}
                onChange={(e) => setCreativeForm((p) => ({ ...p, campaignId: e.target.value }))}
                className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
              >
                {data.campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={creativeForm.title}
                onChange={(e) => setCreativeForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Creative Title *"
                className="rounded-lg border border-slate-200 px-3 py-2"
              />
              <select
                value={creativeForm.type}
                onChange={(e) =>
                  setCreativeForm((p) => ({
                    ...p,
                    type: e.target.value as "image" | "sponsored_card" | "adsense",
                  }))
                }
                className="rounded-lg border border-slate-200 px-3 py-2 bg-white"
              >
                <option value="image">Image Banner</option>
                <option value="sponsored_card">Sponsored Native Card</option>
                <option value="adsense">AdSense Slot</option>
              </select>
              <input
                type="text"
                required
                value={creativeForm.destinationUrl}
                onChange={(e) => setCreativeForm((p) => ({ ...p, destinationUrl: e.target.value }))}
                placeholder="Destination URL"
                className="rounded-lg border border-slate-200 px-3 py-2 font-mono"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {([
                ["desktopImageUrl", "Desktop Banner"],
                ["tabletImageUrl", "Tablet Banner"],
                ["mobileImageUrl", "Mobile Banner"],
              ] as const).map(([field, lbl]) => (
                <div key={field} className="flex gap-1.5">
                  <input
                    type="text"
                    value={creativeForm[field]}
                    onChange={(e) => setCreativeForm((p) => ({ ...p, [field]: e.target.value }))}
                    placeholder={`${lbl} URL`}
                    className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5"
                  />
                  <label className="px-2.5 py-1.5 rounded-lg bg-[#163C80] text-white font-semibold cursor-pointer inline-flex items-center gap-1 shrink-0">
                    <Upload size={12} />
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) =>
                        uploadCreativeFile(e.target.files?.[0], (url) =>
                          setCreativeForm((p) => ({ ...p, [field]: url }))
                        )
                      }
                    />
                  </label>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#EA661B] text-white font-semibold">
                Save Creative Asset
              </button>
            </div>
          </form>

          <section className="admin-card p-5 space-y-4">
            <h2 className="text-base font-bold text-[var(--admin-text)]">
              Creative Library ({data.creatives.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.creatives.map((cr) => (
                <div key={cr.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[10px] uppercase text-[#163C80] font-bold">
                        {cr.type} · {cr.status}
                      </span>
                      <h3 className="font-bold text-sm text-slate-900">{cr.title}</h3>
                      <p className="text-slate-500 font-mono truncate max-w-xs">{cr.destinationUrl}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openCreativePreview(cr)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold inline-flex items-center gap-1"
                      >
                        <Eye size={12} /> Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleCreativeStatus(cr)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
                      >
                        {cr.status === "active" ? "Pause" : "Activate"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteCreative(cr.id)}
                        className="p-1.5 rounded-lg border border-red-200 bg-white text-red-600"
                        aria-label="Delete creative"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                  {(cr.desktopImageUrl || cr.tabletImageUrl || cr.mobileImageUrl) && (
                    <div className="grid grid-cols-3 gap-2">
                      {([
                        ["Desktop", cr.desktopImageUrl],
                        ["Tablet", cr.tabletImageUrl],
                        ["Mobile", cr.mobileImageUrl],
                      ] as const).map(([lbl, src]) => (
                        <div key={lbl} className="rounded-lg border border-slate-200 bg-white p-1.5 text-center">
                          <span className="text-[10px] text-slate-500 block mb-1">{lbl}</span>
                          {src ? (
                            <img src={src} alt={cr.altText} className="w-full h-14 object-contain" />
                          ) : (
                            <span className="text-[10px] text-slate-400">Fallback</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {cr.impressions} imp ({cr.uniqueImpressions} uniq) · {cr.clicks} clicks
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ====================================================================
          7. REPORTS & ANALYTICS WITH CSV EXPORT
      ==================================================================== */}
      {activeView === "ad-reports" && (
        <div className="space-y-6">
          <section className="admin-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <BarChart3 size={18} className="text-[#163C80]" />
                <h2 className="text-base font-bold text-[var(--admin-text)]">
                  Advertising Analytics & CSV Export
                </h2>
              </div>
              <button
                type="button"
                onClick={() => void downloadReportsCsv()}
                className="px-4 py-2 rounded-lg bg-[#163C80] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download size={13} /> Export Report CSV
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs">
              <select
                value={repSection}
                onChange={(e) => setRepSection(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-2 bg-white"
              >
                <option value="">All Sections</option>
                {Object.entries(AD_SECTION_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
              <select
                value={repCampaignId}
                onChange={(e) => setRepCampaignId(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-2 bg-white"
              >
                <option value="">All Campaigns</option>
                {data.campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={repAdvertiserId}
                onChange={(e) => setRepAdvertiserId(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-2 bg-white"
              >
                <option value="">All Advertisers</option>
                {data.advertisers.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.companyName}
                  </option>
                ))}
              </select>
              <select
                value={repDevice}
                onChange={(e) => setRepDevice(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-2 bg-white"
              >
                <option value="">All Devices</option>
                <option value="desktop">Desktop</option>
                <option value="tablet">Tablet</option>
                <option value="mobile">Mobile</option>
              </select>
              <input
                type="date"
                value={repStart}
                onChange={(e) => setRepStart(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-2 font-mono"
              />
              <input
                type="date"
                value={repEnd}
                onChange={(e) => setRepEnd(e.target.value)}
                className="rounded-lg border border-slate-200 px-2.5 py-2 font-mono"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-[11px] uppercase text-slate-500">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 px-2">Section</th>
                    <th className="py-2 px-2">Slot</th>
                    <th className="py-2 px-2">Device</th>
                    <th className="py-2 px-2 text-right">Impressions</th>
                    <th className="py-2 px-2 text-right">Unique</th>
                    <th className="py-2 px-2 text-right">Clicks</th>
                    <th className="py-2 pl-2 text-right">CTR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {filteredRollups.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-500">
                        <Filter size={14} className="inline mr-1" />
                        No recorded impression/click telemetry matches the current filter yet.
                      </td>
                    </tr>
                  ) : (
                    filteredRollups.map((r, idx) => {
                      const ctr = r.impressions > 0 ? ((r.clicks / r.impressions) * 100).toFixed(2) : "0.00";
                      return (
                        <tr key={`${r.date}-${r.placementCode}-${r.campaignId}-${r.device}-${idx}`}>
                          <td className="py-2.5 pr-3 font-mono">{r.date}</td>
                          <td className="py-2.5 px-2">{r.section}</td>
                          <td className="py-2.5 px-2 font-mono font-bold text-[#163C80]">{r.placementCode}</td>
                          <td className="py-2.5 px-2 capitalize">{r.device}</td>
                          <td className="py-2.5 px-2 text-right font-mono">{r.impressions}</td>
                          <td className="py-2.5 px-2 text-right font-mono">{r.uniqueImpressions}</td>
                          <td className="py-2.5 px-2 text-right font-mono">{r.clicks}</td>
                          <td className="py-2.5 pl-2 text-right font-mono font-semibold">{ctr}%</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ====================================================================
          8. APPROVALS & POLITICAL COMPLIANCE QUEUE
      ==================================================================== */}
      {activeView === "ad-approvals" && (
        <div className="space-y-6">
          <section className="admin-card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} className="text-[#163C80]" />
              <h2 className="text-base font-bold text-[var(--admin-text)]">
                Campaign Approval & Political Compliance Desk
              </h2>
            </div>

            <div className="space-y-3">
              {data.campaigns.map((camp) => {
                const adv = data.advertisers.find((a) => a.id === camp.advertiserId);
                return (
                  <div
                    key={camp.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">{camp.name}</span>
                        <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-semibold uppercase text-[10px]">
                          Approval: {camp.approvalStatus}
                        </span>
                        {camp.isPolitical && (
                          <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 font-semibold text-[10px]">
                            POLITICAL · ECI ADV STATUS: {(adv?.politicalEligibility || "none").toUpperCase()}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600">
                        Advertiser: {camp.advertiserName}
                        {camp.eciCertificateRef ? ` · ECI Cert: ${camp.eciCertificateRef}` : ""}
                        {camp.rejectionReason ? ` · Note: ${camp.rejectionReason}` : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {camp.isPolitical && adv?.politicalEligibility !== "verified" ? (
                        <button
                          type="button"
                          onClick={() => void approveCampaignAction(camp, "approve", true)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"
                        >
                          <ShieldCheck size={13} /> Verify ECI & Approve
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void approveCampaignAction(camp, "approve")}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 size={13} /> Approve
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void approveCampaignAction(camp, "suspend")}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold inline-flex items-center gap-1"
                      >
                        <ShieldAlert size={13} /> Suspend
                      </button>
                      <button
                        type="button"
                        onClick={() => void approveCampaignAction(camp, "reject")}
                        className="px-3 py-1.5 rounded-lg border border-red-200 bg-white text-red-700 font-semibold inline-flex items-center gap-1"
                      >
                        <XCircle size={13} /> Reject
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {data.approvals.length > 0 && (
            <section className="admin-card p-5 space-y-3">
              <h3 className="text-sm font-bold text-[var(--admin-text)]">
                Recent Compliance Audit Log ({data.approvals.length})
              </h3>
              <div className="divide-y divide-slate-100 text-xs">
                {data.approvals.slice(0, 15).map((log) => (
                  <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <strong className="uppercase text-[#163C80]">{log.action}</strong> ·{" "}
                      <span>{log.campaignName}</span> ({log.advertiserName})
                      {log.notes ? <span className="text-slate-500"> — {log.notes}</span> : null}
                    </div>
                    <span className="font-mono text-[11px] text-slate-400">
                      {log.reviewerName || "System"} · {new Date(log.createdAt).toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ====================================================================
          9B. INVOICES & BILLING
      ==================================================================== */}
      {activeView === "ad-invoices" && (
        <div className="space-y-6">
          <section className="admin-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FileText size={18} className="text-[#163C80]" />
                <h2 className="text-base font-bold text-[var(--admin-text)]">Advertising Invoices</h2>
              </div>
              <button
                type="button"
                onClick={() => setInvoiceModal(true)}
                className="px-4 py-2 rounded-lg bg-[#163C80] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus size={13} /> Create Invoice
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs mb-3">
              <select
                className="rounded-lg border border-slate-200 px-2.5 py-2 bg-white"
                onChange={(e) => {
                  const v = e.target.value;
                  setBillingAdvId(v);
                  void loadInvoices(v === "" ? undefined : v);
                }}
              >
                <option value="">All Advertisers</option>
                {data.advertisers.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.companyName}
                  </option>
                ))}
              </select>
              <select
                className="rounded-lg border border-slate-200 px-2.5 py-2 bg-white"
                onChange={(e) => void loadInvoices(undefined, e.target.value || undefined)}
              >
                <option value="">All Statuses</option>
                <option value="issued">Issued</option>
                <option value="paid">Paid</option>
                <option value="overdue">Overdue</option>
                <option value="cancelled">Cancelled</option>
                <option value="refunded">Refunded</option>
              </select>
              <span className="text-slate-500 font-mono">
                {invoices.length} invoice(s)
              </span>
              <span className="text-slate-500 font-mono">
                ₹{invoices.reduce((s, i) => s + i.totalInr, 0).toLocaleString("en-IN")} total
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-[11px] uppercase text-slate-500">
                    <th className="py-2 pr-3">Invoice #</th>
                    <th className="py-2 px-2">Advertiser</th>
                    <th className="py-2 px-2 text-right">Subtotal</th>
                    <th className="py-2 px-2 text-right">Tax (18%)</th>
                    <th className="py-2 px-2 text-right">Total</th>
                    <th className="py-2 px-2 text-right">Paid</th>
                    <th className="py-2 px-2 text-right">Balance</th>
                    <th className="py-2 pl-2">Status</th>
                    <th className="py-2 px-2">Due</th>
                    <th className="py-2 px-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {invoices.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-500">
                        No invoices found.
                      </td>
                    </tr>
                  ) : (
                    invoices.map((inv) => {
                      const adv = data.advertisers.find((a) => a.id === inv.advertiserId);
                      const statusColor: Record<AdInvoiceStatus, string> = {
                        issued: "bg-amber-100 text-amber-800",
                        paid: "bg-emerald-100 text-emerald-800",
                        overdue: "bg-red-100 text-red-800",
                        cancelled: "bg-slate-100 text-slate-800",
                        refunded: "bg-purple-100 text-purple-800",
                        draft: "bg-blue-100 text-blue-800",
                      };
                      return (
                        <tr key={inv.id} className="hover:bg-slate-50/50">
                          <td className="py-2.5 pr-3 font-mono font-bold text-[#163C80]">{inv.invoiceNumber}</td>
                          <td className="py-2.5 px-2">{adv?.companyName || inv.advertiserName}</td>
                          <td className="py-2.5 px-2 text-right font-mono">₹{inv.subtotalInr.toLocaleString("en-IN")}</td>
                          <td className="py-2.5 px-2 text-right font-mono">₹{inv.taxInr.toLocaleString("en-IN")}</td>
                          <td className="py-2.5 px-2 text-right font-mono font-semibold">₹{inv.totalInr.toLocaleString("en-IN")}</td>
                          <td className="py-2.5 px-2 text-right font-mono">₹{inv.paidInr.toLocaleString("en-IN")}</td>
                          <td className="py-2.5 px-2 text-right font-mono font-semibold text-red-600">₹{inv.balanceInr.toLocaleString("en-IN")}</td>
                          <td className="py-2.5 pl-2">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${statusColor[inv.status]}`}>
                              {inv.status}
                            </span>
                          </td>
                            <td className="py-2.5 px-2 font-mono text-slate-600">
                              {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString("en-IN") : "—"}
                            </td>
                          <td className="py-2.5 px-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedInvoice(inv);
                                if (billingAdvId !== inv.advertiserId) {
                                  setBillingAdvId(inv.advertiserId);
                                  void loadBillingSummary(inv.advertiserId);
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold hover:bg-slate-50"
                            >
                              View
                            </button>
                            {inv.status !== "paid" && (
                              <button
                                type="button"
                                onClick={() => void recordPaymentModal(inv)}
                                className="px-2.5 py-1 rounded-lg bg-[#163C80] text-white text-xs font-semibold"
                              >
                                Record Payment
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {selectedInvoice && (
            <section className="admin-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[var(--admin-text)]">
                    Invoice {selectedInvoice.invoiceNumber}
                  </h3>
                  <p className="text-xs text-slate-600">
                    {selectedInvoice.status} · Due{" "}
                    {selectedInvoice.dueDate ? new Date(selectedInvoice.dueDate).toLocaleDateString("en-IN") : "—"}{" "}
                    {selectedInvoice.notes ? ` · ${selectedInvoice.notes}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedInvoice(null)}
                  className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs mb-4">
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">Subtotal</div>
                  <div className="text-right font-mono font-semibold">₹{selectedInvoice.subtotalInr.toLocaleString("en-IN")}</div>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">GST (18%)</div>
                  <div className="text-right font-mono font-semibold">₹{selectedInvoice.taxInr.toLocaleString("en-IN")}</div>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">Total</div>
                  <div className="text-right font-mono font-semibold text-[#163C80]">₹{selectedInvoice.totalInr.toLocaleString("en-IN")}</div>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <div className="text-[10px] uppercase text-slate-500 font-semibold">Balance</div>
                  <div className="text-right font-mono font-semibold text-red-600">₹{selectedInvoice.balanceInr.toLocaleString("en-IN")}</div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-[11px] uppercase text-slate-500">
                      <th className="py-2 px-2">Line Type</th>
                      <th className="py-2 px-2">Description</th>
                      <th className="py-2 px-2 text-right">Qty</th>
                      <th className="py-2 px-2 text-right">Unit Price</th>
                      <th className="py-2 px-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedInvoice.lineItems.map((li, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="py-2.5 px-2 font-mono text-slate-600">{li.lineType}</td>
                        <td className="py-2.5 px-2">{li.description}</td>
                        <td className="py-2.5 px-2 text-right font-mono">{li.quantity}</td>
                        <td className="py-2.5 px-2 text-right font-mono">₹{li.unitPriceInr.toLocaleString("en-IN")}</td>
                        <td className="py-2.5 px-2 text-right font-mono font-bold">₹{li.amountInr.toLocaleString("en-IN")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {selectedInvoice.status !== "paid" && (
                <div className="pt-4 border-t border-slate-100">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                    Record Payment
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="number"
                      placeholder="Amount (₹)"
                      className="rounded-lg border border-slate-200 px-2.5 py-2 font-mono"
                      defaultValue={selectedInvoice.balanceInr.toString()}
                    />
                    <input
                      type="text"
                      placeholder="Reference (e.g. UPI-123)"
                      className="rounded-lg border border-slate-200 px-2.5 py-2"
                    />
                    <button
                      type="button"
                      className="px-4 py-2 rounded-lg bg-[#163C80] text-white font-semibold"
                    >
                      Confirm Payment
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-2">
                    Payments update advertiser spend and invoice balance in real time.
                  </p>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {activeView === "ad-billing" && (
        <div className="space-y-6">
          <section className="admin-card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <CreditCard size={18} className="text-[#163C80]" />
              <h2 className="text-base font-bold text-[var(--admin-text)]">Advertiser Billing Summary</h2>
            </div>

            <div className="space-y-4">
              <div className="rounded-lg border border-slate-200 p-4 text-xs">
                <label className="block text-[11px] uppercase tracking-wider text-slate-500 font-semibold mb-2">
                  Select Advertiser
                </label>
                <select
                  value={billingAdvId}
                  onChange={(e) => {
                    const v = e.target.value;
                    setBillingAdvId(v);
                    if (v) void loadBillingSummary(v);
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 bg-white"
                >
                  <option value="">Choose an advertiser</option>
                  {data.advertisers.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.companyName} ({a.contactEmail})
                    </option>
                  ))}
                </select>
              </div>

              {billingSummary && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                    <div className="text-[10px] uppercase text-slate-500 font-semibold mb-1">Total Invoiced</div>
                    <div className="text-lg font-mono font-bold text-slate-900">₹{billingSummary.totalInvoicedInr.toLocaleString("en-IN")}</div>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                    <div className="text-[10px] uppercase text-slate-500 font-semibold mb-1">Total Paid</div>
                    <div className="text-lg font-mono font-bold text-emerald-700">₹{billingSummary.totalPaidInr.toLocaleString("en-IN")}</div>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                    <div className="text-[10px] uppercase text-slate-500 font-semibold mb-1">Outstanding Balance</div>
                    <div className="text-lg font-mono font-bold text-red-700">₹{billingSummary.totalBalanceInr.toLocaleString("en-IN")}</div>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                    <div className="text-[10px] uppercase text-slate-500 font-semibold mb-1">Paid Invoices</div>
                    <div className="text-lg font-mono font-bold text-emerald-700">{billingSummary.paidInvoices}</div>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                    <div className="text-[10px] uppercase text-slate-500 font-semibold mb-1">Pending Invoices</div>
                    <div className="text-lg font-mono font-bold text-amber-700">{billingSummary.pendingInvoices}</div>
                  </div>
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                    <div className="text-[10px] uppercase text-slate-500 font-semibold mb-1">Overdue Invoices</div>
                    <div className="text-lg font-mono font-bold text-red-700">{billingSummary.overdueInvoices}</div>
                  </div>
                </div>

                <div className="mt-6 rounded-lg border border-slate-200 p-4 text-xs">
                  <h3 className="text-sm font-bold text-[var(--admin-text)] mb-3">Recent Invoices</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-left text-[11px] uppercase text-slate-500">
                          <th className="py-2 pr-3">Invoice #</th>
                          <th className="py-2 px-2 text-right">Total</th>
                          <th className="py-2 px-2 text-right">Paid</th>
                          <th className="py-2 px-2 text-right">Balance</th>
                          <th className="py-2 pl-2">Status</th>
                          <th className="py-2 px-2">Due</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {invoices
                          .filter((i) => i.advertiserId === billingAdvId)
                          .slice(0, 10)
                          .map((inv) => {
                            const statusColor: Record<AdInvoiceStatus, string> = {
                              issued: "bg-amber-100 text-amber-800",
                              paid: "bg-emerald-100 text-emerald-800",
                              overdue: "bg-red-100 text-red-800",
                              cancelled: "bg-slate-100 text-slate-800",
                              refunded: "bg-purple-100 text-purple-800",
                              draft: "bg-blue-100 text-blue-800",
                            };
                            return (
                              <tr key={inv.id}>
                                <td className="py-2.5 pr-3 font-mono">{inv.invoiceNumber}</td>
                                <td className="py-2.5 px-2 text-right font-mono">₹{inv.totalInr.toLocaleString("en-IN")}</td>
                                <td className="py-2.5 px-2 text-right font-mono">₹{inv.paidInr.toLocaleString("en-IN")}</td>
                                <td className="py-2.5 px-2 text-right font-mono font-semibold text-red-600">₹{inv.balanceInr.toLocaleString("en-IN")}</td>
                                <td className="py-2.5 pl-2">
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${statusColor[inv.status]}`}>
                                    {inv.status}
                                  </span>
                                </td>
                                <td className="py-2.5 px-2 font-mono text-slate-600">
                                  {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString("en-IN") : "—"}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* ====================================================================
          9. ADVERTISING SYSTEM SETTINGS
      ==================================================================== */}
      {activeView === "ad-settings" && settingsForm && (
        <form onSubmit={saveSettings} className="admin-card p-6 space-y-5 text-xs">
          <div className="flex items-center gap-2">
            <Settings size={18} className="text-[#163C80]" />
            <h2 className="text-base font-bold text-[var(--admin-text)]">
              Global Delivery Rules, Paragraph Offsets & Compliance Labels
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Article 1st In-Content (After Para #)</span>
              <input
                type="number"
                min={1}
                max={20}
                value={settingsForm.articleParagraphFirstAdAfter}
                onChange={(e) =>
                  setSettingsForm((s) =>
                    s ? { ...s, articleParagraphFirstAdAfter: Number(e.target.value) } : s
                  )
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Article 2nd In-Content (After Para #)</span>
              <input
                type="number"
                min={2}
                max={40}
                value={settingsForm.articleParagraphSecondAdAfter}
                onChange={(e) =>
                  setSettingsForm((s) =>
                    s ? { ...s, articleParagraphSecondAdAfter: Number(e.target.value) } : s
                  )
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Live Blog Frequency (Every N Updates)</span>
              <input
                type="number"
                min={2}
                max={25}
                value={settingsForm.liveBlogInsertEveryN}
                onChange={(e) =>
                  setSettingsForm((s) => (s ? { ...s, liveBlogInsertEveryN: Number(e.target.value) } : s))
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Trending Insert After Item #</span>
              <input
                type="number"
                min={1}
                max={15}
                value={settingsForm.trendingInsertAfterItem}
                onChange={(e) =>
                  setSettingsForm((s) => (s ? { ...s, trendingInsertAfterItem: Number(e.target.value) } : s))
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Category Insert After Story #</span>
              <input
                type="number"
                min={2}
                max={20}
                value={settingsForm.categoryInsertAfterItem}
                onChange={(e) =>
                  setSettingsForm((s) => (s ? { ...s, categoryInsertAfterItem: Number(e.target.value) } : s))
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Standard Label Text</span>
              <input
                type="text"
                value={settingsForm.advertisementLabelText}
                onChange={(e) =>
                  setSettingsForm((s) => (s ? { ...s, advertisementLabelText: e.target.value } : s))
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Sponsored Label Text</span>
              <input
                type="text"
                value={settingsForm.sponsoredLabelText}
                onChange={(e) =>
                  setSettingsForm((s) => (s ? { ...s, sponsoredLabelText: e.target.value } : s))
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">Political Disclosure Prefix</span>
              <input
                type="text"
                value={settingsForm.politicalDisclosurePrefix}
                onChange={(e) =>
                  setSettingsForm((s) => (s ? { ...s, politicalDisclosurePrefix: e.target.value } : s))
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={settingsForm.mobileStickyEnabled}
                onChange={(e) =>
                  setSettingsForm((s) => (s ? { ...s, mobileStickyEnabled: e.target.checked } : s))
                }
              />
              <span>Mobile Sticky Footer Ad</span>
            </label>
            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={settingsForm.mobileStickyDismissible}
                onChange={(e) =>
                  setSettingsForm((s) => (s ? { ...s, mobileStickyDismissible: e.target.checked } : s))
                }
              />
              <span>Dismissible Mobile Sticky</span>
            </label>
            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={settingsForm.requireEciForPoliticalAds}
                onChange={(e) =>
                  setSettingsForm((s) => (s ? { ...s, requireEciForPoliticalAds: e.target.checked } : s))
                }
              />
              <span>Require ECI Verification</span>
            </label>
            <label className="flex items-center gap-2 font-semibold text-[#8B5E00]">
              <input
                type="checkbox"
                checked={settingsForm.isolateAstroCampaigns}
                onChange={(e) =>
                  setSettingsForm((s) => (s ? { ...s, isolateAstroCampaigns: e.target.checked } : s))
                }
              />
              <span>Isolate Astro Campaigns</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2 font-semibold text-[#163C80]">
              <input
                type="checkbox"
                checked={settingsForm.adsenseFallbackEnabled !== false}
                onChange={(e) =>
                  setSettingsForm((s) => (s ? { ...s, adsenseFallbackEnabled: e.target.checked } : s))
                }
              />
              <span>Auto-Fill Unsold Enabled Slots with Google AdSense</span>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">AdSense Publisher ID</span>
              <input
                type="text"
                value={settingsForm.adsensePublisherId || "ca-pub-3337012180933768"}
                onChange={(e) =>
                  setSettingsForm((s) => (s ? { ...s, adsensePublisherId: e.target.value } : s))
                }
                placeholder="ca-pub-3337012180933768"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">AdSense not yet approved — ad-serving disabled by default. Publisher ID retained for future approval.</span>
            </label>
          </div>

          <div className="flex justify-end">
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#163C80] text-white font-semibold">
              Save Advertising Rules
            </button>
          </div>
        </form>
      )}

      {/* ====================================================================
          9B. ADVERTISING PROVIDER CONTROLS (Enable/Disable + Format Switches)
      ==================================================================== */}
      {activeView === "ad-settings" && settingsForm && (
        <section className="admin-card p-6 space-y-5 text-xs mt-8">
          <div className="flex items-center gap-2">
            <Shield size={18} className="text-[#163C80]" />
            <h2 className="text-base font-bold text-[var(--admin-text)]">
              Provider & Format Controls
            </h2>
          </div>
          <p className="text-sm text-slate-500">
            Master enable/disable switches for each ad network and individual
            ad format. Disabling a provider stops all its scripts from loading.
            Format switches gate specific creative types within an enabled
            provider. Changes persist immediately to D1 and take effect on the
            next page load.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Monetag */}
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50">
              <div className="flex items-center justify-between mb-3">
                <span className="font-bold text-[#163C80]">Monetag</span>
                <label className="flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={settingsForm.providerMonetagEnabled}
                    onChange={(e) =>
                      setSettingsForm((s) =>
                        s ? { ...s, providerMonetagEnabled: e.target.checked } : s
                      )
                    }
                  />
                  <span>Provider Enabled</span>
                </label>
              </div>
              <div className="space-y-2 text-xs">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settingsForm.monetagBannerEnabled}
                    disabled={!settingsForm.providerMonetagEnabled}
                    onChange={(e) =>
                      setSettingsForm((s) =>
                        s ? { ...s, monetagBannerEnabled: e.target.checked } : s
                      )
                    }
                  />
                  <span className={!settingsForm.providerMonetagEnabled ? "text-slate-400" : ""}>
                    Banner Ads
                  </span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settingsForm.monetagNativeEnabled}
                    disabled={!settingsForm.providerMonetagEnabled}
                    onChange={(e) =>
                      setSettingsForm((s) =>
                        s ? { ...s, monetagNativeEnabled: e.target.checked } : s
                      )
                    }
                  />
                  <span className={!settingsForm.providerMonetagEnabled ? "text-slate-400" : ""}>
                    Native Ads
                  </span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settingsForm.monetagInPageEnabled}
                    disabled={!settingsForm.providerMonetagEnabled}
                    onChange={(e) =>
                      setSettingsForm((s) =>
                        s ? { ...s, monetagInPageEnabled: e.target.checked } : s
                      )
                    }
                  />
                  <span className={!settingsForm.providerMonetagEnabled ? "text-slate-400" : ""}>
                    In-Page / Push
                  </span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settingsForm.monetagPopunderEnabled}
                    disabled={!settingsForm.providerMonetagEnabled}
                    onChange={(e) =>
                      setSettingsForm((s) =>
                        s ? { ...s, monetagPopunderEnabled: e.target.checked } : s
                      )
                    }
                  />
                  <span className={!settingsForm.providerMonetagEnabled ? "text-slate-400" : ""}>
                    Pop-Under (gated)
                  </span>
                </label>
                <label className="flex items-center gap-2 text-red-600">
                  <input
                    type="checkbox"
                    checked={settingsForm.monetagVignetteEnabled}
                    disabled
                    onChange={() => {}}
                  />
                  <span>Vignette (OFF — permanently disabled)</span>
                </label>
              </div>
            </div>

            {/* Adsterra */}
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50">
              <div className="flex items-center justify-between mb-3">
                <span className="font-bold text-[#163C80]">Adsterra</span>
                <label className="flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={settingsForm.providerAdsterraEnabled}
                    onChange={(e) =>
                      setSettingsForm((s) =>
                        s ? { ...s, providerAdsterraEnabled: e.target.checked } : s
                      )
                    }
                  />
                  <span>Provider Enabled</span>
                </label>
              </div>
              <div className="space-y-2 text-xs">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settingsForm.adsterraDisplayBannerEnabled}
                    disabled={!settingsForm.providerAdsterraEnabled}
                    onChange={(e) =>
                      setSettingsForm((s) =>
                        s ? { ...s, adsterraDisplayBannerEnabled: e.target.checked } : s
                      )
                    }
                  />
                  <span className={!settingsForm.providerAdsterraEnabled ? "text-slate-400" : ""}>
                    Display Banners (728x90 / 320x50)
                  </span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settingsForm.adsterraSocialBarEnabled}
                    disabled={!settingsForm.providerAdsterraEnabled}
                    onChange={(e) =>
                      setSettingsForm((s) =>
                        s ? { ...s, adsterraSocialBarEnabled: e.target.checked } : s
                      )
                    }
                  />
                  <span className={!settingsForm.providerAdsterraEnabled ? "text-slate-400" : ""}>
                    Social Bar (floating)
                  </span>
                </label>
              </div>
            </div>

            {/* Google AdSense */}
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 opacity-60">
              <div className="flex items-center justify-between mb-3">
                <span className="font-bold text-slate-400">Google AdSense</span>
                <span className="text-[10px] text-slate-500 uppercase">Pending Approval</span>
              </div>
              <div className="space-y-2 text-xs text-slate-500">
                <label className="flex items-center gap-2" disabled>
                  <input type="checkbox" checked={settingsForm.adsenseAllFormatsEnabled} disabled />
                  <span>All Formats</span>
                </label>
                <p className="text-[10px] leading-relaxed">
                  AdSense remains inactive until publisher approval is granted.
                  Publisher ID retained for future activation.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ====================================================================
          INVOICE CREATION MODAL
      ==================================================================== */}
      {invoiceModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Create Advertising Invoice</h3>
              <button
                type="button"
                onClick={() => setInvoiceModal(false)}
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); void createInvoice(); }} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Advertiser</label>
                  <select
                    value={newInvoice.advertiserId}
                    onChange={(e) => setNewInvoice((p) => ({ ...p, advertiserId: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 bg-white"
                  >
                    <option value="">Select advertiser</option>
                    {data.advertisers.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.companyName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="block text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Due Date</label>
                  <input
                    type="date"
                    value={newInvoice.dueDate}
                    onChange={(e) => setNewInvoice((p) => ({ ...p, dueDate: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono bg-white"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="block text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Line Items</label>
                {newInvoice.lineItems.map((li, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2 mb-2">
                    <select
                      value={li.lineType}
                      onChange={(e) => updateInvoiceLine(idx, "lineType", e.target.value)}
                      className="rounded-lg border border-slate-200 px-2 py-1.5 font-mono bg-white"
                    >
                      <option value="cpc">CPC</option>
                      <option value="cpm">CPM</option>
                      <option value="fixed">Fixed</option>
                      <option value="exclusive_sponsorship">Exclusive Sponsorship</option>
                    </select>
                    <input
                      type="text"
                      value={li.description}
                      onChange={(e) => updateInvoiceLine(idx, "description", e.target.value)}
                      placeholder="Description"
                      className="rounded-lg border border-slate-200 px-2 py-1.5 bg-white"
                    />
                    <input
                      type="number"
                      value={li.quantity}
                      onChange={(e) => updateInvoiceLine(idx, "quantity", Number(e.target.value) || 1)}
                      placeholder="Qty"
                      className="rounded-lg border border-slate-200 px-2 py-1.5 font-mono bg-white"
                    />
                    <input
                      type="number"
                      value={li.unitPriceInr}
                      onChange={(e) => updateInvoiceLine(idx, "unitPriceInr", Number(e.target.value) || 0)}
                      placeholder="Unit Price"
                      className="rounded-lg border border-slate-200 px-2 py-1.5 font-mono bg-white"
                    />
                    <input
                      type="number"
                      value={li.amountInr}
                      onChange={(e) => updateInvoiceLine(idx, "amountInr", Number(e.target.value) || 0)}
                      placeholder="Amount"
                      className="rounded-lg border border-slate-200 px-2 py-1.5 font-mono bg-white"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addInvoiceLine}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold hover:bg-slate-50 inline-flex items-center gap-1"
                >
                  <Plus size={12} /> Add Line
                </button>
              </div>
              <div className="space-y-2">
                <label className="block text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Campaign IDs</label>
                <input
                  type="text"
                  value={newInvoice.campaignIds.join(",")}
                  onChange={(e) => setNewInvoice((p) => ({ ...p, campaignIds: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) }))}
                  placeholder="camp-1, camp-2"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono bg-white"
                />
                <label className="block text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Notes</label>
                <input
                  type="text"
                  value={newInvoice.notes}
                  onChange={(e) => setNewInvoice((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="Invoice notes"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 bg-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setInvoiceModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#163C80] text-white font-semibold"
                >
                  Create Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================================
          RECORD PAYMENT MODAL
      ==================================================================== */}
      {paymentModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Record Payment</h3>
              <button
                type="button"
                onClick={() => setPaymentModal(null)}
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-4 text-xs">
              <div className="space-y-2">
                <label className="block text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Amount (₹)</label>
                <input
                  id={`pay-amount-${paymentModal.invoiceId}`}
                  type="number"
                  defaultValue={paymentModal.balanceInr.toString()}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono bg-white"
                />
              </div>
              <div className="space-y-2">
                <label className="block text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Payment Reference</label>
                <input
                  id={`pay-ref-${paymentModal.invoiceId}`}
                  type="text"
                  placeholder="e.g. UPI-REF-12345"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 bg-white"
                />
              </div>
              <p className="text-[10px] text-slate-500">
                Balance due: ₹{paymentModal.balanceInr.toLocaleString("en-IN")}
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={processPayment}
                  className="px-4 py-2 rounded-lg bg-[#163C80] text-white font-semibold"
                >
                  Confirm Payment
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          LIVE DESKTOP / TABLET / MOBILE PREVIEW MODAL
      ==================================================================== */}
      {previewUnit && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl rounded-2xl bg-white border border-slate-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Live Responsive Ad Creative Preview
                </h3>
                <p className="text-xs text-slate-500">
                  Test responsive sizing before publishing without recording impressions
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewUnit(null)}
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900"
                aria-label="Close Preview"
              >
                <X size={16} />
              </button>
            </div>
            <AdPreviewFrame unit={previewUnit} />
          </div>
        </div>
      )}
    </div>
  );
}
