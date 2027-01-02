import { type Kysely, sql, type Transaction } from 'kysely';
import type { Domein } from '../../../autorisatie/domain/doelomschrijving.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { Bewaringopslag, ZaakVoorBewaring } from '../../application/bewaring-afleiden.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { Bewaarcategorie, Resultaat, Vastleggingsspoor } from '../../domain/bewaartermijn.js';

// De bewaring van een zaak (R-034; ADR-0040, optie 1A, 2A en 3A). De audit kent geen kolom voor de melding; per
// objecttype volgt uit een andere tabel bij welke zaak een regel hoort, zoals bij "wie zag mijn gegevens"
// (wmo-melding/adapters/database/raadplegingen-opslag.ts, ADR-0036):
// - `melding`: het object is de melding zelf;
// - `verslag`, `document`, `taak` en `aanvraag`: hun melding;
// - `beschikking`: het object is de aanvraag (ADR-0037, aanvulling 2026-12-10), en dan haar melding;
// - `toewijzing`: haar melding; `uitgaand bericht`: de toewijzing van het bericht, en dan haar melding;
// - `correctieverzoek`: via het verslag de melding;
// - `bericht`: de melding van het bericht, als het bij een melding hoort.
// Regels op `persoon`, `kennisgeving`, `contactmoment`, `raadplegingen`, `team`, `teamlid`, `medewerker`, `inlog` en
// `database` horen niet bij één zaak (R-034: de persoon en het contactmoment hebben geen eigen termijn) en komen hier niet.
// OBJECTTYPES_VAN_DE_ZAAK en GEEN_ZAAK noemen ze; een test eist dat elk objecttype dat de API schrijft in één van de
// twee staat, anders telt een nieuwe soort stil niet mee en is de dag te vroeg.
//
// Alleen de database van de eigen gemeente; de melding is een parameter, nooit samengevoegde tekst. Wat een
// vastlegging is, beslist de domeinlaag: hier komt elke regel van de zaak terug, zonder actor en zonder doel.

export const OBJECTTYPES_VAN_DE_ZAAK = [
  'melding',
  'verslag',
  'document',
  'taak',
  'aanvraag',
  'beschikking',
  'toewijzing',
  'uitgaand bericht',
  'correctieverzoek',
  'bericht',
] as const;

export const GEEN_ZAAK = [
  // Een aanvraag jeugdhulp is een zaak van een ander domein, met een eigen bewaring (R-046 van jeugd):
  // jeugd/adapters/database/jeugddossier-opslag.ts.
  'jeugdaanvraag',
  'jeugdbeoordeling',
  'jeugddocument',
  'jeugdbesluit',
  'jeugdbericht',
  'jeugdtoewijzing',
  'jeugduitgaandbericht',
  'jeugdontvangenbericht',
  // De ouder die "Wie zag mijn gegevens" bekeek (R-024 van wmo-melding): over de ouder, namens het kind.
  'jeugdraadplegingen',
  // Idem een aanvraag bijzondere bijstand (R-071 van inkomen). De rol van de Wmo ziet deze regels niet (ADR-0050).
  'inkomensaanvraag',
  'inkomensaanvrager',
  'inkomensopzoeking',
  'inkomensdocument',
  'inkomensbericht',
  'inkomensteam',
  'inkomensfeit',
  'inkomensafhandeling',
  'inkomensstukafhandeling',
  'inkomensmelding',
  'inkomensaanvulling',
  'inkomensbeoordeling',
  'inkomensberekening',
  'inkomensbesluit',
  'inkomensdraagkracht',
  'inkomensbetaling',
  'inkomensbetaalstop',
  'inkomensaansluiting',
  'inkomensrekening',
  'inkomensraadplegingen',
  'persoon',
  'kennisgeving',
  'contactmoment',
  'raadplegingen',
  'team',
  // De trigger van migratie 0026 schrijft de wijziging van een lidmaatschap met de tabelnaam als objecttype.
  'teamlid',
  'medewerker',
  // De naam uit de inlog van wie beheert of goedkeurt (migratie 0127).
  'beheerdernaam',
  // Idem de trigger van migratie 0065, bij een wijziging in de inrichting (R-050, ADR-0051).
  'gemeente_instelling',
  // Ook de beheerder die haar bekijkt of wijzigt (R-074).
  'ondertekening',
  // Idem het aanbod: aanbieders, voorzieningen en producten (R-075).
  'aanbod',
  'voorziening',
  'aanbieder',
  'voorziening_product',
  'jeugdproduct',
  'bewaarcategorie',
  'verdeelregel',
  'signaalgrens',
  'controle',
  'voorstel',
  // De bedragen van Inkomen (migratie 0088): inrichting, niets van een inwoner.
  'parameter',
  // Het commando `wijken` leest de tabel met wijken en adressen in (R-081); er staat geen zaak in.
  'wijktabel',
  'wijkteam',
  'verdeelregel_wijk',
  // De beheerder die ziet welke schermen gebruikt worden (R-087): aantallen, zonder zaak.
  'gebruik',
  // De beheerder die de inrichting bekijkt (AUD-014).
  'inrichting',
  'inlog',
  'database',
] as const;

