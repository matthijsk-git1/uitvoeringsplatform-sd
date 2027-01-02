import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MEDEWERKERSROLLEN } from '../../authenticatie/token-controle.js';
import { DOELEN, type Doel } from './doel.js';
import { DOELEN_PER_ROL, DoelNietToegestaan, eisDoel, ROLLEN, toetsDoel } from './rol-doel.js';

/**
 * De doelen per rol uit de lijst in R-005 (`- consulent: ...`), gesorteerd; de systeemactor heet in de code `systeem`,
 * de beheerrol `beheer`.
 */
function doelenPerRolUitRegels(): Record<string, string[]> {
  const tekst = readFileSync(new URL('../../../../../docs/context/wmo-melding/regels.md', import.meta.url), 'utf8');
  const r005 = /^## R-005 [\s\S]*?(?=^## )/m.exec(tekst)?.[0] ?? '';
  const lijst: Record<string, string[]> = {};
  for (const [, rol, rest] of r005.matchAll(
    /^ {4}- (consulent|teamleider|toetser|besluitvormer|jeugdconsulent|jeugdteamleider|jeugdbesluitvormer|inkomensconsulent|inkomensteamleider|inkomensbesluitvormer|uitkeringsadministrateur|inwoner|beheerder|goedkeurder|systeemactor|beheerrol): ([\s\S]*?)(?=\n {4}- |\n\n)/gm,
  )) {
    const code = { systeemactor: 'systeem', beheerrol: 'beheer' }[rol ?? ''] ?? rol ?? '';
    lijst[code] = [...(rest ?? '').matchAll(/`([^`]+)`/g)].map((m) => m[1] ?? '').sort();
  }
  return lijst;
}

describe('R-005 welk doel bij welke rol past (ADR-0024 P6, besluit Q1 en K1)', () => {
  it.each([
    ['consulent', 'onderzoek'],
    ['consulent', 'besluit voorbereiden'],
    ['consulent', 'persoon koppelen'],
    ['consulent', 'contact vastleggen'],
    ['consulent', 'melding ontvangen'],
    ['teamleider', 'termijnen bewaken'],
    ['teamleider', 'werk verdelen'],
    ['teamleider', 'bewaartermijn bewaken'],
    ['beheer', 'bewaartermijn bewaken'],
    ['inwoner', 'eigen zaak volgen'],
    ['inwoner', 'melden'],
    ['inwoner', 'eigen melding volgen'],
    ['inwoner', 'reageren op eigen zaak'],
    ['inwoner', 'persoonlijk plan indienen'],
    // ADR-0037 (besloten 2026-12-10), optie 6A; R-025, R-029 en R-030 in docs/context/wmo-aanvraag/regels.md.
    ['inwoner', 'aanvraag doen'],
    ['toetser', 'besluit toetsen'],
    ['besluitvormer', 'besluit nemen'],
    // Jeugd heeft eigen rollen met eigen doelen (ADR-0042, optie 2A en 3A; R-041 van jeugd).
    ['jeugdconsulent', 'jeugdhulp beoordelen'],
    ['jeugdteamleider', 'jeugd werk verdelen'],
    ['jeugdbesluitvormer', 'jeugdbesluit nemen'],
    // Inkomen ook, met een vierde rol voor het betalen (R-072 van inkomen; AUD-104).
    ['inkomensconsulent', 'bijstand beoordelen'],
    ['inkomensteamleider', 'inkomen werk verdelen'],
    // ADR-0041, aanvulling 2026-12-27 (R-073 van inkomen).
    ['inkomensteamleider', 'bewaartermijn inkomen bewaken'],
    ['beheer', 'bewaartermijn inkomen bewaken'],
    ['inkomensbesluitvormer', 'inkomensbesluit nemen'],
    ['uitkeringsadministrateur', 'bijstand betalen'],
    ['systeem', 'persoon koppelen'],
    ['systeem', 'werk verdelen'],
    ['systeem', 'kennisgeving sturen'],
    // ADR-0038, optie 1A: de toewijzing voor de aanbieder (R-031 in docs/context/wmo-aanvraag/regels.md).
    ['systeem', 'levering door aanbieder'],
    // ADR-0044, optie 2A: hetzelfde voor Jeugd, met een eigen doel (R-044 van jeugd).
    ['systeem', 'jeugdhulp laten leveren'],
    ['systeem', 'verzoek om jeugdhulp ontvangen'],
    // ADR-0048: bewaarde berekeningen narekenen, en verder niets van Inkomen (R-067 van inkomen).
    ['systeem', 'berekeningen narekenen'],
    // ADR-0049: het betaalproces biedt een vrijgegeven opdracht aan (R-069 van inkomen). Vrijgeven doet alleen de uitkeringsadministrateur.
    ['systeem', 'bijstand betalen'],
    ['beheerder', 'toegang inrichten'],
    // Kiezen welk team nieuwe zaken krijgt (R-023, AUD-017), en de inrichting bekijken (R-050, AUD-014).
    ['beheerder', 'inrichting beheren'],
    // Een voorstel van een beheerder beoordelen (R-079, ADR-0052).
    ['goedkeurder', 'inrichting goedkeuren'],
    ['beheer', 'toegang inrichten'],
    ['beheer', 'gegevens veiligstellen'],
    // ADR-0051: al het andere van de inrichting wijzigt alleen de beheerrol van de database.
    ['beheer', 'inrichting beheren'],
  ] as const)('%s mag %s', (rol, doel) => {
    expect(toetsDoel([rol], doel)).toEqual({ regel: 'R-005', toegestaan: true, rol });
  });

  it.each([
    ['teamleider', 'onderzoek'],
    ['teamleider', 'persoon koppelen'],
    ['consulent', 'termijnen bewaken'],
    ['consulent', 'werk verdelen'],
    ['consulent', 'bewaartermijn bewaken'],
    ['beheerder', 'bewaartermijn bewaken'],
    ['systeem', 'bewaartermijn bewaken'],
    ['inwoner', 'onderzoek'],
    ['consulent', 'reageren op eigen zaak'],
    ['inwoner', 'persoon koppelen'],
    ['systeem', 'onderzoek'],
    ['systeem', 'melden'],
    ['systeem', 'bijstand beoordelen'],
    ['inkomensconsulent', 'berekeningen narekenen'],
    ['beheer', 'berekeningen narekenen'],
    ['systeem', 'termijnen bewaken'],
    ['inwoner', 'kennisgeving sturen'],
    ['consulent', 'kennisgeving sturen'],
    // Beheer geeft geen toegang tot meldingen, en een medewerker richt geen toegang in (ADR-0035, BH2).
    ['beheerder', 'onderzoek'],
    ['beheerder', 'werk verdelen'],
    ['beheerder', 'termijnen bewaken'],
    ['beheerder', 'gegevens veiligstellen'],
    // Wie voorstelt keurt niet goed, en wie goedkeurt wijzigt niets (R-079).
    ['beheerder', 'inrichting goedkeuren'],
    ['goedkeurder', 'inrichting beheren'],
    ['goedkeurder', 'toegang inrichten'],
    ['goedkeurder', 'onderzoek'],
    ['beheer', 'inrichting goedkeuren'],
    ['teamleider', 'inrichting beheren'],
    ['systeem', 'inrichting beheren'],
    ['beheer', 'onderzoek'],
    ['beheer', 'werk verdelen'],
    ['teamleider', 'toegang inrichten'],
    ['consulent', 'toegang inrichten'],
    ['inwoner', 'toegang inrichten'],
    ['systeem', 'toegang inrichten'],
    ['systeem', 'gegevens veiligstellen'],
    // Toetsen en besluiten zijn eigen rollen (besluit 5 en 7): geen andere rol krijgt hun doel, en zij krijgen geen
    // doel van een ander. Wie voorbereidt, toetst of besluit daarmee niet.
    ['consulent', 'besluit toetsen'],
    ['consulent', 'besluit nemen'],
    ['teamleider', 'besluit toetsen'],
    ['teamleider', 'besluit nemen'],
    ['toetser', 'besluit nemen'],
    ['toetser', 'besluit voorbereiden'],
    ['toetser', 'onderzoek'],
    ['besluitvormer', 'besluit toetsen'],
    ['besluitvormer', 'besluit voorbereiden'],
    ['besluitvormer', 'onderzoek'],
    ['besluitvormer', 'werk verdelen'],
    ['beheerder', 'besluit nemen'],
    ['systeem', 'besluit nemen'],
    // Alleen de systeemactor verstrekt aan de aanbieder; geen medewerker en geen inwoner.
    ['consulent', 'levering door aanbieder'],
    ['besluitvormer', 'levering door aanbieder'],
    ['teamleider', 'levering door aanbieder'],
    ['inwoner', 'levering door aanbieder'],
    ['beheerder', 'levering door aanbieder'],
    ['consulent', 'aanvraag doen'],
    ['inwoner', 'besluit nemen'],
    ['jeugdconsulent', 'jeugd werk verdelen'],
    ['jeugdteamleider', 'jeugdhulp beoordelen'],
    ['jeugdbesluitvormer', 'jeugdhulp beoordelen'],
    ['jeugdconsulent', 'jeugdbesluit nemen'],
    ['besluitvormer', 'jeugdbesluit nemen'],
    ['inwoner', 'jeugdhulp beoordelen'],
    ['beheerder', 'jeugd werk verdelen'],
    ['jeugdconsulent', 'jeugdhulp aanvragen'],
    // Beoordelen, vaststellen en betalen zijn drie rollen (R-069 van inkomen), en geen rol van een ander domein krijgt een van deze doelen.
    ['inkomensconsulent', 'inkomensbesluit nemen'],
    ['inkomensconsulent', 'bijstand betalen'],
    ['inkomensteamleider', 'bijstand beoordelen'],
    // Wie de Wmo leidt, ziet niet dat er een dossier van Inkomen is, en andersom.
    ['teamleider', 'bewaartermijn inkomen bewaken'],
    ['inkomensteamleider', 'bewaartermijn bewaken'],
    ['inkomensconsulent', 'bewaartermijn inkomen bewaken'],
    ['inkomensbesluitvormer', 'bijstand beoordelen'],
    ['inkomensbesluitvormer', 'bijstand betalen'],
    ['uitkeringsadministrateur', 'bijstand beoordelen'],
    ['uitkeringsadministrateur', 'inkomensbesluit nemen'],
    ['consulent', 'bijstand beoordelen'],
    ['jeugdconsulent', 'bijstand beoordelen'],
    ['besluitvormer', 'inkomensbesluit nemen'],
    ['teamleider', 'inkomen werk verdelen'],
    ['beheerder', 'bijstand betalen'],
    ['inwoner', 'bijstand beoordelen'],
    ['inkomensconsulent', 'onderzoek'],
    ['inkomensconsulent', 'jeugdhulp beoordelen'],
  ] as const)('%s mag %s niet', (rol, doel) => {
    expect(toetsDoel([rol], doel)).toEqual({ regel: 'R-005', toegestaan: false, rol: null });
  });

  it('zonder rol, of met een onbekende rol: niets', () => {
    for (const { code } of DOELEN) {
      expect(toetsDoel([], code).toegestaan).toBe(false);
      expect(toetsDoel(['onbekend'], code).toegestaan).toBe(false);
    }
  });

  it('met meer rollen: toegestaan als een van de rollen het doel heeft', () => {
    expect(toetsDoel(['teamleider', 'consulent'], 'onderzoek')).toEqual({
      regel: 'R-005',
      toegestaan: true,
      rol: 'consulent',
    });
  });

  it('de lijst per rol in regels.md (R-005) is gelijk aan DOELEN_PER_ROL', () => {
    expect(doelenPerRolUitRegels()).toEqual(
      Object.fromEntries(ROLLEN.map((rol) => [rol, [...DOELEN_PER_ROL[rol]].sort()])),
    );
  });

  it('afstemmen met ander domein past nu bij geen rol; levering door aanbieder alleen bij de systeemactor', () => {
    const toegekend = new Set<Doel>(ROLLEN.flatMap((rol) => DOELEN_PER_ROL[rol]));
    expect(DOELEN.map((d) => d.code).filter((code) => !toegekend.has(code))).toEqual(['afstemmen met ander domein']);
    expect(ROLLEN.filter((rol) => toetsDoel([rol], 'levering door aanbieder').toegestaan)).toEqual(['systeem']);
  });

  it('met de rollen van Tara (teamleider, toetser en besluitvormer) geeft elk doel de rol waar het bij hoort', () => {
    const tara = ['teamleider', 'toetser', 'besluitvormer'];
    expect(toetsDoel(tara, 'termijnen bewaken').rol).toBe('teamleider');
    expect(toetsDoel(tara, 'besluit toetsen').rol).toBe('toetser');
    expect(toetsDoel(tara, 'besluit nemen').rol).toBe('besluitvormer');
    expect(toetsDoel(tara, 'besluit voorbereiden').toegestaan).toBe(false);
  });

  // R-041 van jeugd, V-J21: een rol van het ene domein geeft geen enkel doel van het andere, ook niet via een combinatie
  // van rollen (dreigingsmodel `jeugd.md` JG-E1).
  it('een rol van een medewerker heeft alleen doelen van het eigen domein of gedeelde', () => {
    const domeinVan = new Map<string, string | null>(DOELEN.map((d) => [d.code, d.domein]));
    for (const rol of MEDEWERKERSROLLEN) {
      const domein = rol.startsWith('jeugd')
        ? 'jeugd'
        : rol.startsWith('inkomen') || rol === 'uitkeringsadministrateur'
          ? 'inkomen'
          : 'wmo';
      const eigen = [domein, null];
      for (const doel of DOELEN_PER_ROL[rol]) expect(eigen, `${rol}: ${doel}`).toContain(domeinVan.get(doel));
    }
  });

  it('elk doel van een medewerker hoort bij precies één medewerkersrol (ADR-0036; ADR-0037, optie 6)', () => {
    const doelen = MEDEWERKERSROLLEN.flatMap((rol) => [...DOELEN_PER_ROL[rol]]);
    expect(new Set(doelen).size).toBe(doelen.length);
  });

  it('eisDoel: een toegestaan doel gaat door en geeft de rol', () => {
    expect(eisDoel({ id: 'verdelen', rollen: ['systeem'] }, 'werk verdelen')).toBe('systeem');
  });

  it('eisDoel: een doel dat bij geen van de rollen past, gooit met de actor, de rollen en het doel', () => {
    const eis = () => eisDoel({ id: 'kennisgever', rollen: ['systeem'] }, 'onderzoek');

    expect(eis).toThrow(DoelNietToegestaan);
    expect(eis).toThrow("De actor kennisgever (rollen: systeem) mag niet met het doel 'onderzoek' (R-005)");
    expect(() => eisDoel({ id: 'verdelen', rollen: [] }, 'werk verdelen')).toThrow(DoelNietToegestaan);
  });
});
