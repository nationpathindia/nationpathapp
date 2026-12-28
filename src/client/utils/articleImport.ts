export interface ImportedFaq {
  question: string;
  answer: string;
}

export interface ArticleImportFields {
  title?: string;
  slug?: string;
  excerpt?: string;
  contentHtml: string;
  categoryName?: string;
  subcategoryName?: string;
  authorName?: string;
  tags?: string[];
  seoTitle?: string;
  seoDescription?: string;
  shortBrief?: string;
  background?: string;
  whyItMatters?: string;
  whatsNext?: string;
  keyHighlights: string[];
  keyTakeaways: string[];
  sourceAttribution?: string;
  primaryImage?: string;
  videoUrl?: string;
  faqItems: ImportedFaq[];
}

export interface ArticleImportResult {
  fields: ArticleImportFields;
  mappedFields: string[];
  unmappedSections: string[];
  warnings: string[];
  errors: string[];
}

const SECTION_ALIASES: Record<string, string> = {
  title: "title",
  headline: "title",
  slug: "slug",
  url: "slug",
  excerpt: "excerpt",
  deck: "excerpt",
  summary: "excerpt",
  brief: "excerpt",
  shortbrief: "shortBrief",
  content: "content",
  body: "content",
  article: "content",
  story: "content",
  articlebody: "content",
  background: "background",
  whyitmatters: "whyItMatters",
  whatsnext: "whatsNext",
  keyhighlights: "keyHighlights",
  highlights: "keyHighlights",
  keytakeaways: "keyTakeaways",
  takeaways: "keyTakeaways",
  category: "category",
  subcategory: "subcategory",
  tags: "tags",
  topics: "tags",
  author: "author",
  byline: "author",
  reporter: "author",
  seotitle: "seoTitle",
  metatitle: "seoTitle",
  seodescription: "seoDescription",
  metadescription: "seoDescription",
  description: "seoDescription",
  sources: "source",
  source: "source",
  sourcedesk: "source",
  references: "source",
  faq: "faq",
  faqs: "faq",
  featuredimage: "primaryImage",
  image: "primaryImage",
  imageurl: "primaryImage",
  featuredimageurl: "primaryImage",
  primaryimage: "primaryImage",
  videourl: "video",
  video: "video",
};

function normalizeLabel(label: string): string {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inlineMarkdown(escaped: string): string {
  let out = escaped;
  out = out.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/g, (_m, alt, src) => {
    const cleanSrc = String(src).replace(/&amp;/g, "&");
    return `<figure><img src="${cleanSrc}" alt="${alt}" /></figure>`;
  });
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g, (_m, label, href) => {
    const cleanHref = String(href).replace(/&amp;/g, "&");
    return `<a href="${cleanHref}">${label}</a>`;
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  return out;
}

export function blocksToHtml(lines: string[]): string {
  const parts: string[] = [];
  let paragraph: string[] = [];
  let listItems: string[] = [];
  const ordered: boolean[] = [];
  const flushParagraph = () => {
    if (paragraph.length) {
      parts.push(`<p>${inlineMarkdown(escapeHtml(paragraph.join(" ").trim()))}</p>`);
      paragraph = [];
    }
  };
  const flushList = () => {
    if (listItems.length) {
      const tag = ordered[ordered.length - 1] ? "ol" : "ul";
      parts.push(`<${tag}>${listItems.map((li) => `<li>${inlineMarkdown(escapeHtml(li))}</li>`).join("")}</${tag}>`);
      listItems = [];
      ordered.length = 0;
    }
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      const level = Math.min(4, heading[1].length + 1);
      parts.push(`<h${level}>${inlineMarkdown(escapeHtml(heading[2].trim()))}</h${level}>`);
      continue;
    }
    const quote = line.match(/^>\s?(.*)$/);
    if (quote) {
      flushParagraph();
      flushList();
      parts.push(`<blockquote>${inlineMarkdown(escapeHtml(quote[1]))}</blockquote>`);
      continue;
    }
    const ul = line.match(/^[-*•]\s+(.*)$/);
    const ol = line.match(/^\d+[.)]\s+(.*)$/);
    if (ul || ol) {
      flushParagraph();
      listItems.push((ul || ol)![1]);
      ordered.push(Boolean(ol));
      continue;
    }
    flushList();
    paragraph.push(line);
  }
  flushParagraph();
  flushList();
  return parts.join("\n");
}

