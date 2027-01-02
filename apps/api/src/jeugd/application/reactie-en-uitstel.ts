import {
  isReactieOpen,
  type Reactie,
  type Reactieverzoek,
  toetsReactie,
  toetsReactieverzoek,
} from '../../afwijzen/domain/reactieverzoek.js';
import { toetsUitstel, type Uitstelinvoer } from '../../afwijzen/domain/uitstel.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { binnenDeTabel } from '../../kalender/domain/feestdagen.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { leeftijdOp } from '../../kalender/domain/leeftijd.js';
import { naamVan } from '../../personen/domain/naam.js';
import { stilstandVan } from '../../afwijzen/domain/aanvulling.js';
import { geldendeAanvulling } from '../domain/aanvulvraag.js';
import { bepaalBeslistermijn } from '../domain/beslistermijn.js';
import { type Bekendmakingskanaal, kanaalVoor, redenVoorBevoegdheid } from '../domain/besluit.js';
import { type Jeugdreactievraag, JEUGDREACTIEVRAAG_VELDEN, stelJeugdreactievraagOp } from '../domain/reactievraag.js';
import { JEUGDBESLUIT, leesBesluit, redenNietMeerTeWijzigen, waaromVast } from './besluitstukken.js';
import { JeugdinvoerGeweigerd, JeugdstandPastNiet, werkAanAanvraagVanOuder } from './eigen-aanvraag.js';
import { gezagOnderSlot, type Toets, vraagGezag } from './gezag-vragen.js';
import type { Jeugdmedewerker } from './jeugdmedewerker.js';
import type { Jeugdwerktransacties, VastgelegdReactieverzoek } from './jeugdwerkopslag.js';
import { zaakdeelVan } from './jeugdzaken-behandelen.js';
import type { KinderenToetsen } from './kinderen-toetsen.js';

// R-094 Eerst laten reageren, en uitstel met instemming (docs/context/jeugd/regels.md; ADR-0055). De jeugdconsulent met de zaak vraagt de ouder die
// aanvroeg om een reactie voordat hij afwijst op gegevens die afwijken (B-007 art. 4:7), en legt vast wat de ouder zei. In de vraag staan gegevens
// over het kind. Daarom gaat er alleen iets uit als die ouder nu het gezag heeft (R-039), bij het vragen en bij elke keer dat de brief opengaat.
// [P] Vastleggen wat de ouder zei of waar hij mee instemde, vraagt dat niet: daarbij gaat er niets naar de ouder.
// Alles kan tot het besluit is vastgesteld. De audit noemt de handeling, nooit de inhoud.

const VRAGEN = 'reactie vragen';
const OPENEN = 'reactiebrief openen';
const VASTLEGGEN = 'reactie vastleggen';
const UITSTELLEN = 'uitstel vastleggen';

export interface ReactieGevraagd {
  readonly id: string;
  readonly uiterlijk: Kalenderdatum;
  /** `portaal` is een bericht, `post` een brief die de consulent afdrukt. */
  readonly kanaal: Bekendmakingskanaal;
}

export const REACTIE_GEVRAAGD_VELDEN = [
  'id',
  'uiterlijk',
  'kanaal',
] as const satisfies readonly (keyof ReactieGevraagd)[];

/** De vraag om af te drukken. Zonder adres, zoals de brief met een besluit (JG-I5). */
export interface Jeugdreactiebrief extends Jeugdreactievraag {
  readonly zaaknummer: string;
  /** De naam van de ouder die aanvroeg. */
  readonly aan: string;
}

export const JEUGDREACTIEBRIEF_VELDEN = [
  'zaaknummer',
  'aan',
  ...JEUGDREACTIEVRAAG_VELDEN,
] as const satisfies readonly (keyof Jeugdreactiebrief)[];

export interface ReactieVastgelegd {
  readonly id: string;
  readonly gereageerdOp: Kalenderdatum;
}

export const REACTIE_VASTGELEGD_VELDEN = ['id', 'gereageerdOp'] as const satisfies readonly (keyof ReactieVastgelegd)[];

export interface UitstelVastgelegd {
  readonly id: string;
  /** Het nieuwe einde van de beslistermijn (R-038); null als het niet te bepalen is (ADR-0015). */
  readonly uitersteDatum: Kalenderdatum | null;
}

export const UITSTEL_VASTGELEGD_VELDEN = [
  'id',
  'uitersteDatum',
] as const satisfies readonly (keyof UitstelVastgelegd)[];

