// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as besluit from './bff/besluit';
import { meldingSchema } from './bff/melding';
import { mijnTakenSchema } from './bff/taken';
import { conceptVeranderdSchema } from './bff/verslag';
import { taaksoortSchema } from './bff/werkvoorraad';

// Vaste waarden van de Wmo die dubbel in de werkplek staan (ADR-0028, aanvulling 2026-12-03; #349, #392). Kent de werkplek een taaksoort niet, dan valt de
// hele lijst Mijn taken weg; heet `concept veranderd` in de API anders, dan zegt het scherm dat het verslag al gedeeld is terwijl er niets gebeurde. Als
// tekst gelezen, niet geïmporteerd: de werkplek hangt niet aan de code van de API.
const api = (pad: string) => readFileSync(new URL(`../../api/src/${pad}.ts`, import.meta.url), 'utf8');
const waarden = (tekst: string | undefined) => [...(tekst ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1] ?? '');

describe('de vaste waarden van de Wmo in de werkplek zijn die van de API', () => {
  it('de reden van een 409 als het concept intussen is opgeslagen (R-014, R-017)', () => {
    const { value } = conceptVeranderdSchema.shape.reden;

    expect(api('wmo-melding/application/concept-veranderd')).toContain(`readonly reden = '${value}';`);
    // De schermen van het besluit herkennen dezelfde reden, bij de Wmo en bij Jeugd.
    const standen = /class StandVeranderd [\s\S]*?\n {2}\) \{/.exec(api('wmo-aanvraag/application/dossier'))?.[0];
    expect(waarden(standen)).toContain(value);
    expect(api('jeugd/application/jeugdbesluiten')).toContain(`'${value}'`);
  });

  it('de soorten taken (ADR-0029)', () => {
    const bron = api('wmo-melding/domain/taak');
    const opgeslagen = waarden(/export const TAAKSOORTEN = \[([^\]]*)\]/.exec(bron)?.[1]);
    const afgeleid = waarden(/export type Taaksoort =([^;]*);/.exec(bron)?.[1]);

    expect(opgeslagen).toHaveLength(4);
    expect(afgeleid).toHaveLength(3);
    expect(taaksoortSchema.options).toEqual([...opgeslagen, ...afgeleid]);
  });

  it('waarom een taak retourbericht ontstond, in Mijn taken en bij de melding (R-032)', () => {
    const aanleidingen = waarden(
      /export const AANLEIDINGEN_RETOURTAAK = \[([^\]]*)\]/.exec(api('wmo-melding/domain/taak'))?.[1],
    );
    const taken = [mijnTakenSchema.shape.taken.element, meldingSchema.shape.taken.element];

    expect(aanleidingen).toHaveLength(3);
    for (const taak of taken)
      expect(taak.shape.retourbericht.unwrap().unwrap().shape.aanleiding.options).toEqual(aanleidingen);
  });

  it('de uitkomsten, de gronden van een afwijzing en hoe een reactie of instemming binnenkwam (R-088, R-089)', () => {
    const lijst = (bestand: string, naam: string) =>
      waarden(new RegExp(`export const ${naam} = \\[([^\\]]*)\\]`).exec(api(`afwijzen/domain/${bestand}`))?.[1]);

    expect(besluit.UITKOMSTEN).toEqual(lijst('gronden', 'UITKOMSTEN'));
    expect(besluit.AFWIJZINGSGRONDEN).toEqual(lijst('gronden', 'AFWIJZINGSGRONDEN'));
    expect(besluit.REACTIEWEGEN).toEqual(lijst('reactieverzoek', 'REACTIEWEGEN'));
    expect(besluit.AANVULSTANDEN).toEqual(
      waarden(/export type Aanvulstand =([^;]*);/.exec(api('afwijzen/domain/aanvulling'))?.[1]),
    );
    expect(besluit.UITSTELWEGEN).toEqual(lijst('uitstel', 'UITSTELWEGEN'));
  });
});
