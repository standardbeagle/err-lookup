// Text only, never HTML: a pasted trace and the older dataset's records quote arbitrary code.
export function el(tag: string, props: { text?: string; class?: string; href?: string } = {}, ...children: (Node | string)[]): HTMLElement {
  const n = document.createElement(tag);
  if (props.text !== undefined) n.textContent = props.text;
  if (props.class) n.className = props.class;
  if (props.href) (n as HTMLAnchorElement).href = props.href;
  n.append(...children);
  return n;
}
export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return (await res.json()) as T;
}
