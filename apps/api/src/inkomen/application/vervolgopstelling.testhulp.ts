import { randomUUID } from 'node:crypto';
import { GeheugenInhoudsopslag } from '../../documentinhoud/application/geheugen-inhoudsopslag.testhulp.js';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { LEGE_BEOORDELING } from '../domain/beoordeling.js';
import { centen } from '../domain/centen.js';
import { GEEN_KEUZES } from '../domain/inkomensbesluit.js';
import type { VastgelegdFeit } from '../domain/inkomensfeit.js';
import { BijstandBerekenen } from './bijstand-berekenen.js';
import { BijstandVervolgen, type NieuwVervolg } from './bijstand-vervolgen.js';
import { BijstandsbesluitVoorbereiden } from './bijstandsbesluit-voorbereiden.js';
import { Bijstandsbesluiten } from './bijstandsbesluiten.js';
import { bijstandsaanvraag, FEITEN_VAN_NORA, GeheugenInkomenswerk } from './geheugen-inkomenswerk.testhulp.js';
import type { Inkomensmedewerker } from './inkomensmedewerker.js';

// V-I8 tot en met het eerste besluit, voor de tests van alles daarna (R-070). Synthetische ID's.

export const VLIETDORP = parseGemeente('vlietdorp', ['vlietdorp', 'heuvelstad']);
export const IVO: Inkomensmedewerker = { id: 'u-ivo', gemeente: VLIETDORP, rollen: ['inkomensconsulent'] };
export const INES: Inkomensmedewerker = { id: 'u-ines', gemeente: VLIETDORP, rollen: ['inkomensbesluitvormer'] };

export const VERLAAGD = {
  soort: 'besluit van de Raad',
  eigenBijdrage: centen(19_600),
  besluit: { datum: kalenderdatum('2027-04-19'), kenmerk: '2 AB 1234', soort: 'gewone toevoeging', verlaging: true },
} as const satisfies NieuwVervolg;
export const TERUG = {
  soort: 'teruggave',
  bedrag: centen(22_800),
  betaaldDoor: 'Raad',
  stuk: 'Brief van de Raad van 28 april',
  geldtVanaf: kalenderdatum('2027-05-03'),
} as const satisfies NieuwVervolg;

const EERSTE_DAG = '2027-03-01T10:00:00.000Z';

/** De aanvraag van Nora met haar consulent, en een klok die de test verzet. Er is nog geen besluit. */
export class Vervolgopstelling {
  nu = EERSTE_DAG;
  readonly opslag = new GeheugenInkomenswerk();
  readonly #klok = () => this.nu;
  readonly vervolgen = new BijstandVervolgen(this.opslag, this.#klok);
  readonly voorbereiden = new BijstandsbesluitVoorbereiden(this.opslag, this.#klok);
  readonly besluiten = new Bijstandsbesluiten(this.opslag, new GeheugenInhoudsopslag(), this.#klok, 'proefversie', () =>
    randomUUID(),
  );

  constructor(instemmingPortaalOp: string | null = '2027-02-08T09:15:00.000Z') {
    const { opslag, nu: tijdstip } = this;
    opslag.aanvragen = [{ gemeente: 'vlietdorp', aanvraag: bijstandsaanvraag('IA-1', { instemmingPortaalOp }) }];
    opslag.personen = { 'p-nora': { voornamen: 'Nora', achternaam: 'Synthetisch', geboortedatum: '1992-02-09' } };
    const toewijzing = { nummer: 1, consulent: 'u-ivo', reden: null, toelichting: null, actor: 'u-iman', tijdstip };
    opslag.toewijzingen = [{ aanvraag: 'IA-1', ...toewijzing }];
    opslag.oppakkingen = [{ aanvraag: 'IA-1', nummer: 1 }];
  }

  /** V-I8: € 424,00 is op 1 maart toegekend. Met `kosten` op nee is het een afwijzing. */
  async besluit(kosten: 'ja' | 'nee' = 'ja'): Promise<void> {
    const { opslag, nu } = this;
    const ja = { antwoord: 'ja', toelichting: '' } as const;
    const beoordeling =
      kosten === 'ja'
        ? { ...LEGE_BEOORDELING, kosten: ja, noodzaak: ja, omstandigheden: ja }
        : { ...LEGE_BEOORDELING, kosten: { antwoord: 'nee', toelichting: 'Geen nota' } as const };
    opslag.beoordelingen = [{ aanvraag: 'IA-1', versie: 1, beoordeling, tijdstip: nu, actor: 'u-ivo' }];
    opslag.feiten['IA-1'] = [
      ...FEITEN_VAN_NORA,
      {
        soort: 'eigen bijdrage',
        bedrag: centen(42_400),
        volgnummer: 4,
        geldtVanaf: kalenderdatum('2027-02-01'),
        bekendOp: kalenderdatum('2027-02-22'),
        vervangt: null,
        herkomst: 'medewerker',
        vastgelegdOp: nu,
      } satisfies VastgelegdFeit,
    ];
    const opgave = { andereKosten: [], eerdereKosten: null, verlaging: null, gezien: 0, bijstand: centen(42_400) };
    if (kosten === 'ja') await new BijstandBerekenen(opslag, this.#klok).legVast(IVO, 'IA-1', opgave);
    await this.voorbereiden.slaOp(IVO, 'IA-1', {
      gezien: 0,
      rustOp: { beoordeling: 1, berekening: kosten === 'ja' ? 1 : null, feit: 4 },
      keuzes: { ...GEEN_KEUZES, motivering: 'Synthetisch' },
      aanbieden: true,
    });
    await this.besluiten.stelVast(INES, 'IA-1', { volgnummer: 1, versie: 1 });
  }

  leg(nieuw: NieuwVervolg, gezien: number, vervangt: number | null = null) {
    const bekendOp = kalenderdatum(this.nu.slice(0, 10));
    return this.vervolgen.legVast(IVO, 'IA-1', { nieuw, gezien, vervangt, bekendOp });
  }

  audit() {
    return this.opslag.audit.map(({ regel: r }) => [r.actor, r.handeling, r.objecttype, r.objectId, r.doel]);
  }
}