function stripListMarker(line: string): string {
  return line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim();
}

function firstUrl(text: string): string | undefined {
  const m = text.match(/https?:\/\/[^\s)]+/);
  return m ? m[0] : undefined;
}

export function parsePastedArticle(rawText: string): ArticleImportResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const unmappedSections: string[] = [];
  const fields: ArticleImportFields = { contentHtml: "", keyHighlights: [], keyTakeaways: [], faqItems: [] };
  const mapped = new Set<string>();

  const text = String(rawText || "").replace(/\r\n?/g, "\n");
  if (!text.trim()) {
    return { fields, mappedFields: [], unmappedSections: [], warnings, errors: ["Paste an article first — the import box is empty."] };
  }

  type Section = { key: string; label: string; lines: string[] };
  const sections: Section[] = [];
  let current: Section = { key: "preamble", label: "", lines: [] };
  sections.push(current);

  const labelRe = /^([A-Za-z][A-Za-z0-9 &/'-]{1,40}?):\s*(.*)$/;
  for (const line of text.split("\n")) {
    const md = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    const lm = !md ? line.match(labelRe) : null;
    const labelText = md ? md[2] : lm ? lm[1] : null;
    const inlineValue = md ? "" : lm ? (lm[2] || "").trim() : "";
    const key = labelText ? SECTION_ALIASES[normalizeLabel(labelText)] : undefined;
    const broadLabel = Boolean(labelText) && /^[A-Z]/.test(labelText!.trim()) && labelText!.trim().length >= 3;
    if (labelText && (key || broadLabel || md)) {
      const sectionKey = key || "unknown";
      if (sectionKey === "unknown") unmappedSections.push(labelText.trim());
      current = { key: sectionKey, label: labelText.trim(), lines: inlineValue ? [inlineValue] : [] };
      sections.push(current);
      continue;
    }
    current.lines.push(line);
  }

  const contentParts: string[] = [];
  const setScalar = (field: keyof ArticleImportFields, value: string, label: string) => {
    const cleaned = value.trim();
    if (!cleaned) return;
    (fields as unknown as Record<string, unknown>)[field] = cleaned;
    mapped.add(label);
  };

  for (const section of sections) {
    const body = section.lines.join("\n").trim();
    if (section.key === "preamble") {
      if (!body) continue;
      const lines = section.lines.map((l) => l.trim()).filter(Boolean);
      const first = lines[0] || "";
      const firstIsTitle = !fields.title && first.length >= 4 && first.length <= 120 && !/[.!?]\s/.test(first.slice(0, -1)) && lines.length > 1;
      if (firstIsTitle) {
        fields.title = first;
        mapped.add("title");
        const rest = lines.slice(1);
        if (rest.length) contentParts.push(blocksToHtml(rest));
      } else {
        warnings.push("Text before the first heading was added to the article body so nothing is lost.");
        contentParts.push(blocksToHtml(section.lines));
      }
      continue;
    }
    if (!body && section.key !== "unknown") continue;
    switch (section.key) {
      case "title":
        setScalar("title", section.lines.find((l) => l.trim()) || "", "title");
        break;
      case "slug":
        setScalar("slug", (section.lines.find((l) => l.trim()) || "").replace(/\s+/g, "-").toLowerCase(), "slug");
        break;
      case "excerpt":
        if (!fields.excerpt) setScalar("excerpt", body.replace(/\n+/g, " "), "excerpt");
        else setScalar("shortBrief", body.replace(/\n+/g, " "), "shortBrief");
        break;
      case "shortBrief":
        setScalar("shortBrief", body.replace(/\n+/g, " "), "shortBrief");
        break;
      case "content":
        mapped.add("content");
        contentParts.push(blocksToHtml(section.lines));
        break;
      case "background":
        setScalar("background", body, "background");
        break;
      case "whyItMatters":
        setScalar("whyItMatters", body, "whyItMatters");
        break;
      case "whatsNext":
        setScalar("whatsNext", body, "whatsNext");
        break;
      case "keyHighlights":
        fields.keyHighlights = section.lines.map(stripListMarker).filter(Boolean);
        if (fields.keyHighlights.length) mapped.add("keyHighlights");
        break;
      case "keyTakeaways":
        fields.keyTakeaways = section.lines.map(stripListMarker).filter(Boolean);
        if (fields.keyTakeaways.length) mapped.add("keyTakeaways");
        break;
      case "category":
        setScalar("categoryName", stripListMarker(section.lines.find((l) => l.trim()) || ""), "category");
        break;
      case "subcategory":
        setScalar("subcategoryName", stripListMarker(section.lines.find((l) => l.trim()) || ""), "subcategory");
        break;
      case "tags":
        fields.tags = body.split(/[,\n]/).map((t) => stripListMarker(t).trim()).filter(Boolean);
        if (fields.tags.length) mapped.add("tags");
        break;
      case "author":
        setScalar("authorName", stripListMarker(section.lines.find((l) => l.trim()) || ""), "author");
        break;
      case "seoTitle":
        setScalar("seoTitle", (section.lines.find((l) => l.trim()) || "").slice(0, 120), "seoTitle");
        break;
      case "seoDescription":
        setScalar("seoDescription", body.replace(/\n+/g, " ").slice(0, 320), "seoDescription");
        break;
      case "source": {
        const cleaned = section.lines.map((l) => stripListMarker(l).trim()).filter(Boolean).join("; ");
        setScalar("sourceAttribution", cleaned, "source");
        break;
      }
      case "faq": {
        const faqs: ImportedFaq[] = [];
        let pendingQ = "";
        const flushFaq = (answer: string) => {
          if (pendingQ.trim() && answer.trim()) faqs.push({ question: pendingQ.trim(), answer: answer.trim() });
          pendingQ = "";
        };
        for (const rawLine of section.lines) {
          const line = rawLine.trim();
          if (!line) continue;
          const qm = line.match(/^(?:q|question)\s*[:\-.)]?\s*(.*)$/i);
          const am = line.match(/^(?:a|answer)\s*[:\-.)]?\s*(.*)$/i);
          if (qm && qm[1].trim()) {
            pendingQ = qm[1].trim();
          } else if (am) {
            flushFaq(am[1]);
          } else if (!pendingQ && line.length <= 200 && line.endsWith("?")) {
            pendingQ = line;
          } else if (pendingQ) {
            flushFaq(line);
          }
        }
        fields.faqItems = faqs;
        if (faqs.length) mapped.add("faq");
        else warnings.push("FAQ section had no recognisable Q:/A: pairs — none were imported as FAQs.");
        break;
      }
      case "primaryImage": {
        const url = firstUrl(body) || section.lines.find((l) => l.trim())?.trim();
        if (url) setScalar("primaryImage", url, "primaryImage");
        break;
      }
      case "video": {
        const url = firstUrl(body) || section.lines.find((l) => l.trim())?.trim();
        if (url) setScalar("videoUrl", url, "videoUrl");
        break;
      }
      default: {
        warnings.push(`Unrecognised section "${section.label}" was preserved at the end of the article body.`);
        contentParts.push(`<h2>${escapeHtml(section.label)}</h2>`);
        contentParts.push(blocksToHtml(section.lines));
        break;
      }
    }
  }

  fields.contentHtml = contentParts.filter(Boolean).join("\n");
  if (fields.contentHtml) mapped.add("content");
  if (!fields.title) errors.push("No headline/title found — add a title in the Manual Editor before saving.");
  if (!fields.contentHtml.trim()) errors.push("No article body found — include a Content/Body section or plain paragraphs.");
  if (!fields.excerpt) warnings.push("No excerpt/summary found — the editor excerpt is required to save; add one in the Manual Editor.");
  if (unmappedSections.length) {
    warnings.push(`Unrecognised sections preserved in body: ${[...new Set(unmappedSections)].join(", ")}.`);
  }

  return {
    fields,
    mappedFields: [...mapped],
    unmappedSections: [...new Set(unmappedSections)],
    warnings,
    errors,
  };
}
