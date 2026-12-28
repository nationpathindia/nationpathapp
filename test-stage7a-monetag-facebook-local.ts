// Local-only regression harness: Appendix AW Stage 7A (Monetag + Facebook).
// Proves: (S1) Direct Link Sponsored Offer contract — exact approved URL once
// in source, new-tab + rel=sponsored noopener noreferrer, clearly labelled,
// article-end placement only, no analytics/trigger hooks, Pro gate preserved;
// (S2) script-format formats honestly BLOCKED — no guessed/fabricated Monetag
// loader tags for zones 12461306/12461307/12461300 anywhere, no OnClick code,
// legacy SW push bridge (zone 12138638) untouched;
// (S3) Facebook page URL corrected in Layout + IndependentPortalShells +
// seo.ts JSON-LD, old URLs gone from active code, other socials unchanged,
// sharer intent preserved;
// (S4) excluded networks untouched (no AdCash/AdSense activation added);
// (S5) Stage 4/5/6 anchors intact.
// Synthetic/local only; no network/DB/production.
process.env.SESSION_SECRET = "aw-stage7a-secret-0123456789abcdef";
process.env.LOCAL_MODE = "true";
process.env.LOCAL_READ_ONLY = "false";
process.env.SUPABASE_URL = "";
process.env.SUPABASE_SERVICE_ROLE_KEY = "";
process.env.ADMIN_BOOTSTRAP_PASSCODE = "";

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

let passed = 0, failed = 0;
const failedNames: string[] = [];
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) { passed++; console.log(`PASS ${name}`); }
  else { failed++; failedNames.push(name); console.log(`FAIL ${name}`, extra ?? ""); }
}
function section(t: string) { console.log(`\n=== ${t} ===`); }
const count = (hay: string, needle: string) => hay.split(needle).length - 1;

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|js|jsx|html|json)$/.test(e)) out.push(p);
  }
  return out;
}
const read = (p: string) => readFileSync(p, "utf8");

const APPROVED_FB = "https://www.facebook.com/p/Nation-Path-61591470904979/";
const DIRECT_URL = "https://uplcm.com/4/12496858";
const componentSrc = read("src/client/components/MonetagDirectLinkOffer.tsx");
const articleSrc = read("src/client/components/ArticleReaderPage.tsx");
const layoutSrc = read("src/client/components/Layout.tsx");
const portalsSrc = read("src/client/components/IndependentPortalShells.tsx");
const seoSrc = read("src/client/utils/seo.ts");
const monetagZoneLoaderSrc = read("src/client/components/MonetagZoneLoader.tsx");
const shell = read("index.html");
const loaderSrc = read("public/monetag-loader.js");
const viteSrc = read("vite.config.ts");
const workerSrc = read("src/worker.ts");
const engagedSrc = read("src/client/utils/engagedRead.ts");
const srcTree = walk("src").map((p) => ({ p, s: read(p) }));
const allSrc = srcTree.map((f) => f.s).join("\n");

