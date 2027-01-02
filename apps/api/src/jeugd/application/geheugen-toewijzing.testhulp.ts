import type { Toewijzingsbericht } from '../../berichtenverkeer/domain/toewijzingsbericht.js';
import type {
  BerichtInWachtrij,
  NieuwRetourbericht,
  NieuwePoging,
  Verzendtransacties,
} from '../../berichtenverkeer/application/verzendproces.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Brp, BrpPersoon } from '../../personen/application/brp.js';
import { parseBsn } from '../../personen/domain/koppelen.js';
import { TESTBSN_A, TESTBSN_B } from '../../testhulp/bsn.testhulp.js';
import type { Aanbiedertoewijzing, Jeugdproduct, Toewijzingstaak } from '../domain/aanbiedertoewijzing.js';
import type {
  Aanbiedertoewijzingsopslag,
  NieuwUitgaandBericht,
  Toewijzingsberichtrij,
} from './aanbiedertoewijzingsopslag.js';
import type { GeheugenJeugdwerk } from './geheugen-jeugdwerk.testhulp.js';
import type { Jeugdverzendopslag } from './jeugdverzender.js';
import { Toewijzingsberichten } from './toewijzingsberichten.js';

/** De toewijzing aan de aanbieder en de uitgaande wachtrij in het geheugen, voor één gemeente. */
export class Geheugentoewijzingen {
  gemeentecode: string | null = '0518';
  producten: readonly Jeugdproduct[] = [
    { aanbieder: 'aanbieder-a', agbCode: '00000001', categorie: '45', code: 'VJ45' },
  ];
  bsn: Record<string, string> = { 'p-kind': TESTBSN_B, 'p-ouder': TESTBSN_A };
  toewijzingen: Aanbiedertoewijzing[] = [];
  berichten: NieuwUitgaandBericht[] = [];
  pogingen: NieuwePoging[] = [];
  retouren: NieuwRetourbericht[] = [];
  /** De berichten die de consulent introk. */
  ingetrokken: string[] = [];
  taken: (Toewijzingstaak & { readonly toewijzing: string })[] = [];
  /** Zoals een reeks in de database: gaat nooit terug, ook niet als de transactie mislukt. */
  nummer = 0;
  identificatie = 40;

  kopie(): () => void {
    const { toewijzingen, berichten, pogingen, retouren, ingetrokken, taken } = this;
    const oud = {
      toewijzingen: [...toewijzingen],
      berichten: [...berichten],
      pogingen: [...pogingen],
      retouren: [...retouren],
      ingetrokken: [...ingetrokken],
      taken: [...taken],
    };
    return () => void Object.assign(this, oud);
  }

  verloop(toewijzing: string): Toewijzingsberichtrij[] {
    return this.berichten
      .filter((b) => b.toewijzing === toewijzing)
      .map(({ id, aanleiding, gemaaktOp }) => {
        const pogingen = this.pogingen.filter((p) => p.bericht === id);
        const retour = this.retouren.find((r) => r.bericht === id);
        return {
          id,
          aanleiding,
          gemaaktOp,
          aangenomen: pogingen.some((p) => p.uitkomst === 'aangenomen'),
          laatstePogingOp: pogingen.at(-1)?.tijdstip ?? null,
          uitkomstOnbekendOp: pogingen.findLast((p) => p.uitkomst === 'onbekend')?.tijdstip ?? null,
          ingetrokken: this.ingetrokken.includes(id),
          retour: retour
            ? { uitkomst: retour.uitkomst, codes: retour.retourcodes, ontvangenOp: retour.ontvangenOp }
            : null,
        };
      });
  }

  voegTaakToe(taak: Omit<Toewijzingstaak, 'id'> & { readonly toewijzing: string }): void {
    this.taken.push({ ...taak, id: `taak-${this.taken.length + 1}` });
  }

  /** `eis` faalt als de aanvraag niet vergrendeld is (LES-0015); het slot op een bericht houdt `GeheugenJeugdwerk` bij. */
  opslag(eis: (aanvraag: string) => void): Omit<Aanbiedertoewijzingsopslag, 'vergrendelUitgaandBericht'> {
    const eisBij = (toewijzing: string) => eis(this.toewijzingen.find((t) => t.id === toewijzing)?.aanvraag ?? '');
    return {
      gemeentecode: async () => this.gemeentecode,
      jeugdproduct: async (_, aanbieder) => {
        const product = this.producten.find((p) => p.aanbieder === aanbieder);
        return product && { ...product, eersteDag: null, laatsteDag: null };
      },
      agbCodeVan: async (aanbieder) => this.producten.find((p) => p.aanbieder === aanbieder)?.agbCode,
      bsnVan: async (persoon) => this.bsn[persoon] ?? null,
      volgendToewijzingsnummer: async () => (this.nummer += 1),
      volgendeBerichtidentificatie: async () => String((this.identificatie += 1)),
      aanbiedertoewijzing: async (aanvraag) => {
        const toewijzing = this.toewijzingen.find((t) => t.aanvraag === aanvraag);
        return (
          toewijzing && {
            toewijzing,
            naamAanbieder: 'Aanbieder A (synthetisch)',
            berichten: this.verloop(toewijzing.id),
            taken: this.taken.filter((t) => t.toewijzing === toewijzing.id),
          }
        );
      },
      voegAanbiedertoewijzingToe: async (toewijzing) => {
        eis(toewijzing.aanvraag);
        this.toewijzingen.push(toewijzing);
      },
      voegUitgaandBerichtToe: async (bericht) => {
        eisBij(bericht.toewijzing);
        this.berichten.push(bericht);
      },
      voegToewijzingstaakToe: async (taak) => {
        eisBij(taak.toewijzing);
        this.voegTaakToe(taak);
      },
    };
  }
}

