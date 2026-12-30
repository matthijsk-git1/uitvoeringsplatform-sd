import { sql, type Transaction } from 'kysely';
import { auditrij } from '../../../audit/audittrail.js';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { GemeenteDatabases } from '../../../gemeente/gemeente-databases.js';
import type { Raadplegingenopslag, Raadplegingtransacties } from '../../application/wmo-raadplegingen.js';
import type { Auditspoor } from '../../../raadplegingen/domain/raadpleging.js';

// Wie zag mijn gegevens (R-024; ADR-0036, optie A). De audit kent geen kolom voor de persoon; per objecttype volgt uit
// een andere tabel over wie een regel gaat (de inventaris in docs/ontwerp/plan-wie-zag-mijn-gegevens.md):
// - `persoon` en `kennisgeving`: het object is de persoon zelf;
// - `melding`: de betrokkenheid van de persoon bij de melding (cliënt of melder namens);
// - `verslag`, `document`, `taak` en `aanvraag` (R-025; ADR-0037): hun melding, en dan de betrokkenheid;
// - `beschikking`: het object is de aanvraag (ADR-0037, aanvulling 2026-12-10), en dan haar melding;
// - `toewijzing` (R-031; ADR-0038): haar melding, met de naam van de aanbieder;
// - `uitgaand bericht`: de toewijzing van het bericht, en dan als hierboven. Van het bericht alleen het ID en de
//   toewijzing, nooit de XML;
// - `correctieverzoek`: het verzoek van de persoon, en via het verslag de melding;
// - `bericht` en `contactmoment`: de persoon staat erbij; bij een bericht ook de melding en de rol van de persoon daarin
//   (berichten gaan nu alleen naar de cliënt; de rol komt toch uit de betrokkenheid, zoals bij de andere soorten).
// Alleen de database van de eigen gemeente; de persoon is een parameter, nooit samengevoegde tekst. Wat getoond wordt, beslist
// de domeinlaag. Een nieuw objecttype komt in IN_DE_LIJST, met een tak in de query, of in NIET_IN_DE_LIJST, met de reden.

export const IN_DE_LIJST = [
  'persoon',
  'kennisgeving',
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
  'contactmoment',
] as const;

const INRICHTING = 'inrichting van de gemeente, geen inwoner';

/** Wat hier bewust niet komt, en waarom. Een test eist dat elk objecttype buiten Jeugd en Inkomen in één van de twee staat. */
export const NIET_IN_DE_LIJST = {
  raadplegingen: 'de inwoner bekeek deze lijst; wat hij zelf deed, staat er nooit in (WZ5 A)',
  inlog: 'een inlog zonder persoon in deze gemeente: alleen wat die inwoner zelf deed (WZ5 A)',
  database: 'een back-up of herstel van de hele gemeente, niet over één persoon',
  team: 'een team van medewerkers, geen inwoner',
  teamlid: 'een medewerker in een team, geen inwoner',
  medewerker: 'een medewerker, geen inwoner',
  beheerdernaam: 'de naam van wie beheert of goedkeurt, geen inwoner',
  gemeente_instelling: INRICHTING,
  ondertekening: INRICHTING,
  aanbod: INRICHTING,
  voorziening: INRICHTING,
  aanbieder: INRICHTING,
  voorziening_product: INRICHTING,
  bewaarcategorie: INRICHTING,
  verdeelregel: INRICHTING,
  signaalgrens: INRICHTING,
  controle: INRICHTING,
  voorstel: INRICHTING,
  parameter: INRICHTING,
  wijktabel: INRICHTING,
  wijkteam: INRICHTING,
  verdeelregel_wijk: INRICHTING,
  gebruik: 'aantallen per scherm en formulier, zonder zaak of persoon',
  inrichting: INRICHTING,
} as const;

interface Rij {
  tijdstip: Date | string;
  actor: string;
  actortype: string;
  handeling: string;
  doel: string;
  objecttype: string;
  melding: string | null;
  meldingsdatum: string | null;
  rol: string | null;
  aanbieder: string | null;
}

function spoorUit(r: Rij): Auditspoor {
  return {
    tijdstip: new Date(r.tijdstip).toISOString(),
    actor: r.actor,
    actortype: r.actortype,
    handeling: r.handeling,
    doel: r.doel,
    objecttype: r.objecttype,
    melding: r.melding !== null && r.meldingsdatum !== null ? { id: r.melding, meldingsdatum: r.meldingsdatum } : null,
    rolInZaak: r.rol === 'cliënt' || r.rol === 'melder namens' ? r.rol : null,
    aanbieder: r.aanbieder,
  };
}