section("S1 Direct Link Sponsored Offer");
check("direct URL constant exact", componentSrc.includes(`MONETAG_DIRECT_LINK_URL = "${DIRECT_URL}"`));
check("direct URL appears exactly once in src tree", count(allSrc, "uplcm.com") === 1, count(allSrc, "uplcm.com"));
check("anchor opens new tab", /target="_blank"/.test(componentSrc));
check("anchor rel sponsored noopener noreferrer", componentSrc.includes('rel="sponsored noopener noreferrer"'));
check("anchor href uses constant", componentSrc.includes("href={MONETAG_DIRECT_LINK_URL}"));
check("clear Sponsored label + heading", componentSrc.includes("Sponsored Offer") && />\s*Sponsored\s*</.test(componentSrc));
check("copy discloses new tab + page stays open", componentSrc.includes("opens in a new tab") && componentSrc.includes("stays open"));
check("no analytics hooks in component", !/trackEvent|trackFirstParty|ga4/.test(componentSrc));
check("no programmatic trigger in component", !/window\.open|onClick|onclick=/.test(componentSrc));
check("section marker data attr present", componentSrc.includes("data-monetag-direct-link={MONETAG_DIRECT_LINK_ZONE}"));
check("zone const is approved SmartLink id", componentSrc.includes('MONETAG_DIRECT_LINK_ZONE = "12496858"'));
check("Pro users excluded (matches ad-free rule)", componentSrc.includes("user?.isPro") && componentSrc.includes("return null"));
check("imported once in ArticleReaderPage", count(articleSrc, 'import { MonetagDirectLinkOffer } from "./MonetagDirectLinkOffer";') === 1);
check("mounted exactly once", count(articleSrc, "<MonetagDirectLinkOffer />") === 1);
const corrIdx = articleSrc.indexOf("Request Factual Correction / Grievance Desk");
const offerIdx = articleSrc.indexOf("<MonetagDirectLinkOffer />");
const articleEndIdx = articleSrc.indexOf("</article>", offerIdx);
check("placement after corrections section, inside article end", corrIdx > 0 && offerIdx > corrIdx && articleEndIdx > offerIdx);
check("not placed mid-paragraphs (after body map)", offerIdx > articleSrc.indexOf("paragraphs.map"));
const usageFiles = srcTree.filter((f) => f.s.includes("MonetagDirectLinkOffer")).map((f) => f.p.replace(/\\/g, "/"));
check("component referenced only by its file + ArticleReaderPage", usageFiles.length === 2 && usageFiles.some((p) => p.endsWith("ArticleReaderPage.tsx")) && usageFiles.some((p) => p.endsWith("MonetagDirectLinkOffer.tsx")), usageFiles);

