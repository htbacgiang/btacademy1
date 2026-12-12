const INTERNAL_HOSTNAMES = new Set([
  "btacademy.com.vn",
  "www.btacademy.com.vn",
]);

// Domain đối tác/cùng hệ thống: link tới đây luôn là dofollow,
// kể cả trong bài cũ đã lưu kèm rel="nofollow".
const TRUSTED_EXTERNAL_HOSTNAMES = new Set([
  "dongphucunivi.com",
  "www.dongphucunivi.com",
]);

type EditorLinkAttributes = {
  href: string;
  target: string;
  rel: string | null;
};

const getHostname = (href: string): string | null => {
  try {
    const url = new URL(href.startsWith("//") ? `https:${href}` : href);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.hostname.toLowerCase();
  } catch {
    return null;
  }
};

export const isTrustedExternalHref = (href: string): boolean => {
  const hostname = getHostname(href.trim());
  return hostname !== null && TRUSTED_EXTERNAL_HOSTNAMES.has(hostname);
};

export const isInternalHref = (href: string): boolean => {
  const normalizedHref = href.trim();
  if (!normalizedHref) return false;

  if (
    normalizedHref.startsWith("/") &&
    !normalizedHref.startsWith("//")
  ) {
    return true;
  }

  if (
    normalizedHref.startsWith("#") ||
    normalizedHref.startsWith("?") ||
    normalizedHref.startsWith("./") ||
    normalizedHref.startsWith("../")
  ) {
    return true;
  }

  try {
    const url = new URL(
      normalizedHref.startsWith("//")
        ? `https:${normalizedHref}`
        : normalizedHref
    );

    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      INTERNAL_HOSTNAMES.has(url.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
};

export const removeNofollowFromRel = (rel?: string): string | undefined => {
  if (!rel) return undefined;

  const normalizedRel = rel
    .split(/\s+/)
    .filter(Boolean)
    .filter((value) => value.toLowerCase() !== "nofollow")
    .join(" ");

  return normalizedRel || undefined;
};

const normalizeInternalHref = (href: string): string => {
  try {
    const url = new URL(
      href.startsWith("//") ? `https:${href}` : href
    );
    if (!INTERNAL_HOSTNAMES.has(url.hostname.toLowerCase())) return href;
    url.protocol = "https:";
    url.hostname = "btacademy.com.vn";
    return url.toString();
  } catch {
    return href;
  }
};

const stripNofollow = (attributes: Record<string, string | undefined>) => {
  const rel = removeNofollowFromRel(attributes.rel);
  if (rel) {
    attributes.rel = rel;
  } else {
    delete attributes.rel;
  }
};

export const normalizeInternalLinkAttributes = (
  attributes?: Record<string, string | undefined>
): void => {
  if (!attributes?.href) return;

  if (isTrustedExternalHref(attributes.href)) {
    stripNofollow(attributes);
    return;
  }

  if (!isInternalHref(attributes.href)) return;

  // Normalize URL: http://www.btacademy.com.vn → https://btacademy.com.vn
  if (!attributes.href.startsWith("/") && !attributes.href.startsWith("#")) {
    attributes.href = normalizeInternalHref(attributes.href);
  }

  stripNofollow(attributes);
};

// Thuộc tính cho link tạo từ trình soạn thảo. Không tự gắn nofollow:
// muốn nofollow một link cụ thể thì thêm tay trong chế độ HTML.
export const getEditorLinkAttributes = (
  href: string,
  openInNewTab: boolean
): EditorLinkAttributes => {
  const normalizedHref = isInternalHref(href)
    ? (() => {
        const attrs: Record<string, string | undefined> = { href };
        normalizeInternalLinkAttributes(attrs);
        return attrs.href || href;
      })()
    : href;

  return {
    href: normalizedHref,
    target: openInNewTab ? "_blank" : "",
    rel: openInNewTab ? "noopener noreferrer" : null,
  };
};
