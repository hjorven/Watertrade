/**
 * Übersetzung zur Anzeigezeit: Das Spiel erzeugt seine Texte weiter auf Deutsch (Spielstände,
 * Server und Tests bleiben unberührt). Erst beim Anzeigen wird jeder Text gegen ein Wörterbuch aus
 * deutschen Vorlagen geprüft. `{}` in einer Vorlage steht für einen beliebigen Wert (Zahl, Name),
 * der selbst wieder übersetzt wird; in der englischen Fassung steht `{}` der Reihe nach oder `{0}`, `{1}`.
 */

export type Entry = readonly [de: string, en: string];

interface Compiled {
  re: RegExp;
  en: string;
  /** längstes Wort der Vorlage, nur Texte mit diesem Wort kommen in Frage */
  anchor: string;
  size: number;
}

const LETTER = /[\p{L}\p{N}]/u;
const WORD = /[\p{L}]{2,}/gu;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Zahlen und Namen in der Mitte einer Vorlage: so kurz wie möglich */
const MID = '(.*?)';
/** am Anfang oder Ende: nicht über Satzzeichen hinweg, Tausenderpunkte und Kommas in Zahlen sind erlaubt */
const EDGE_CHAR = '(?:[^.!?;:·()\\n]|(?<=\\d)[.,](?=\\d))';
const LEAD = `((?:[^\\s.!?;:·()\\n]${EDGE_CHAR}*?)?)`;
const TAIL = `((?:${EDGE_CHAR}*[^\\s.!?;:·()\\n,])?)`;

function compile([de, en]: Entry): Compiled | null {
  const parts = de.split('{}');
  const literal = parts.join(' ');
  const words = literal.match(WORD);
  if (!words) return null;
  let src = '';
  parts.forEach((p, i) => {
    if (i > 0) src += i === 1 && parts[0] === '' ? LEAD : i === parts.length - 1 && p === '' ? TAIL : MID;
    src += escapeRe(p);
  });
  if (LETTER.test(de[0]!)) src = '(?<![\\p{L}\\p{N}])' + src;
  if (LETTER.test(de[de.length - 1]!)) src += '(?![\\p{L}\\p{N}])';
  const anchor = words.reduce((a, b) => (b.length > a.length ? b : a));
  return { re: new RegExp(src, 'gu'), en, anchor, size: literal.length };
}

/** Deutsche Zahlschreibweise (1.234,5) in englische (1,234.5) */
export function englishNumbers(text: string): string {
  return text
    .replace(/(?<![\d.,])\d{1,3}(?:\.\d{3})+(?:,\d+)?(?![\d.,]*\d)/g, (n) => n.replace(/\./g, '\u0000').replace(',', '.').replace(/\u0000/g, ','))
    .replace(/(?<![\d.,])(\d+),(\d+)(?![\d.,]*\d)/g, '$1.$2')
    .replace(/(\d) %/g, '$1%');
}

export class Translator {
  private readonly exact = new Map<string, string>();
  private readonly byAnchor = new Map<string, Compiled[]>();
  private readonly cache = new Map<string, string>();

  constructor(entries: readonly Entry[]) {
    for (const e of entries) {
      if (!e[0].includes('{}')) {
        if (!this.exact.has(e[0])) this.exact.set(e[0], e[1]);
      }
      // einzelne kleingeschriebene Wörter (an, aus, nach …) nur als ganzer Text, nie mitten im Satz
      if (/^[\p{Ll}-]+$/u.test(e[0])) continue;
      const c = compile(e);
      if (!c) continue;
      const list = this.byAnchor.get(c.anchor) ?? [];
      list.push(c);
      this.byAnchor.set(c.anchor, list);
    }
  }

  /** Text übersetzen; unbekannte Teile bleiben stehen, nur Zahlen werden englisch geschrieben */
  translate(text: string): string {
    if (!/[\p{L}\d]/u.test(text)) return text;
    const hit = this.cache.get(text);
    if (hit !== undefined) return hit;
    const out = this.run(text, 0);
    if (this.cache.size > 20000) this.cache.clear();
    this.cache.set(text, out);
    return out;
  }

  private run(text: string, depth: number): string {
    const trimmed = text.trim();
    const exact = this.exact.get(trimmed);
    if (exact !== undefined) return text.replace(trimmed, () => exact);
    const words = new Set(text.match(WORD) ?? []);
    const candidates: Compiled[] = [];
    for (const w of words) candidates.push(...(this.byAnchor.get(w) ?? []));
    if (!candidates.length || depth > 4) return englishNumbers(text);
    candidates.sort((a, b) => b.size - a.size);
    let segs: { t: string; done: boolean }[] = [{ t: text, done: false }];
    for (const c of candidates) {
      const next: typeof segs = [];
      for (const s of segs) {
        if (s.done) {
          next.push(s);
          continue;
        }
        let last = 0;
        c.re.lastIndex = 0;
        for (let m = c.re.exec(s.t); m; m = c.re.exec(s.t)) {
          if (m[0] === '') {
            c.re.lastIndex++;
            continue;
          }
          if (m.index > last) next.push({ t: s.t.slice(last, m.index), done: false });
          const args = m.slice(1).map((v) => this.run(v, depth + 1));
          let seq = 0;
          const en = c.en.replace(/\{(\d*)(l?)\}/g, (_, n: string, low: string) => {
            const v = args[n === '' ? seq++ : Number(n)] ?? '';
            return low ? v.charAt(0).toLowerCase() + v.slice(1) : v;
          });
          next.push({ t: en, done: true });
          last = m.index + m[0].length;
        }
        if (last < s.t.length) next.push({ t: last ? s.t.slice(last) : s.t, done: false });
      }
      segs = next;
    }
    return segs.map((s) => (s.done ? s.t : englishNumbers(s.t))).join('');
  }
}