/** De wachtrij van Jeugd voor de verzender, op dezelfde gegevens als de besluitroute. */
export class GeheugenJeugdwachtrij implements Verzendtransacties<Jeugdverzendopslag> {
  geblokkeerd = false;

  constructor(private readonly werk: GeheugenJeugdwerk) {}

  async teVersturen(): Promise<string[]> {
    const { berichten, ingetrokken, pogingen } = this.werk.aanbieder;
    return berichten
      .map((b) => b.id)
      .filter(
        (id) => !ingetrokken.includes(id) && !pogingen.some((p) => p.bericht === id && p.uitkomst === 'aangenomen'),
      );
  }

  async wachtendOpRetour(): Promise<string[]> {
    const { pogingen, retouren } = this.werk.aanbieder;
    return pogingen
      .filter((p) => p.uitkomst === 'aangenomen' && !retouren.some((r) => r.bericht === p.bericht))
      .map((p) => p.bericht);
  }

  async metSlot<T>(gemeente: GemeenteId, id: string, werk: (opslag: Jeugdverzendopslag) => Promise<T>): Promise<T> {
    const { aanbieder } = this.werk;
    const bericht = aanbieder.berichten.find((b) => b.id === id);
    const toewijzing = aanbieder.toewijzingen.find((t) => t.id === bericht?.toewijzing);
    if (bericht === undefined || toewijzing === undefined) throw new Error('onbekend bericht in de test');
    return werk({
      bericht: async (): Promise<BerichtInWachtrij | undefined> =>
        aanbieder.ingetrokken.includes(id) ? undefined : bericht,
      // Zoals de view van migratie 0055: na de aanname leest de verzender de inhoud niet meer.
      inhoud: async () =>
        aanbieder.pogingen.some((p) => p.bericht === id && p.uitkomst === 'aangenomen') ? undefined : bericht.inhoud,
      pogingen: async () => aanbieder.pogingen.filter((p) => p.bericht === id),
      heeftRetourbericht: async () => aanbieder.retouren.some((r) => r.bericht === id),
      teToetsen: async () => ({
        aanvraag: toewijzing.aanvraag,
        ouder: 'p-ouder',
        bsnOuder: parseBsn(aanbieder.bsn['p-ouder'] ?? ''),
        jeugdige: 'p-kind',
        bsnJeugdige: parseBsn(aanbieder.bsn['p-kind'] ?? ''),
        geblokkeerd: this.geblokkeerd,
      }),
      verloopVan: async () => {
        const verloop = aanbieder.verloop(toewijzing.id).find((b) => b.id === id);
        if (verloop === undefined) throw new Error('onbekend bericht in de test');
        return { bericht: verloop, taken: aanbieder.taken.filter((t) => t.bericht === id) };
      },
      voegToewijzingstaakToe: async (taak) => {
        await aanbieder.voegTaakToe({ ...taak, toewijzing: toewijzing.id });
        return true;
      },
      voegVaststellingToe: async (v) => void this.werk.vaststellingen.push(v),
      voegPogingToe: async (poging) => void aanbieder.pogingen.push(poging),
      legUitkomstVast: async (_, volgnummer, uitkomst) => {
        const plek = aanbieder.pogingen.findIndex((p) => p.bericht === id && p.volgnummer === volgnummer);
        const poging = aanbieder.pogingen[plek];
        if (poging?.uitkomst !== 'onbekend') throw new Error('geen poging zonder uitkomst');
        aanbieder.pogingen[plek] = { ...poging, uitkomst };
      },
      voegRetourberichtToe: async (retour) => void aanbieder.retouren.push(retour),
      schrijfAudit: async (regel) => void this.werk.schrijfAudit(gemeente, regel),
    });
  }
}

/** Een BRP met het kind en de ouder op één adres. */
export const gezin = (): { kind: BrpPersoon; ouder: BrpPersoon } => {
  const adres = {
    straat: 'Dorpsstraat',
    huisnummer: '12',
    huisnummerGetal: 12,
    postcode: '2515LR',
    woonplaats: 'Vlietdorp',
  };
  const naam = { achternaam: 'Synthetisch', geslachtsnaam: 'Synthetisch' };
  return {
    kind: { ...naam, ...adres, voornamen: 'Kai', geslacht: 'man', geboortedatum: '2016-05-01' },
    ouder: { ...naam, ...adres, voornamen: 'Olga', geslacht: 'vrouw', geboortedatum: '1990-01-01' },
  };
};

/** Het bericht als JSON in plaats van XML: of het geldig iJw is, toetst `ijw-berichten.test.ts`. */
export const alsJson = { maakToewijzingsbericht: (bericht: Toewijzingsbericht): string => JSON.stringify(bericht) };

export function toewijzingsberichtenInDeTest(
  brp: Brp = { bevraag: async (_, bsn) => (bsn === TESTBSN_B ? gezin().kind : gezin().ouder) },
  formaat = alsJson,
): Toewijzingsberichten {
  let id = 0;
  return new Toewijzingsberichten(brp, formaat, () => `id-${(id += 1)}`);
}
