import { describe, expect, it } from 'bun:test';
import { OutputBudget, ServerOutputLimitError } from '../../src/dom/render/output-budget.dom';
import { escapeHTML, writeEscapedHTML } from '../../src/dom/render/escape.dom';

describe('SSR output budget', () => {
  it('accepts an exact byte boundary and rejects before accepting an oversized span', () => {
    const budget = new OutputBudget(4);
    expect(budget.reserveSpan('é')).toBe(2);
    expect(budget.reserveSpan('ab')).toBe(2);
    expect(() => budget.reserveSpan('x')).toThrow(ServerOutputLimitError);
    expect(() => new OutputBudget(0)).toThrow(RangeError);
    expect(() => new OutputBudget(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });

  it('keeps each request budget independent and resolves pending pairs at markup boundaries', () => {
    const first = new OutputBudget(4);
    const second = new OutputBudget(4);
    first.reserveSpan('ab');
    second.reserveSpan('🙂');
    expect(() => second.reserveSpan('x')).toThrow(ServerOutputLimitError);
    expect(first.reserveSpan('cd')).toBe(2);

    const markup = new OutputBudget(7);
    markup.reserveSpan('\ud83d');
    markup.reserveSpan('<');
    expect(markup.reserveSpan('\ude00')).toBe(3);
    expect(markup.finish()).toBe(0);
  });

  it('rolls back a candidate generation, including pending surrogate state, for retry', () => {
    const budget = new OutputBudget(4);
    budget.reserveSpan('a');
    const checkpoint = budget.checkpoint();
    budget.reserveSpan('\ud83d');
    expect(() => budget.reserveSpan('\ude00')).toThrow(ServerOutputLimitError);
    budget.rollback(checkpoint);
    expect(budget.reserveSpan('bc')).toBe(2);
    expect(budget.finish()).toBe(0);
  });

  it('counts ordered fragments like TextEncoder, including empty spans and split pairs', () => {
    const samples = [
      ['ASCII', '', ' text'],
      ['é', '漢字', '🙂'],
      ['left\ud83d', '', '\ude00right'],
      ['unpaired high\ud800', ' and low\udc00'],
      ['\ud800', '\ud800', '\udc00', '\udc00'],
    ];

    for (const parts of samples) {
      const expected = new TextEncoder().encode(parts.join('')).byteLength;
      const budget = new OutputBudget(expected);
      for (const part of parts) budget.reserveSpan(part);
      budget.finish();
      expect(() => {
        const tooSmall = new OutputBudget(expected - 1);
        for (const part of parts) tooSmall.reserveSpan(part);
        tooSmall.finish();
      }).toThrow(ServerOutputLimitError);
    }
  });

  it('keeps the public escaping output while emitting pre-allocation spans', () => {
    const input = `A&<\">'Z`;
    const spans: string[] = [];
    writeEscapedHTML(input, (span) => spans.push(span));
    expect(spans).toEqual(['A', '&amp;', '&lt;', '&quot;', '&gt;', '&#039;', 'Z']);
    expect(spans.join('')).toBe('A&amp;&lt;&quot;&gt;&#039;Z');
    expect(escapeHTML(input)).toBe(spans.join(''));

    const budget = new OutputBudget(5);
    expect(() => writeEscapedHTML('&&', (span) => {
      budget.reserveSpan(span);
      spans.push(span);
    })).toThrow(ServerOutputLimitError);
  });
});
