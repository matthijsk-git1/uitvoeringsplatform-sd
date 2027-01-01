import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Medewerker } from '../../wmo-melding/application/poorten.js';
import { schoonZaaknummer, type Sluitinvoer, type Sluitreden, toetsSluiting } from '../../zaakeinde/domain/sluiten.js';
import type { Bekendmakingskanaal } from '../domain/beschikking.js';
import { bevestigSluiting } from '../domain/zaakeinde.js';
import { AanvraagGeweigerd } from './aanvraag-vastleggen.js';
import type { Beschikkingopslag, Beschikkingtransacties } from './beschikkingopslag.js';
import { StandVeranderd } from './dossier.js';
import { kanAanvragenOp, nietMeerTeBeëindigen, werkAanZaakeinde } from './werk-aan-zaakeinde.js';

// R-092 Een zaak sluiten zonder besluit, en heropenen (docs/context/wmo-aanvraag/regels.md; ADR-0055) [P]. Gesloten is afgeleid uit de laatste rij: de
// status van de melding blijft staan. Sluiten kan tot het besluit is vastgesteld, ook als het al is aangeboden. Bij `overleden` gaat er niets uit.

const SLUITEN = 'zaak sluiten';
export const HEROPENEN = 'zaak heropenen';

export interface Gesloten {
  readonly melding: string;
  readonly geslotenOp: string;
  readonly reden: Sluitreden;
  /** Hoe de cliënt het hoort: `portaal` is een bericht, `post` een brief die de consulent afdrukt. Null bij `overleden`: niemand krijgt iets. */
  readonly kanaal: Bekendmakingskanaal | null;
}

/** Vaste velden van de antwoorden; een test bewaakt ze. */
export const GESLOTEN_VELDEN = [
  'melding',
  'geslotenOp',
  'reden',
  'kanaal',
] as const satisfies readonly (keyof Gesloten)[];

export interface Heropend {
  readonly melding: string;
  readonly heropendOp: string;
}
export const HEROPEND_VELDEN = ['melding', 'heropendOp'] as const satisfies readonly (keyof Heropend)[];

/** De volgende rij bij de zaak; sluiten en heropenen wisselen elkaar af. */
export const volgendeSluithandeling = async (opslag: Pick<Beschikkingopslag, 'sluithandelingen'>, melding: string) =>
  (await opslag.sluithandelingen(melding)).length + 1;

export class ZaakSluiten {
  constructor(
    private readonly transacties: Beschikkingtransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een nieuw ID voor het bericht aan de cliënt. */
    private readonly nieuwId: () => string,
  ) {}

  /** 409 met de reden na het vaststellen of als de zaak al eindigde; 422 op de invoer. */
  sluit(medewerker: Medewerker, melding: string, invoer: Sluitinvoer): Promise<Gesloten> {
    const tijdstip = this.nu();
    const vandaag = dagInNederland(tijdstip);
    return werkAanZaakeinde<Gesloten>(
      this.transacties,
      medewerker,
      melding,
      SLUITEN,
      vandaag,
      async (opslag, stand) => {
        const vast = nietMeerTeBeëindigen(stand);
        if (vast !== undefined) return { weigering: vast };
        const meldingsdatum = kalenderdatum(stand.melding.meldingsdatum);
        const zaaknummer = schoonZaaknummer(invoer);
        const toets = toetsSluiting(invoer, {
          heeftAanvraag: stand.aanvraag !== undefined,
          ontvangenOp: meldingsdatum,
          laatsteVerslagOp: stand.laatsteVerslagOp,
          vandaag,
          andereZaakLooptDoor:
            invoer.reden === 'dubbel' &&
            zaaknummer !== '' &&
            (await opslag.zaakLooptDoor(zaaknummer, stand.cliënt, melding)),
        });
        if (!toets.geldig) return { weigering: new AanvraagGeweigerd(toets.fout) };
        const { sluiting } = toets;

        await opslag.voegSluithandelingToe(melding, {
          volgnummer: await volgendeSluithandeling(opslag, melding),
          handeling: 'gesloten',
          sluiting,
          door: medewerker.id,
          op: tijdstip,
        });
        const { reden, geslotenOp } = sluiting;
        if (reden === 'overleden') return { klaar: { melding, geslotenOp, reden, kanaal: null } };
        const kanaal = (await opslag.heeftInstemming(stand.cliënt)) ? 'portaal' : 'post';
        if (kanaal === 'portaal') {
          await opslag.voegAanvraagberichtToe({
            id: this.nieuwId(),
            persoon: stand.cliënt,
            melding,
            soort: 'zaak gesloten',
            inhoud: bevestigSluiting(sluiting, {
              dagtekening: vandaag,
              meldingsdatum,
              aanvraagdatum: stand.aanvraag?.aanvraagdatum ?? null,
              kanAanvragen: kanAanvragenOp(stand, vandaag),
            }),
            toegankelijkOp: tijdstip,
          });
        }
        return { klaar: { melding, geslotenOp, reden, kanaal } };
      },
    );
  }

  /** Altijd mogelijk bij een gesloten zaak; anders 409. De zaak staat weer waar ze stond, en de termijnen zijn niet opgeschoven. */
  heropen(medewerker: Medewerker, melding: string): Promise<Heropend> {
    const tijdstip = this.nu();
    const vandaag = dagInNederland(tijdstip);
    return werkAanZaakeinde(this.transacties, medewerker, melding, HEROPENEN, vandaag, async (opslag, stand) => {
      if (stand.einde?.soort !== 'gesloten') {
        return { weigering: new StandVeranderd(stand.einde === null ? 'zaak niet gesloten' : 'doorgestuurd') };
      }
      await opslag.voegSluithandelingToe(melding, {
        volgnummer: await volgendeSluithandeling(opslag, melding),
        handeling: 'heropend',
        bijAanvraag: false,
        door: medewerker.id,
        op: tijdstip,
      });
      return { klaar: { melding, heropendOp: vandaag } };
    });
  }
}
