import type { Locator, Page } from 'playwright';
import type { Werkvoorraadregel } from '../../../dsl/poorten.ts';
import { idUitSpecificatie, isVanDitScenario } from '../../context.ts';
import { kalenderdatum } from '../datum.ts';
import { idsBijNummers } from './browser.ts';

// De lijst van een werkvoorraad van de Wmo, van de consulent en van de teamleider: vijftien regels per pagina, met één
// knop voor de uitleg bij alle termijnen (AUD-063).

// Met een aanvraag loopt de beslistermijn (R-027): de badge begint dan met "beslistermijn: ".
const TERMIJNSTATUS = /^(beslistermijn: )?(ruim|let op|vandaag|verstreken|staat stil)\b/;
/** `nog niet bekend` zolang de gemeente op een aanvulling wacht (R-090). */
const ZONDER_EINDDATUM = new Set(['onbekend', 'Geen termijn', 'nog niet bekend']);

/** Bladert verder; geeft false als dit de laatste pagina is. */
export async function volgendePagina(pagina: Page): Promise<boolean> {
  const volgende = pagina.getByRole('button', { name: 'Volgende', exact: true });
  if (!(await volgende.isVisible()) || !(await volgende.isEnabled())) return false;
  await volgende.click();
  return true;
}

/** De regels van dit scenario, van elke pagina. Er staan ook meldingen van eerdere scenario's en van de demo. */
export async function leesLijst(pagina: Page, tabel: Locator): Promise<readonly Werkvoorraadregel[]> {
  await pagina.getByRole('button', { name: 'Toon uitleg bij de termijnen' }).click();
  // De kolommen op hun kop, niet op hun plek.
  const koppen = (await tabel.getByRole('columnheader').allInnerTexts()).map((k) => k.trim());
  const kolom = (kop: string): number => {
    const index = koppen.indexOf(kop);
    if (index < 0) throw new Error(`De lijst heeft geen kolom ${kop}`);
    return index;
  };
  const [nummer, einde, termijn, wachtOp] = ['Melding', 'Einde termijn', 'Termijn', 'Wacht op'].map(kolom) as [
    number,
    number,
    number,
    number,
  ];

  const regels: Werkvoorraadregel[] = [];
  do {
    const cellen = (await tabel.getByRole('cell').allInnerTexts()).map((c) => c.trim());
    // Bij een teamleider staat het team onder het nummer.
    const nummerIn = (cel: string | undefined): string => cel?.split('\n')[0]?.trim() ?? '';
    const ids = await idsBijNummers(pagina, cellen.filter((_, i) => i % koppen.length === nummer).map(nummerIn));
    for (let start = 0; start < cellen.length; start += koppen.length) {
      const rij = cellen.slice(start, start + koppen.length);
      const melding = ids.get(nummerIn(rij[nummer])) ?? '';
      if (!isVanDitScenario(melding)) continue;
      const uitleg = rij[termijn] ?? '';
      regels.push({
        melding: idUitSpecificatie(melding),
        termijnstatus: TERMIJNSTATUS.exec(uitleg)?.[2] ?? null,
        uitleg,
        einddatum: ZONDER_EINDDATUM.has(rij[einde] ?? '') ? null : kalenderdatum(rij[einde] ?? ''),
        termijn: TERMIJNSTATUS.exec(uitleg)?.[1] ? 'beslistermijn' : null,
        // De eigen lijst zegt "jou" waar de API de consulent bedoelt.
        wachtOp: rij[wachtOp] === 'jou' ? 'consulent' : (rij[wachtOp] ?? ''),
        tekst: rij.join('\n'),
      });
    }
  } while (await volgendePagina(pagina));
  return regels;
}