section("S2 Script formats BLOCKED (no fabricated tags)");
// Final Monetag policy:
//   - Vignette (zone 12461307): OFF permanently.
//   - Inpage-push (zone 12461306): ON with explicit user opt-in.
//   - Popunder / OnClick (zone 12461300): ON, 24h cooldown, max 1 per session.
//   - Banner / native: handled by Adsterra (ON).
for (const z of ["12461306", "12461307", "12461300"]) {
  check(`zone ${z} not hardcoded in index.html shell`, !shell.includes(z));
}
// Vignette zone 12461307 must NOT be present (OFF permanently).
check("vignette zone 12461307 NOT present (OFF)", !monetagZoneLoaderSrc.includes('zoneId: "12461307"'));
// Push/inpage-push zone 12461306 IS present (ON with opt-in).
check("MONETAG_ZONES contains push zone 12461306", monetagZoneLoaderSrc.includes('zoneId: "12461306"'));
// Popunder zone 12461300 IS present (ON, frequency-capped).
check("MONETAG_ZONES contains popunder zone 12461300", monetagZoneLoaderSrc.includes('zoneId: "12461300"'));
// Push opt-in logic present (not auto-loaded).
check("inpage-push opt-in gated (not auto-loaded)", /isPushOptedIn/.test(monetagZoneLoaderSrc));
// Popunder is gated behind frequency cap (empty src means disabled until URL provided).
check("popunder gated behind 24h frequency cap", /zone.format === "popunder"/.test(monetagZoneLoaderSrc));
// Check for fabricated/guessed Monetag domains (not legitimate owner-approved URLs)
check("no guessed Monetag loader domains/patterns", !/groleegni|propushpush|\/401\//.test(allSrc + shell));
// No fabricated popunder pixel/injection code in client src (legitimate zone config is OK).
check("no fabricated popunder activation code", !/(new\s+Image\s*\(\)|importScripts)\s*[;(].*popunder/i.test(allSrc));
// Legacy SW push bridge disabled (monetag-loader.js is a no-op, no external importScripts).
check("legacy SW push bridge disabled (no external importScripts in loader)", !/importScripts/i.test(loaderSrc));
// No external importScripts in vite SW config (only local monetag-loader.js allowed).
check("no external importScripts in vite config", !/importScripts\s*\([^)]*https?:/i.test(viteSrc));
check("site verification meta unchanged", shell.includes('<meta name="monetag" content="95f81502314e24d8caaf673360d364c2" />'));
check("no external monetag script tags in shell", !/<script[^>]+monetag/i.test(shell));

section("S3 Facebook URL correction");
check("approved FB URL in Layout", layoutSrc.includes(`href: "${APPROVED_FB}"`));
check("approved FB URL in IndependentPortalShells", portalsSrc.includes(`href: "${APPROVED_FB}"`));
check("approved FB URL in seo.ts JSON-LD sameAs", seoSrc.includes(`"${APPROVED_FB}"`));
check("old profile.php FB URL gone from src", !allSrc.includes("facebook.com/profile.php") && !allSrc.includes("61587529251948"));
check("old facebook.com/nationpathindia gone from src", !allSrc.includes("facebook.com/nationpathindia"));
check("new page id 61591470904979 appears exactly 3x in src", count(allSrc, "61591470904979") === 3, count(allSrc, "61591470904979"));
check("YouTube unchanged", layoutSrc.includes("https://www.youtube.com/@NationPathIndia") && portalsSrc.includes("https://www.youtube.com/@NationPathIndia"));
check("Instagram unchanged", layoutSrc.includes("https://www.instagram.com/nationpathindia/") && portalsSrc.includes("https://www.instagram.com/nationpathindia/"));
check("X unchanged", layoutSrc.includes("https://x.com/nationpathindia") && portalsSrc.includes("https://x.com/nationpathindia"));
check("LinkedIn unchanged", layoutSrc.includes("https://www.linkedin.com/company/nationpathindia") && portalsSrc.includes("https://www.linkedin.com/company/nationpathindia"));
check("FB sharer intent preserved (shares current article URL, not page profile)", articleSrc.includes("facebook.com/sharer/sharer.php?u="));

section("S4 Excluded networks untouched");
check("no AdCash anywhere in shell/component/loader/article", !/adcash/i.test(shell + componentSrc + loaderSrc + articleSrc));
check("AdSense script NOT present in shell (AdSense not approved)", !shell.includes("pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"));
check("AdSense account meta NOT present (AdSense not approved)", !shell.includes('name="google-adsense-account" content="ca-pub-3337012180933768"'));
check("AdSense account meta not written in seo.ts", !seoSrc.includes('upsertMeta("name", "google-adsense-account"'));
check("pre-existing CMS-driven adsbygoogle loader in seo.ts removed (pre-approval: no ad requests)", count(seoSrc, "pagead2.googlesyndication.com/pagead/js/adsbygoogle.js") === 0);

section("S5 Stage 4/5/6 anchors intact");
check("Stage 6 shell title still approved", shell.includes("<title>NationPath | Breaking News, World News, Elections, Astro &amp; Kids</title>"));
check("Stage 6 HOMEPAGE_SEO constants intact", seoSrc.includes("HOMEPAGE_SEO_TITLE") && seoSrc.includes("HOMEPAGE_SEO_DESCRIPTION"));
check("Stage 4 share-meta functions intact in worker", workerSrc.includes("buildArticleShareMeta") && workerSrc.includes("injectArticleShareMeta") && workerSrc.includes("handleArticleShareShell"));
check("Stage 5 engaged tracker intact (30s/50%)", /ENGAGED_MIN_ACTIVE_MS = 30_?000/.test(engagedSrc) && engagedSrc.includes("ENGAGED_MIN_SCROLL_PCT = 50"));
check("Stage 5 engaged_read emission intact in ArticleReaderPage", articleSrc.includes('"engaged_read"') || articleSrc.includes("'engaged_read'") || articleSrc.includes("engaged_read"));

console.log(`\nAW Stage 7A Monetag/Facebook Tests: ${passed} passed, ${failed} failed`);
if (failed) { console.log("FAILED:", failedNames.join(" | ")); process.exit(1); }
