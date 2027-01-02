import { sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import type { GemeenteId } from '../../../gemeente/gemeente.js';
import type { Auditspoor } from '../../../raadplegingen/domain/raadpleging.js';

// De auditregels over de eigen aanvragen bijzondere bijstand, voor "Wie zag mijn gegevens" (R-072 van inkomen; R-024; ADR-0036 en ADR-0050). Alleen
// de rol inkomen_<gemeente> ziet deze regels. De audit kent geen kolom voor de persoon, dus de query maakt eerst uit de eigen tabellen de precieze
// object-ID's en zoekt dan met de index op (objecttype, object_id). Nooit met een begin of een bereik: dat zou de hele audit lezen. Van elke tabel
// alleen het ID; nooit een bedrag, een rekeningnummer of vrije tekst.

/** Bij een kenmerk van een betaling, of het ID van een stuk of een bericht. */
const MET_EIGEN_ID = ['inkomensbericht', 'inkomensbetaling', 'inkomensdocument'] as const;

/** Het object is de aanvraag, of de aanvraag met een volgnummer (`<aanvraag>/<nummer>`). Bij een stukafhandeling is het ook het stuk. */
const BIJ_DE_AANVRAAG = [
  'inkomensaanvraag',
  'inkomensaanvulling',
  'inkomensafhandeling',
  'inkomensbeoordeling',
  'inkomensberekening',
  'inkomensbesluit',
  'inkomensdraagkracht',
  'inkomensfeit',
  'inkomensmelding',
  'inkomensrekening',
  'inkomensstukafhandeling',
] as const;

export const IN_DE_LIJST = [...BIJ_DE_AANVRAAG, ...MET_EIGEN_ID] as const;

/** Wat hier bewust niet komt, en waarom. Een test eist dat elk objecttype van Inkomen in één van de twee staat. */
export const NIET_IN_DE_LIJST = {
  inkomensaanvrager: 'alleen wat de inwoner zelf deed, en dat staat nooit in de lijst (WZ5 A)',
  inkomensraadplegingen: 'idem: de inwoner bekeek deze lijst',
  inkomensteam: 'een team, geen inwoner; per aanvraag die de teamleider zag, staat er een eigen regel',
  inkomensbetaalstop: 'het hervatten van alle betalingen na een herstel, geen inwoner',
  inkomensopzoeking:
    'een medewerker zocht een BSN op bij een aanvraag op papier, of een inwoner gaf een partner op (R-098), en er is nog geen aanvraag; of die persoon dit moet zien, is vraag P10',
  inkomensaansluiting: 'aantallen en totalen van een maand, geen inwoner',
} as const;

interface Rij {
  tijdstip: Date;
  actor: string;
  actortype: string;
  handeling: string;
  doel: string;
  objecttype: string;
  zaak: string;
  datum: string;
}

const spoorUit = (r: Rij): Auditspoor => ({
  tijdstip: r.tijdstip.toISOString(),
  actor: r.actor,
  actortype: r.actortype,
  handeling: r.handeling,
  doel: r.doel,
  objecttype: r.objecttype,
  melding: null,
  rolInZaak: null,
  bijstandsaanvraag: { id: r.zaak, datum: r.datum },
});

export async function leesSporen(
  trx: Transaction<Schema>,
  gemeente: GemeenteId,
  persoon: string,
): Promise<readonly Auditspoor[]> {
  const { rows } = await sql<Rij>`
    with eigen as (
      select id, to_char(datum_van_ontvangst, 'YYYY-MM-DD') as datum from inkomensaanvraag where persoon = ${persoon}
    ), object (objecttype, object_id, bij) as (
      select s.objecttype, e.id, e.id
        from eigen e cross join unnest(${[...BIJ_DE_AANVRAAG]}::text[]) as s (objecttype)
      union
      select 'inkomensfeit', f.aanvraag || '/' || f.volgnummer, f.aanvraag
        from inkomensfeit f join eigen e on e.id = f.aanvraag
      union
      select 'inkomensafhandeling', h.aanvraag || '/' || h.feit, h.aanvraag
        from inkomensafhandeling h join eigen e on e.id = h.aanvraag
      union
      select 'inkomensberekening', b.aanvraag || '/' || b.volgnummer, b.aanvraag
        from inkomensberekening b join eigen e on e.id = b.aanvraag
      union
      select s.objecttype, c.aanvraag || '/' || c.volgnummer, c.aanvraag
        from inkomensbesluitconcept c join eigen e on e.id = c.aanvraag
        cross join (values ('inkomensbesluit'), ('inkomensdraagkracht')) as s (objecttype)
      union
      select 'inkomensrekening', r.aanvraag || '/' || r.volgnummer, r.aanvraag
        from inkomensrekening r join eigen e on e.id = r.aanvraag
      union
      select s.objecttype, d.id, d.aanvraag
        from inkomensdocument d join eigen e on e.id = d.aanvraag
        cross join (values ('inkomensdocument'), ('inkomensstukafhandeling')) as s (objecttype)
      union
      select 'inkomensbericht', m.id, m.aanvraag from inkomensbericht m join eigen e on e.id = m.aanvraag
      union
      select 'inkomensbetaling', o.kenmerk, o.aanvraag from betaalopdracht o join eigen e on e.id = o.aanvraag
      union
      select 'inkomensbetaling', u.kenmerk, u.aanvraag
        from gevonden_betaling_uitkomst u join eigen e on e.id = u.aanvraag
    )
    select a.tijdstip, a.actor, a.actortype, a.handeling, a.doel, a.objecttype, e.id as zaak, e.datum
    from object o
    join eigen e on e.id = o.bij
    join audit a on a.objecttype = o.objecttype and a.object_id = o.object_id
    where a.gemeente = ${gemeente}
    order by a.id`.execute(trx);
  return rows.map(spoorUit);
}
