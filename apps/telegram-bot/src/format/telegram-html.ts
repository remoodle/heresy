function escapeHtml(value: string | number): string {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function escapeAttribute(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function bold(value: string | number): string {
  return `<b>${escapeHtml(value)}</b>`;
}

export function italic(value: string | number): string {
  return `<i>${escapeHtml(value)}</i>`;
}

export function code(value: string | number): string {
  return `<code>${escapeHtml(value)}</code>`;
}

export function link(href: string, label: string | number): string {
  return `<a href="${escapeAttribute(href)}">${escapeHtml(label)}</a>`;
}