export class ReactieEnUitstel {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    private readonly toets: Pick<KinderenToetsen, 'vanDeAanvrager'>,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Een willekeurig ID voor het bericht. */
    private readonly nieuwId: () => string,
  ) {}

  /** Alleen bij een afwijzing die steunt op gegevens die afwijken (422), en één vraag tegelijk (409). 422 op het gezag. */
  async vraagReactie(
    consulent: Jeugdmedewerker,
    id: string,
    invoer: { readonly afwijking?: string | undefined; readonly uiterlijk?: string | undefined },
  ): Promise<ReactieGevraagd> {
    const tijdstip = this.nu();
    const vandaag = kalenderdatum(dagInNederland(tijdstip));

    const kan: Toets<{ readonly verzoek: Reactieverzoek; readonly volgnummer: number }> = async (opslag, aanvraag) => {
      const { stukken, stand } = await leesBesluit(opslag, aanvraag, vandaag);
      const vast = redenNietMeerTeWijzigen(stand);
      if (vast !== null) return { weigering: new JeugdstandPastNiet(vast) };
      if (stand === 'wacht op vaststellen') return { weigering: new JeugdstandPastNiet('al aangeboden') };
      if (stukken.laatste?.inhoud.afwijzing?.steuntOpAfwijkendeGegevens !== true) {
        return { weigering: new JeugdinvoerGeweigerd('geen afwijzing op afwijkende gegevens') };
      }
      const vorige = (await opslag.reactieverzoeken(id)).at(-1);
      if (vorige !== undefined && isReactieOpen(vorige, vandaag)) {
        return { weigering: new JeugdstandPastNiet('reactie al gevraagd') };
      }
      const toets = toetsReactieverzoek(invoer, vandaag);
      return toets.geldig
        ? { klaar: { verzoek: toets.verzoek, volgnummer: (vorige?.volgnummer ?? 0) + 1 } }
        : { weigering: new JeugdinvoerGeweigerd(toets.fout) };
    };
    const wat = { handeling: VRAGEN, objecttype: JEUGDBESLUIT, tijdstip } as const;
    const aanvrager = await vraagGezag(this.transacties, this.toets, consulent, id, wat, kan);

    return werkAanAanvraagVanOuder(
      this.transacties,
      consulent,
      id,
      VRAGEN,
      async (opslag, aanvraag) => {
        const mag = await kan(opslag, aanvraag);
        if ('weigering' in mag) return mag;
        const reden = redenVoorBevoegdheid(await gezagOnderSlot(opslag, aanvraag, aanvrager));
        if (reden !== null) return { weigering: new JeugdinvoerGeweigerd(reden) };

        const { verzoek, volgnummer } = mag.klaar;
        // Wordt het kind twaalf terwijl de ouder kan reageren, dan kan hij het bericht niet meer openen (R-039).
        const geboren = (await opslag.wieIs(aanvraag.jeugdige))?.geboortedatum;
        const kanaal = kanaalVoor({
          instemming: aanvraag.instemmingPortaalOp !== null,
          leeftijd: geboren ? leeftijdOp(kalenderdatum(geboren), verzoek.uiterlijk) : null,
        });
        await opslag.voegReactieverzoekToe({
          ...verzoek,
          aanvraag: id,
          volgnummer,
          kanaal,
          actor: consulent.id,
          tijdstip,
        });
        if (kanaal === 'portaal') {
          await opslag.voegBerichtToe({
            id: this.nieuwId(),
            aanvraag: id,
            persoon: aanvraag.aanvrager,
            soort: 'reactie gevraagd',
            inhoud: stelJeugdreactievraagOp(verzoek, overAanvraag(await zaakdeelVan(opslag, aanvraag, vandaag))),
            toegankelijkOp: tijdstip,
          });
        }
        return { klaar: { id, uiterlijk: verzoek.uiterlijk, kanaal } };
      },
      JEUGDBESLUIT,
    );
  }

  /**
   * De brief met de laatste vraag, voor wie geen bericht in het portaal kreeg; zo vaak als nodig tot en met de laatste dag om te reageren. Daarna
   * heeft versturen geen zin meer: dan stelt de consulent een nieuwe vraag.
   */
  async openBrief(consulent: Jeugdmedewerker, id: string): Promise<Jeugdreactiebrief> {
    const tijdstip = this.nu();
    const vandaag = kalenderdatum(dagInNederland(tijdstip));
    const kan: Toets<VastgelegdReactieverzoek> = async (opslag) => {
      // De brief belooft dat de ouder nog kan reageren voordat er wordt besloten.
      const vast = await waaromVast(opslag, id);
      if (vast !== null) return { weigering: new JeugdstandPastNiet(vast) };
      const vraag = (await opslag.reactieverzoeken(id)).at(-1);
      if (vraag === undefined) return { weigering: new JeugdstandPastNiet('geen reactie gevraagd') };
      if (vraag.kanaal === 'portaal') return { weigering: new JeugdstandPastNiet('staat in het portaal') };
      if (vandaag > vraag.uiterlijk) return { weigering: new JeugdstandPastNiet('termijn om te reageren voorbij') };
      return { klaar: vraag };
    };
    const wat = { handeling: OPENEN, objecttype: JEUGDBESLUIT, tijdstip } as const;
    const aanvrager = await vraagGezag(this.transacties, this.toets, consulent, id, wat, kan);

    return werkAanAanvraagVanOuder(
      this.transacties,
      consulent,
      id,
      OPENEN,
      async (opslag, aanvraag) => {
        const mag = await kan(opslag, aanvraag);
        if ('weigering' in mag) return mag;
        const reden = redenVoorBevoegdheid(await gezagOnderSlot(opslag, aanvraag, aanvrager));
        if (reden !== null) return { weigering: new JeugdinvoerGeweigerd(reden) };
        const zaak = await zaakdeelVan(opslag, aanvraag, vandaag);
        return {
          klaar: {
            zaaknummer: aanvraag.zaaknummer,
            aan: naamVan(await opslag.wieIs(aanvraag.aanvrager)),
            ...stelJeugdreactievraagOp(mag.klaar, overAanvraag(zaak)),
          },
        };
      },
      JEUGDBESLUIT,
    );
  }

  /** Wat de ouder zei, één keer per vraag. Ook na de laatste dag, zolang er niet is besloten. */
  legReactieVast(
    consulent: Jeugdmedewerker,
    id: string,
    invoer: {
      /** Op welke vraag dit het antwoord is: 1 is de eerste. */
      readonly vraag: number;
      readonly dag?: string | undefined;
      readonly weg?: string | undefined;
      readonly inhoud?: string | undefined;
    },
  ): Promise<ReactieVastgelegd> {
    const tijdstip = this.nu();
    const vandaag = kalenderdatum(dagInNederland(tijdstip));
    return werkAanAanvraagVanOuder(
      this.transacties,
      consulent,
      id,
      VASTLEGGEN,
      async (opslag) => {
        const vast = await waaromVast(opslag, id);
        if (vast !== null) return { weigering: new JeugdstandPastNiet(vast) };
        const vraag = (await opslag.reactieverzoeken(id)).at(-1);
        if (vraag === undefined || vraag.reactie !== null) {
          return { weigering: new JeugdstandPastNiet('geen reactie verwacht') };
        }
        // Stelde een ander scherm intussen een nieuwe vraag, dan is dit daar het antwoord niet op.
        if (invoer.vraag !== vraag.volgnummer) {
          return { weigering: new JeugdstandPastNiet('er is een nieuwere vraag') };
        }
        const toets = toetsReactie(invoer, { gevraagdOp: vraag.gevraagdOp, vandaag });
        if (!toets.geldig) return { weigering: new JeugdinvoerGeweigerd(toets.fout) };
        const reactie: Reactie = toets.reactie;
        const bij = { aanvraag: id, volgnummer: vraag.volgnummer, actor: consulent.id, tijdstip };
        await opslag.voegReactieToe({ ...reactie, ...bij });
        return { klaar: { id, gereageerdOp: reactie.gereageerdOp } };
      },
      JEUGDBESLUIT,
    );
  }

  /** Voor elke aanvraag, ook als het een toekenning wordt. Buiten de feestdagentabel een fout, geen gok (ADR-0015). */
  legUitstelVast(consulent: Jeugdmedewerker, id: string, invoer: Uitstelinvoer): Promise<UitstelVastgelegd> {
    const tijdstip = this.nu();
    const vandaag = kalenderdatum(dagInNederland(tijdstip));
    return werkAanAanvraagVanOuder(this.transacties, consulent, id, UITSTELLEN, async (opslag, aanvraag) => {
      const vast = await waaromVast(opslag, id);
      if (vast !== null) return { weigering: new JeugdstandPastNiet(vast) };
      const { datumVanOntvangst, uitstel } = aanvraag;
      const aanvulling = geldendeAanvulling(aanvraag.aanvulling);
      const stilstand = aanvulling === undefined ? null : stilstandVan(aanvulling, vandaag);
      const toets = toetsUitstel(invoer, {
        aanvraagdatum: datumVanOntvangst,
        vandaag,
        einddatum: bepaalBeslistermijn(datumVanOntvangst, uitstel, stilstand).einddatum,
      });
      if (!toets.geldig) return { weigering: new JeugdinvoerGeweigerd(toets.fout) };
      const volgnummer = uitstel.length + 1;
      await opslag.voegUitstelToe({ ...toets.uitstel, aanvraag: id, volgnummer, actor: consulent.id, tijdstip });
      const uitersteDatum = binnenDeTabel(
        () => bepaalBeslistermijn(datumVanOntvangst, [...uitstel, toets.uitstel], stilstand).einddatum,
        () => null,
      );
      return { klaar: { id, uitersteDatum } };
    });
  }
}

/** De namen zoals ze in een vraag aan de ouder staan. */
export const overAanvraag = (zaak: Awaited<ReturnType<typeof zaakdeelVan>>) => ({
  aanvraagdatum: zaak.datumVanOntvangst,
  voorziening: zaak.voorziening,
  kind: zaak.kind.naam,
});
