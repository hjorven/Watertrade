/**
 * Sprache der Oberfläche: Englisch (Standard) oder Deutsch.
 * Die Spieltexte entstehen auf Deutsch; `installTranslator` übersetzt sie erst im DOM, also beim Anzeigen.
 * Spielstände, Server-Daten und lokale Schlüssel bleiben dadurch unverändert.
 */
import { EN } from './en.ts';
import { englishNumbers, Translator } from './translate.ts';

export type Lang = 'en' | 'de';

const KEY = 'watertrade.lang';
const ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'NOSCRIPT']);

let lang: Lang = readLang();
let translator: Translator | null = null;
const listeners = new Set<(l: Lang) => void>();

function readLang(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'de' || v === 'en') return v;
  } catch {
    // ohne Speicher gilt der Standard
  }
  return 'en';
}

export const getLang = (): Lang => lang;

/** Kurzer Text in beiden Sprachen, für Stellen mit Auszeichnungen mitten im Satz */
export const tx = (de: string, en: string): string => (lang === 'en' ? en : de);

/** Gebietsschema für Datum und Uhrzeit */
export const dateLocale = (): string => (lang === 'en' ? 'en-GB' : 'de-DE');

/** Deutschen Text in die gewählte Sprache bringen */
export function tr(text: string): string {
  if (lang === 'de') return text;
  translator ??= new Translator(EN);
  return translator.translate(text);
}

export { englishNumbers };

export function onLangChange(fn: (l: Lang) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Je Textknoten und Attribut: deutscher Quelltext und zuletzt geschriebene Fassung */
const textSrc = new WeakMap<Text, { src: string; out: string }>();
const attrSrc = new WeakMap<Element, Map<string, { src: string; out: string }>>();

function skipped(el: Element | null): boolean {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP.has(e.tagName)) return true;
    if (e.getAttribute('translate') === 'no') return true;
  }
  return false;
}

function doText(node: Text): void {
  const cur = node.data;
  let rec = textSrc.get(node);
  if (!rec || cur !== rec.out) {
    rec = { src: cur, out: cur };
    textSrc.set(node, rec);
  }
  if (skipped(node.parentElement)) return;
  const out = tr(rec.src);
  rec.out = out;
  if (out !== cur) node.data = out;
}

function doAttr(el: Element, name: string): void {
  const cur = el.getAttribute(name);
  if (cur === null) return;
  let map = attrSrc.get(el);
  if (!map) attrSrc.set(el, (map = new Map()));
  let rec = map.get(name);
  if (!rec || cur !== rec.out) {
    rec = { src: cur, out: cur };
    map.set(name, rec);
  }
  if (skipped(el)) return;
  const out = tr(rec.src);
  rec.out = out;
  if (out !== cur) el.setAttribute(name, out);
}

function walk(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) return doText(root as Text);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  if (SKIP.has(el.tagName)) return;
  for (const a of ATTRS) if (el.hasAttribute(a)) doAttr(el, a);
  const it = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = it.nextNode(); n; n = it.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) doText(n as Text);
    else for (const a of ATTRS) if ((n as Element).hasAttribute(a)) doAttr(n as Element, a);
  }
}

const DESCRIPTION = {
  en: 'Watertrade: a trading and building game in the browser. Run a trading house on a great river system.',
  de: 'Watertrade: Handels- und Aufbauspiel im Browser. Führe ein Handelshaus an einem großen Flusssystem.',
};

/** Sprache des Dokuments und Beschreibung für Suchmaschinen */
function applyDocument(): void {
  document.documentElement.lang = lang;
  document.querySelector('meta[name="description"]')?.setAttribute('content', DESCRIPTION[lang]);
}

let installed = false;

/** Übersetzt alles, was im Dokument erscheint, und hält es bei jeder Änderung aktuell */
export function installTranslator(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  applyDocument();
  const observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') doText(r.target as Text);
      else if (r.type === 'attributes') doAttr(r.target as Element, r.attributeName!);
      else r.addedNodes.forEach(walk);
    }
  });
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS,
  });
  walk(document.documentElement);
}

export function setLang(next: Lang): void {
  if (next === lang) return;
  lang = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Sprache gilt dann nur bis zum Neuladen
  }
  if (typeof document !== 'undefined') {
    applyDocument();
    if (installed) walk(document.documentElement);
  }
  listeners.forEach((fn) => fn(next));
}
