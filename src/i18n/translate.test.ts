import { describe, expect, it } from 'vitest';
import { EN } from './en.ts';
import { englishNumbers, Translator } from './translate.ts';

const t = new Translator(EN);

describe('Übersetzung zur Anzeigezeit', () => {
  it('übersetzt feste Texte', () => {
    expect(t.translate('Freies Spiel')).toBe('Free Play');
    expect(t.translate('  Zurück ')).toBe('  Back ');
  });

  it('setzt Werte in Vorlagen ein und übersetzt sie mit', () => {
    expect(t.translate('12 t Getreide für 340 Taler gekauft.')).toBe('Bought 12 t of grain for 340 Taler.');
    expect(t.translate('Die Anna ist in Oberau angekommen.')).toBe('Die Anna has arrived in Oberau.');
    expect(t.translate('Kein Holz mehr auf dem Markt.')).toBe('No more timber on the market.');
  });

  it('schreibt Zahlen englisch', () => {
    expect(englishNumbers('55.000 Taler, 0,8 m, 82 %')).toBe('55,000 Taler, 0.8 m, 82%');
    expect(t.translate('Vermögen 12.345 Taler')).toBe('Net worth 12,345 Taler');
  });

  it('lässt kurze Funktionswörter mitten im Satz in Ruhe', () => {
    expect(t.translate('an')).toBe('on');
    expect(t.translate('Oberau an der Mündung')).not.toContain(' on ');
  });

  it('lässt unbekannte Texte stehen', () => {
    expect(t.translate('Hinnerk Kranz')).toBe('Hinnerk Kranz');
  });

  it('hat in jedem Eintrag passende Platzhalter', () => {
    for (const [de, en] of EN) {
      const n = de.split('{}').length - 1;
      const used = [...en.matchAll(/\{(\d*)l?\}/g)].map((m) => m[1]);
      const explicit = used.filter((x) => x !== '').map(Number);
      if (explicit.length) expect(Math.max(...explicit)).toBeLessThan(n);
      else expect(used.length, de).toBe(n);
    }
  });
});
