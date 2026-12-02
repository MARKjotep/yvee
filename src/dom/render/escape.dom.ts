const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#039;',
};

/** Write HTML-escaped spans without first allocating the expanded string. */
export function writeEscapedHTML(input: unknown, append: (span: string) => void): void {
  const value = String(input);
  let spanStart = 0;

  for (let index = 0; index < value.length; index++) {
    const escaped = ESCAPES[value[index]!];
    if (escaped === undefined) continue;
    if (spanStart < index) append(value.slice(spanStart, index));
    append(escaped);
    spanStart = index + 1;
  }

  if (spanStart < value.length) append(value.slice(spanStart));
}

/** Escapes a value for safe insertion into an HTML text node. */
export const escapeHTML = (input: unknown) => {
  const spans: string[] = [];
  writeEscapedHTML(input, (span) => spans.push(span));
  return spans.join('');
};
