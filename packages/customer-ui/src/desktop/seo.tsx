import { createContext, createEffect, createMemo, useContext, type ParentProps } from "solid-js";
import { isServer } from "solid-js/web";

export interface SeoMetadata {
  title: string;
  description: string;
  canonicalPath: string;
  image?: string;
  ogType?: "website" | "product";
  jsonLd?: Record<string, unknown>;
}

export interface SeoCollector {
  current: SeoMetadata | null;
  siteOrigin: string;
}

interface SeoContextValue {
  report: (meta: SeoMetadata) => void;
  siteOrigin: string;
}

const SeoContext = createContext<SeoContextValue>({
  report: () => {},
  siteOrigin: "",
});

export interface SeoProviderProps extends ParentProps {
  collector?: SeoCollector;
  siteOrigin?: string;
}

/** Provides SSR and client-side SEO metadata collection across customer routes. */
export function SeoProvider(props: SeoProviderProps) {
  const siteOrigin = () => props.collector?.siteOrigin ?? props.siteOrigin ?? "";

  const value: SeoContextValue = {
    report: (meta) => {
      if (props.collector) {
        props.collector.current = meta;
      }
    },
    get siteOrigin() {
      return siteOrigin();
    },
  };

  return <SeoContext.Provider value={value}>{props.children}</SeoContext.Provider>;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function resolveCanonicalUrl(origin: string, path: string): string {
  if (!origin) return path;
  const normalizedOrigin = origin.replace(/\/+$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${normalizedOrigin}${normalizedPath}`;
}

function resolveAbsoluteImageUrl(origin: string, image?: string): string | undefined {
  if (!image) return undefined;
  if (image.startsWith("http://") || image.startsWith("https://")) return image;
  if (!origin) return image;
  const normalizedOrigin = origin.replace(/\/+$/, "");
  return `${normalizedOrigin}${image.startsWith("/") ? image : `/${image}`}`;
}

/** Renders SSR HTML `<head>` tags for title, meta description, Open Graph, canonical URL, and JSON-LD. */
export function renderSeoHeadTags(meta: SeoMetadata, siteOrigin = ""): string {
  const canonicalUrl = resolveCanonicalUrl(siteOrigin, meta.canonicalPath);
  const imageUrl = resolveAbsoluteImageUrl(siteOrigin, meta.image);
  const tags: string[] = [
    `<title>${escapeHtmlAttr(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta property="og:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta property="og:type" content="${escapeHtmlAttr(meta.ogType ?? "website")}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`,
    `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`,
  ];

  if (imageUrl) {
    tags.push(`<meta property="og:image" content="${escapeHtmlAttr(imageUrl)}" />`);
  }

  if (meta.jsonLd) {
    const safeJson = JSON.stringify(meta.jsonLd).replace(/</g, "\\u003c");
    tags.push(`<script id="seo-jsonld" type="application/ld+json">${safeJson}</script>`);
  }

  return tags.join("\n    ");
}

function upsertMetaTag(attrName: "name" | "property", attrValue: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonicalLink(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

function upsertJsonLdScript(jsonLd?: Record<string, unknown>) {
  const existing = document.head.querySelector<HTMLScriptElement>('script#seo-jsonld[type="application/ld+json"]');
  if (!jsonLd) {
    existing?.remove();
    return;
  }
  const el = existing ?? document.createElement("script");
  el.id = "seo-jsonld";
  el.type = "application/ld+json";
  el.textContent = JSON.stringify(jsonLd);
  if (!existing) {
    document.head.appendChild(el);
  }
}

/** Declares per-page SEO metadata for both SSR head injection and client-side route transitions. */
export function SeoHead(props: SeoMetadata) {
  const ctx = useContext(SeoContext);

  const meta = createMemo<SeoMetadata>(() => ({
    title: props.title,
    description: props.description,
    canonicalPath: props.canonicalPath,
    image: props.image,
    ogType: props.ogType,
    jsonLd: props.jsonLd,
  }));

  createEffect(() => {
    const current = meta();
    if (isServer || typeof document === "undefined") return;
    const origin = ctx.siteOrigin || window.location.origin;
    const canonicalUrl = resolveCanonicalUrl(origin, current.canonicalPath);
    const imageUrl = resolveAbsoluteImageUrl(origin, current.image);

    document.title = current.title;
    upsertMetaTag("name", "description", current.description);
    upsertMetaTag("property", "og:title", current.title);
    upsertMetaTag("property", "og:description", current.description);
    upsertMetaTag("property", "og:type", current.ogType ?? "website");
    upsertMetaTag("property", "og:url", canonicalUrl);
    if (imageUrl) {
      upsertMetaTag("property", "og:image", imageUrl);
    }
    upsertCanonicalLink(canonicalUrl);
    upsertJsonLdScript(current.jsonLd);
  });

  return (
    <>
      {(() => {
        if (isServer) {
          ctx.report(meta());
        }
        return null;
      })()}
    </>
  );
}
