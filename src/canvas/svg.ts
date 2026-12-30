/**
 * Skia's SVG module sizes an icon by its root's width and height when it
 * has them; drop them so the icon fills the element's box via its viewBox.
 */
export function fitSvg(markup: string): string {
  const open = /<svg\b[^>]*>/i.exec(markup);
  if (!open) return markup;
  let tag = open[0];
  const width = /\swidth\s*=\s*["']([\d.]+)(?:px)?["']/i.exec(tag)?.[1];
  const height = /\sheight\s*=\s*["']([\d.]+)(?:px)?["']/i.exec(tag)?.[1];
  if (!/\sviewBox\s*=/i.test(tag) && width && height) {
    tag = tag.replace(/^<svg\b/i, `<svg viewBox="0 0 ${width} ${height}"`);
  }
  tag = tag
    .replace(/\swidth\s*=\s*["'][^"']*["']/i, "")
    .replace(/\sheight\s*=\s*["'][^"']*["']/i, "");
  return markup.replace(open[0], tag);
}
