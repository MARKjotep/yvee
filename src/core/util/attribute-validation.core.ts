/** Attribute definitions and CSS/code are application-authored; values may be untrusted. */
export function validateAttribute(name: string, value: unknown): void {
  if (!/^[A-Za-z_:][A-Za-z0-9:._-]*$/.test(name)) {
    throw new TypeError(`Invalid attribute name: ${name}`);
  }
  const key = name.toLowerCase();
  if (key.startsWith('on') || key === 'srcdoc') {
    throw new TypeError(`Executable attribute is not supported: ${name}`);
  }
  if (value === false || value == null) return;
  const text = String(value);
  if (key === 'srcset' || key === 'imagesrcset') {
    // Data URLs contain commas; keep this list contract deliberately limited.
    if (/data:/i.test(text)) throw new TypeError('Data URLs are not supported in srcset.');
    for (const candidate of text.split(',')) validateURL(candidate.trim().split(/\s+/)[0] ?? '', key);
  } else if (['href', 'src', 'action', 'formaction', 'poster', 'cite', 'background', 'xlink:href', 'data'].includes(key)) {
    validateURL(text, key);
  }
}

function validateURL(value: string, attribute: string) {
  const normalized = value.replace(/[\u0000-\u0020\u007f]/g, '');
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(normalized)?.[1]?.toLowerCase();
  if (!scheme || ['http', 'https'].includes(scheme)) return;
  if ((attribute === 'href' || attribute === 'xlink:href') && ['mailto', 'tel'].includes(scheme)) return;
  if (attribute === 'src' && /^data:image\/(?:png|gif|jpeg|webp|avif);base64,[a-z0-9+/=]*$/i.test(normalized)) return;
  throw new TypeError(`Unsupported URL scheme in ${attribute}: ${scheme}`);
}
