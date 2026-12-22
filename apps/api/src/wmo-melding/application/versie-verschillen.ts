import type { AuditRegel } from '../../audit/audittrail.js';
import { type Onderwerpinhoud, type Onderwerpverschil, verschillenPerOnderwerp } from '../domain/correctie.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import type { Letter } from '../domain/verslag.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import { magBehandelen, type Medewerker } from './poorten.js';
import type { Verslagtransacties } from './verslagopslag.js';

// R-017 [P]: wat er veranderde tussen een verstrekte versie en de versie ervoor (#273, B10: het lo-fi voorstel in het
// issue, akkoord van Matthijs op 2026-12-04; dreigingsmodel `verslag.md` T4). Alleen de consulent aan wie de melding
// is toegewezen, met doel `onderzoek`, zoals het verslag zelf (ADR-0020, ADR-0028). Hele onderwerpen: bij een
// onderwerp dat veranderde wat er stond en wat er kwam, bij een onderwerp dat gelijk bleef alleen de letter. De inhoud
// van een vervangen versie lezen is een raadpleging: elke keer één auditregel `raadplegen` op het verslag. Weigeren:
// geen toegang, geen verslag, versie 1 (die heeft geen vorige) of een versie die er niet is: 404 met een auditregel
// `raadplegen geweigerd`. Alleen lezen, dus geen lock op de melding (ADR-0033).

const DOEL: Doel = 'onderzoek';

/** Een onderwerp in de verschillen; `vorige` en `nieuwe` alleen bij `gewijzigd`. */
export type OnderwerpInDeVerschillen =
  | { readonly letter: Letter; readonly stand: 'ongewijzigd' }
  | {
      readonly letter: Letter;
      readonly stand: 'gewijzigd';
      readonly vorige: Onderwerpinhoud;
      readonly nieuwe: Onderwerpinhoud;
    };

export interface VerschillenTussenVersies {
  readonly verslag: string;
  readonly versie: number;
  readonly vorigeVersie: number;
  readonly onderwerpen: readonly OnderwerpInDeVerschillen[];
}

/** Vaste velden van het antwoord (ADR-0024 P6, aanvulling 2026-12-03); `velden-onderzoek.test.ts` bewaakt ze. */
export const VERSCHILLEN_VELDEN = {
  verschillen: ['verslag', 'versie', 'vorigeVersie', 'onderwerpen'],
  ongewijzigd: ['letter', 'stand'],
  gewijzigd: ['letter', 'stand', 'vorige', 'nieuwe'],
  inhoud: ['inhoud', 'nietVanToepassingReden', 'herkomst'],
} as const satisfies {
  readonly verschillen: readonly (keyof VerschillenTussenVersies)[];
  readonly ongewijzigd: readonly string[];
  readonly gewijzigd: readonly string[];
  readonly inhoud: readonly (keyof Onderwerpinhoud)[];
};

/** Alleen de vaste velden: wat de opslag nog meer meegeeft, komt niet in het antwoord. */
const alleenDeInhoud = (o: Onderwerpinhoud): Onderwerpinhoud => ({
  inhoud: o.inhoud,
  nietVanToepassingReden: o.nietVanToepassingReden,
  herkomst: o.herkomst,
});

const inHetAntwoord = (v: Onderwerpverschil): OnderwerpInDeVerschillen =>
  v.stand === 'ongewijzigd'
    ? { letter: v.letter, stand: 'ongewijzigd' }
    : { letter: v.letter, stand: 'gewijzigd', vorige: alleenDeInhoud(v.vorige), nieuwe: alleenDeInhoud(v.nieuwe) };

export class VersieVerschillenInzien {
  constructor(private readonly transacties: Verslagtransacties) {}

  async inzien(medewerker: Medewerker, melding: string, versie: number): Promise<VerschillenTussenVersies> {
    const regel = (handeling: string, objecttype: string, objectId: string): AuditRegel => ({
      actor: medewerker.id,
      actortype: 'medewerker',
      handeling,
      objecttype,
      objectId,
      doel: DOEL,
    });
    const uitkomst = await this.transacties.binnen(medewerker.gemeente, async (opslag) => {
      if (!magBehandelen(medewerker, await opslag.haalMelding(melding), DOEL)) {
        await opslag.schrijfAudit(regel('raadplegen geweigerd', 'melding', melding));
        return undefined;
      }
      const verslag = await opslag.verslagVan(melding);
      if (verslag === undefined) {
        await opslag.schrijfAudit(regel('raadplegen geweigerd', 'melding', melding));
        return undefined;
      }
      const versies = (await opslag.versies(verslag)).map((v) => v.versie);
      const vorigeVersie = versie - 1;
      if (versie < 2 || !versies.includes(versie) || !versies.includes(vorigeVersie)) {
        await opslag.schrijfAudit(regel('raadplegen geweigerd', 'verslag', verslag));
        return undefined;
      }
      const [vorige, nieuwe] = await Promise.all([
        opslag.onderwerpenVan(verslag, vorigeVersie),
        opslag.onderwerpenVan(verslag, versie),
      ]);
      await opslag.schrijfAudit(regel('raadplegen', 'verslag', verslag));
      return {
        verslag,
        versie,
        vorigeVersie,
        onderwerpen: verschillenPerOnderwerp(vorige, nieuwe).map(inHetAntwoord),
      };
    });
    if (uitkomst === undefined) throw new MeldingNietGevonden();
    return uitkomst;
  }
}