function opslagIn(trx: Transaction<Schema>, gemeente: GemeenteId): Raadplegingenopslag {
  return {
    sporenVan: async (persoon) => {
      const { rows } = await sql<Rij>`
        with over_persoon as (
          select a.id, m.id as melding, b.rol, null::text as aanbieder
          from audit a
          join melding m on m.id = a.object_id
          join betrokkenheid b on b.melding = m.id and b.persoon = ${persoon}
          where a.objecttype = 'melding'
          union all
          select a.id, v.melding, b.rol, null
          from audit a
          join verslag v on v.id = a.object_id
          join betrokkenheid b on b.melding = v.melding and b.persoon = ${persoon}
          where a.objecttype = 'verslag'
          union all
          select a.id, d.melding, b.rol, null
          from audit a
          join document d on d.id = a.object_id
          join betrokkenheid b on b.melding = d.melding and b.persoon = ${persoon}
          where a.objecttype = 'document'
          union all
          select a.id, t.melding, b.rol, null
          from audit a
          join taak t on t.id = a.object_id
          join betrokkenheid b on b.melding = t.melding and b.persoon = ${persoon}
          where a.objecttype = 'taak'
          union all
          select a.id, av.melding, b.rol, null
          from audit a
          join aanvraag av on av.id = a.object_id
          join betrokkenheid b on b.melding = av.melding and b.persoon = ${persoon}
          where a.objecttype in ('aanvraag', 'beschikking')
          union all
          select a.id, tw.melding, b.rol, ab.naam
          from audit a
          join toewijzing_aanbieder tw on tw.id = a.object_id
          join aanbieder ab on ab.id = tw.aanbieder
          join betrokkenheid b on b.melding = tw.melding and b.persoon = ${persoon}
          where a.objecttype = 'toewijzing'
          union all
          select a.id, tw.melding, b.rol, ab.naam
          from audit a
          join uitgaand_bericht ub on ub.id = a.object_id
          join toewijzing_aanbieder tw on tw.id = ub.toewijzing
          join aanbieder ab on ab.id = tw.aanbieder
          join betrokkenheid b on b.melding = tw.melding and b.persoon = ${persoon}
          where a.objecttype = 'uitgaand bericht'
          union all
          select a.id, v.melding, b.rol, null
          from audit a
          join correctieverzoek c on c.id = a.object_id and c.persoon = ${persoon}
          join verslag v on v.id = c.verslag
          left join betrokkenheid b on b.melding = v.melding and b.persoon = ${persoon} and b.rol = 'cliënt'
          where a.objecttype = 'correctieverzoek'
          union all
          select a.id, br.melding,
            (select b.rol from betrokkenheid b where b.melding = br.melding and b.persoon = ${persoon}
              order by b.rol = 'cliënt' desc limit 1), null
          from audit a
          join bericht br on br.id = a.object_id and br.persoon = ${persoon}
          where a.objecttype = 'bericht'
          union all
          select a.id, null, null, null
          from audit a
          join contactmoment cm on cm.id = a.object_id and cm.persoon = ${persoon}
          where a.objecttype = 'contactmoment'
          union all
          select a.id, null, null, null
          from audit a
          where a.objecttype in ('persoon', 'kennisgeving') and a.object_id = ${persoon}
        )
        select a.tijdstip, a.actor, a.actortype, a.handeling, a.doel, a.objecttype,
          vm.melding, to_char(m.meldingsdatum, 'YYYY-MM-DD') as meldingsdatum, vm.rol, vm.aanbieder
        from over_persoon vm
        join audit a on a.id = vm.id
        left join melding m on m.id = vm.melding
        where a.gemeente = ${gemeente}
        order by a.id`.execute(trx);
      return rows.map(spoorUit);
    },
    schrijfAudit: async (regel) => {
      await trx.insertInto('audit').values(auditrij(gemeente, regel)).execute();
    },
  };
}

export class RaadplegingenOpslag implements Raadplegingtransacties {
  readonly #databases: GemeenteDatabases;

  constructor(databases: GemeenteDatabases) {
    this.#databases = databases;
  }

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Raadplegingenopslag) => Promise<T>): Promise<T> {
    return this.#databases
      .voor(gemeente)
      .transaction()
      .execute((trx) => werk(opslagIn(trx, gemeente)));
  }
}