interface Zaakrij {
  id: string;
  status: string;
  bekendgemaakt_op: string | null;
  toegekend_tot: string | null;
}

interface Spoorrij {
  tijdstip: Date | string;
  handeling: string;
  actortype: string;
  objecttype: string;
  doel: string;
}

interface Categorierij {
  nummer: string;
  omschrijving: string;
  bewaartermijn_jaren: number | null;
  grondslag: string;
  resultaat: string;
}

function categorieUit(r: Categorierij): Bewaarcategorie {
  // De check op de tabel laat dat bij de Wmo en Jeugd niet toe (migratie 0110).
  if (r.bewaartermijn_jaren === null) throw new Error(`Bewaarcategorie ${r.nummer} heeft geen termijn in jaren`);
  return {
    nummer: r.nummer,
    omschrijving: r.omschrijving,
    bewaartermijnJaren: r.bewaartermijn_jaren,
    grondslag: r.grondslag,
    // De check op de tabel laat alleen de resultaten toe die het domein kent (migratie 0037).
    resultaat: r.resultaat as Resultaat,
  };
}

function spoorUit(r: Spoorrij): Vastleggingsspoor {
  return {
    tijdstip: new Date(r.tijdstip).toISOString(),
    handeling: r.handeling,
    actortype: r.actortype,
    objecttype: r.objecttype,
    doel: r.doel,
  };
}

/** De categorieën van één domein: de termijn van het ene geldt nooit voor het andere (R-046 van jeugd). Inkomen leest de zijne zelf (R-071 van inkomen). */
export async function leesCategorieen(
  db: Kysely<Schema> | Transaction<Schema>,
  domein: Exclude<Domein, 'inkomen'>,
): Promise<Bewaarcategorie[]> {
  const rijen = await db
    .selectFrom('bewaarcategorie')
    .select(['nummer', 'omschrijving', 'bewaartermijn_jaren', 'grondslag', 'resultaat'])
    .where('domein', '=', domein)
    .orderBy('nummer')
    .execute();
  return rijen.map(categorieUit);
}

/**
 * De dag waarop de toekenning bij melding `m` is bekendgemaakt (R-030), of null: via het portaal de dagtekening, per post
 * de dag van verzending (migratie 0059). Een beschikking die nog op de post moet, telt niet, en een afwijzing ook niet: daarvoor is nog geen
 * bewaarcategorie gekozen, en dan vernietigt het systeem niets (R-034, R-088).
 */
export const BEKENDGEMAAKT_OP = sql<string | null>`
        (select min(case when bs.kanaal = 'post' then vz.verzonden_op else bs.dagtekening end)
          from beschikking bs join aanvraag av on av.id = bs.aanvraag
          left join beschikking_verzending vz on vz.aanvraag = bs.aanvraag
          where av.melding = m.id and bs.uitkomst = 'toekenning')`;

/**
 * De zaken van deze meldingen binnen de transactie van de aanroeper, zodat de status en de sporen van hetzelfde moment zijn; een
 * melding die de gemeente niet kent, ontbreekt. In één keer, want op de vernietigingslijst staan er al snel duizenden (AUD-089).
 */
export async function leesZaken(
  trx: Transaction<Schema>,
  gemeente: GemeenteId,
  meldingen: readonly string[],
): Promise<ReadonlyMap<string, ZaakVoorBewaring>> {
  const deze = [...meldingen];
  const zaken = await sql<Zaakrij>`
      select m.id, m.status,
        ${BEKENDGEMAAKT_OP} as bekendgemaakt_op,
        tw.toegekend_tot
      from melding m
      left join (
        select melding, max(einddatum) as toegekend_tot from toewijzing_aanbieder where melding = any(${deze}) group by melding
      ) tw on tw.melding = m.id
      where m.id = any(${deze})`.execute(trx);
  const { rows } = await sql<Spoorrij & { melding: string }>`
      with van_zaak as (
        select a.id, a.object_id as melding from audit a
        where a.objecttype = 'melding' and a.object_id = any(${deze})
        union all
        select a.id, v.melding from audit a
        join verslag v on v.id = a.object_id and v.melding = any(${deze})
        where a.objecttype = 'verslag'
        union all
        select a.id, d.melding from audit a
        join document d on d.id = a.object_id and d.melding = any(${deze})
        where a.objecttype = 'document'
        union all
        select a.id, t.melding from audit a
        join taak t on t.id = a.object_id and t.melding = any(${deze})
        where a.objecttype = 'taak'
        union all
        select a.id, av.melding from audit a
        join aanvraag av on av.id = a.object_id and av.melding = any(${deze})
        where a.objecttype in ('aanvraag', 'beschikking')
        union all
        select a.id, tw.melding from audit a
        join toewijzing_aanbieder tw on tw.id = a.object_id and tw.melding = any(${deze})
        where a.objecttype = 'toewijzing'
        union all
        select a.id, tw.melding from audit a
        join uitgaand_bericht ub on ub.id = a.object_id
        join toewijzing_aanbieder tw on tw.id = ub.toewijzing and tw.melding = any(${deze})
        where a.objecttype = 'uitgaand bericht'
        union all
        select a.id, v.melding from audit a
        join correctieverzoek c on c.id = a.object_id
        join verslag v on v.id = c.verslag and v.melding = any(${deze})
        where a.objecttype = 'correctieverzoek'
        union all
        select a.id, br.melding from audit a
        join bericht br on br.id = a.object_id and br.melding = any(${deze})
        where a.objecttype = 'bericht'
      )
      select z.melding, a.tijdstip, a.handeling, a.actortype, a.objecttype, a.doel
      from van_zaak z
      join audit a on a.id = z.id
      where a.gemeente = ${gemeente}`.execute(trx);
  const sporen = new Map<string, Vastleggingsspoor[]>(zaken.rows.map((z) => [z.id, []]));
  for (const rij of rows) sporen.get(rij.melding)?.push(spoorUit(rij));
  return new Map(
    zaken.rows.map((z) => [
      z.id,
      {
        afhandeling: {
          status: z.status,
          bekendgemaaktOp: z.bekendgemaakt_op === null ? null : kalenderdatum(z.bekendgemaakt_op),
        },
        toegekendTot: z.toegekend_tot === null ? null : kalenderdatum(z.toegekend_tot),
        sporen: sporen.get(z.id) ?? [],
      },
    ]),
  );
}

export const leesZaak = async (
  trx: Transaction<Schema>,
  gemeente: GemeenteId,
  melding: string,
): Promise<ZaakVoorBewaring | undefined> => (await leesZaken(trx, gemeente, [melding])).get(melding);

export class BewaringOpslag implements Bewaringopslag {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async categorieen(gemeente: GemeenteId): Promise<Bewaarcategorie[]> {
    return leesCategorieen(this.#databases.voor(gemeente), 'wmo');
  }

  async zaak(gemeente: GemeenteId, melding: string): Promise<ZaakVoorBewaring | undefined> {
    return this.#databases
      .voor(gemeente)
      .transaction()
      .execute((trx) => leesZaak(trx, gemeente, melding));
  }
}
