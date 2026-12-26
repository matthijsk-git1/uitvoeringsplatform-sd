import { sql, type Transaction } from 'kysely';
import { LEIDENDE_ROLLEN } from '../autorisatie/domain/teamrollen.js';
import type { GemeenteId } from '../gemeente/gemeente.js';
import { alsGetoond, DOEL_HERSTEL, HerstelGeweigerd, magGetoond } from './herstel-gedeeld.js';

// Na een herstel kan niemand bij een zaak waar hij er vlak vóór het herstel niet bij kon (AUD-005; besluit van Matthijs op
// 2026-12-23; aanvullingen van 2026-12-23 in ADR-0021, ADR-0035 en ADR-0043). De back-up weet niet wat er daarna is
// ingetrokken. Drie dingen gaan daarom niet terug naar de back-up:
// - een blokkade van een ouder, en het opheffen ervan (R-039): elke vastlegging van na de back-up komt terug;
// - een lidmaatschap van een team dat er vlak voor het herstel niet meer was (R-022, R-023, R-041): het eindigt opnieuw, via de
//   trigger van migratie 0026, met geschiedenis en audit. Een lid van na de back-up komt niet vanzelf terug;
// - wie de zaak heeft (R-010, R-041): een consulent krijgt toegang door de toewijzing, niet door het lidmaatschap, en een
//   teamleider door het team van de zaak (AUD-017). Bestond dat team in de back-up nog niet, dan komt het terug, zonder leden.
// Bij twijfel blijft het dicht. Ontstond de aanvraag van een blokkade pas na de back-up, dan is er niets om de blokkade aan te
// hangen: het herstel weigert, tot de beheerder per aanvraag zegt dat ze mag vervallen. En is de database niet de opvolger van
// de back-up (leeg, of opnieuw begonnen), dan weet ze niet wat er is ingetrokken: ook dan weigert het herstel.
//
// De tijdelijke tabellen hebben `select *` van dezelfde tabel. Stap 7 van het herstel toetst dat het schema gelijk is, ook de
// volgorde van de kolommen; daarom kan `select b.*` terug zonder lijst, en komt een kolom uit een latere migratie vanzelf mee.

type Trx = Transaction<unknown>;

export const HANDELING_BLOKKADE_TERUG = 'blokkade teruggezet na herstel';
export const HANDELING_OPHEFFING_TERUG = 'opheffing van blokkade teruggezet na herstel';
export const HANDELING_BLOKKADE_VERVALLEN = 'blokkade vervallen bij herstel';
export const HANDELING_TOEWIJZING_TERUG = 'toewijzing teruggezet na herstel';
export const HANDELING_TOEWIJZING_INGETROKKEN = 'toewijzing ingetrokken na herstel';
export const HANDELING_TOEGANG_UIT_BACK_UP = 'toegang uit de back-up na herstel';

/** Een blokkade die nergens heen kan, omdat de aanvraag pas na de back-up ontstond. */
export class BlokkadeNietTerug extends HerstelGeweigerd {
  override name = 'BlokkadeNietTerug';
  constructor(readonly aanvragen: readonly string[]) {
    super(
      `een blokkade kan niet terug, want de aanvraag ontstond pas na de back-up: ${aanvragen.map(alsGetoond).join(', ')}. ` +
        'Zoek de aanvraag eerst op; mag de blokkade vervallen, geef dan per aanvraag --blokkade-vervalt=<aanvraag>',
    );
  }
}

export interface ToegangOpties {
  /** Aanvragen van na de back-up waarvan de beheerder zegt dat de blokkade mag vervallen. */
  readonly blokkadeVervalt?: readonly string[];
  /** De beheerder zegt dat de toegang uit de back-up mag gelden, als de database niet weet wat er daarna is ingetrokken. */
  readonly toegangUitBackUp?: boolean;
}

export interface ToegangUitkomst {
  /** Geldt de toegang uit de back-up, omdat de database niets weet van na de back-up? Dan is de rest leeg. */
  readonly uitBackUp: boolean;
  /** Teruggezette blokkades en opheffingen. */
  readonly blokkades: number;
  /** Blokkades die met een bevestiging van de beheerder vervielen. */
  readonly blokkadesVervallen: number;
  /** Zaken waarvan de toewijzing van na de back-up terug is. */
  readonly toewijzingen: number;
  /** Zaken die nu niemand hebben: ze gingen na de back-up naar een ander, en de database weet niet meer naar wie. */
  readonly toewijzingenNagaan: readonly string[];
  /** Lidmaatschappen uit de back-up die opnieuw zijn beëindigd. */
  readonly ledenBeeindigd: number;
  /** Lidmaatschappen van na de back-up, die de beheerder opnieuw toevoegt. */
  readonly ledenToevoegen: readonly { readonly team: string; readonly medewerker: string; readonly rol: string }[];
  /** Teams van na de back-up die terug zijn, zonder leden, omdat er een zaak bij ligt. */
  readonly teamsTerug: readonly string[];
  /** Teams die door het herstel geen teamleider meer hebben, of een zaak kregen zonder dat er een teamleider is. */
  readonly teamsZonderTeamleider: readonly string[];
}

const UIT_BACK_UP: ToegangUitkomst = {
  uitBackUp: true,
  blokkades: 0,
  blokkadesVervallen: 0,
  toewijzingen: 0,
  toewijzingenNagaan: [],
  ledenBeeindigd: 0,
  ledenToevoegen: [],
  teamsTerug: [],
  teamsZonderTeamleider: [],
};

/**
 * Het team voor een zaak die na de back-up naar een ander team ging, terwijl de database niet meer weet naar welk. Het heeft geen
 * leden, dus niemand kan bij de zaak: ook het team van de back-up niet. De beheerder wijst er een teamleider voor aan; die draagt de
 * zaak over aan het goede team. Heeft het team van een eerder herstel al leden, dan komt er een nieuw team met een volgnummer.
 */
const HERSTELTEAMS = {
  melding: { id: 'na-herstel-wmo', label: 'Wmo', domein: 'wmo' },
  jeugdaanvraag: { id: 'na-herstel-jeugd', label: 'Jeugd', domein: 'jeugd' },
} as const;

/** Vóór het schema weggaat: de stand waar de toegang uit volgt. */
export async function bewaarToegang(trx: Trx): Promise<void> {
  await sql`create temp table blokkade_bewaard on commit drop as select * from public.jeugdblokkade`.execute(trx);
  await sql`create temp table teamlid_bewaard on commit drop as select * from public.teamlid`.execute(trx);
  await sql`create temp table team_bewaard on commit drop as select * from public.team`.execute(trx);
  await sql`create temp table melding_bewaard on commit drop as
    select id, team, toegewezen_aan from public.melding`.execute(trx);
  await sql`create temp table wmotoewijzing_bewaard on commit drop as select * from public.toewijzing`.execute(trx);
  await sql`create temp table jeugdaanvraag_bewaard on commit drop as select id, team from public.jeugdaanvraag`.execute(
    trx,
  );
  await sql`create temp table jeugdtoewijzing_bewaard on commit drop as select * from public.jeugdtoewijzing`.execute(
    trx,
  );
  await sql`create temp table inkomensaanvraag_bewaard on commit drop as select id, team from public.inkomensaanvraag`.execute(
    trx,
  );
  await sql`create temp table inkomenstoewijzing_bewaard on commit drop as
    select * from public.inkomenstoewijzing`.execute(trx);
}

/**
 * Met alleen de audit uit de back-up in `public.audit`, dus vóór de auditregels van daarna terugkomen. Weet de database wat er
 * na de back-up gebeurde? De audittrail groeit alleen: in een opvolger van de back-up staat de laatste auditregel van de back-up
 * nog. Staat die er niet, dan is het een andere of een lege database, en geldt de toegang uit de back-up alleen met een
 * bevestiging. Onthoudt daarna welke zaken na de back-up naar een ander gingen.
 */
export async function vergelijkMetBackUp(trx: Trx, opties: ToegangOpties): Promise<{ readonly opvolger: boolean }> {
  const { rows } = await sql<{ opvolger: boolean }>`
    select not exists (select 1 from public.audit) or exists (
      select 1 from (select id, tijdstip from public.audit order by id desc limit 1) laatste
      join pg_temp.audit_bewaard b on b.id = laatste.id and b.tijdstip = laatste.tijdstip) as opvolger`.execute(trx);
  const opvolger = rows[0]?.opvolger === true;
  if (!opvolger && opties.toegangUitBackUp !== true) {
    throw new HerstelGeweigerd(
      'de database kent deze back-up niet en weet dus niet welke toegang daarna is ingetrokken. Mag de toegang uit de ' +
        'back-up gelden, geef dan --toegang-uit-back-up',
    );
  }
  await sql`create temp table zaak_verhuisd on commit drop as
    select b.objecttype, b.object_id as id, bool_or(b.handeling = 'aan ander team overdragen') as ander_team
    from pg_temp.audit_bewaard b
    where b.objecttype in ('melding', 'jeugdaanvraag', 'inkomensaanvraag')
      and b.handeling in ('toewijzen', 'herverdelen', 'overdragen', 'aan ander team overdragen')
      and not exists (select 1 from public.audit a where a.id = b.id)
    group by b.objecttype, b.object_id`.execute(trx);
  return { opvolger };
}

type Auditschrijver = (handeling: string, objecttype: string, objectId: string) => Promise<void>;

const auditIn =
  (trx: Trx, gemeente: GemeenteId): Auditschrijver =>
  async (handeling, objecttype, objectId) => {
    await sql`insert into public.audit (gemeente, actor, actortype, handeling, objecttype, object_id, doel)
      values (${gemeente}, current_user, 'beheer', ${handeling}, ${objecttype}, ${objectId}, ${DOEL_HERSTEL})`.execute(
      trx,
    );
  };

/** Een ID in de uitvoer is een raadpleging (besluit B8, LES-0009); wat niet getoond wordt, krijgt geen auditregel. */
export async function legRaadplegingVast(
  trx: Trx,
  gemeente: GemeenteId,
  objecttype: string,
  ids: readonly string[],
): Promise<void> {
  const audit = auditIn(trx, gemeente);
  for (const id of [...new Set(ids)].filter(magGetoond).sort()) await audit('raadplegen', objecttype, id);
}

interface Blokkaderij {
  aanvraag: string;
  soort: string;
}

/** Een blokkade erbij voor een paar dat vóór het herstel dicht was en nu open. De reden blijft die van toen, als we die kennen. */
const REDEN_ONBEKEND = 'onduidelijk wie het gezag heeft';

async function zetBlokkadesTerug(
  trx: Trx,
  audit: Auditschrijver,
  mogenVervallen: readonly string[],
): Promise<{ teruggezet: number; vervallen: number }> {
  // De vastleggingen van na de back-up. Kent de back-up de aanvraag niet, dan hangt de rij aan de laatste andere aanvraag van
  // dezelfde ouder voor hetzelfde kind: de blokkade geldt voor dat paar, niet voor de aanvraag.
  const { rows: terug } = await sql<Blokkaderij>`
    insert into public.jeugdblokkade
    select (jsonb_populate_record(null::public.jeugdblokkade, to_jsonb(b) || jsonb_build_object('aanvraag', a.id))).*
    from pg_temp.blokkade_bewaard b
    cross join lateral (
      select j.id from public.jeugdaanvraag j
      where j.id = b.aanvraag or (
        exists (select 1 from public.jeugdbetrokkenheid o
          where o.aanvraag = j.id and o.rol = 'aanvrager' and o.persoon = b.ouder)
        and exists (select 1 from public.jeugdbetrokkenheid k
          where k.aanvraag = j.id and k.rol = 'jeugdige' and k.persoon = b.jeugdige))
      order by (j.id = b.aanvraag) desc, j.ontvangen_op desc, j.id desc limit 1) a
    where not exists (select 1 from public.jeugdblokkade t
      where t.ouder = b.ouder and t.jeugdige = b.jeugdige and t.nummer = b.nummer)
    returning aanvraag, soort`.execute(trx);

  // Dicht wat dicht was. Meestal is dat nu al zo. Niet als de back-up met hetzelfde nummer iets anders heeft, of als de zaak
  // vóór het herstel kwijt was; dan is de audittrail, die nu weer compleet is, het enige wat we weten. Een opheffing leiden we
  // nooit alleen uit de audittrail af: die doet de consulent opnieuw.
  const { rows: alsnog } = await sql<Blokkaderij>`
    with paar as (
      select o.persoon as ouder, k.persoon as jeugdige, j.id as aanvraag, j.ontvangen_op
      from public.jeugdaanvraag j
      join public.jeugdbetrokkenheid o on o.aanvraag = j.id and o.rol = 'aanvrager'
      join public.jeugdbetrokkenheid k on k.aanvraag = j.id and k.rol = 'jeugdige'),
    ervoor as (
      select distinct on (ouder, jeugdige) ouder, jeugdige, soort, reden from pg_temp.blokkade_bewaard
      order by ouder, jeugdige, nummer desc),
    nu as (
      select distinct on (ouder, jeugdige) ouder, jeugdige, soort, nummer from public.jeugdblokkade
      order by ouder, jeugdige, nummer desc),
    volgens_audit as (
      select distinct on (p.ouder, p.jeugdige) p.ouder, p.jeugdige, a.handeling
      from paar p join public.audit a on a.objecttype = 'jeugdaanvraag' and a.object_id = p.aanvraag
        and a.handeling in ('blokkeren', 'blokkade opheffen')
      order by p.ouder, p.jeugdige, a.id desc),
    laatste as (
      select distinct on (ouder, jeugdige) ouder, jeugdige, aanvraag from paar
      order by ouder, jeugdige, ontvangen_op desc, aanvraag desc)
    insert into public.jeugdblokkade (ouder, jeugdige, nummer, soort, reden, aanvraag, actor, tijdstip)
    select l.ouder, l.jeugdige, coalesce(nu.nummer, 0) + 1, 'geblokkeerd', coalesce(ervoor.reden, ${REDEN_ONBEKEND}),
      l.aanvraag, current_user, now()
    from laatste l
    left join ervoor on ervoor.ouder = l.ouder and ervoor.jeugdige = l.jeugdige
    left join nu on nu.ouder = l.ouder and nu.jeugdige = l.jeugdige
    left join volgens_audit v on v.ouder = l.ouder and v.jeugdige = l.jeugdige
    where nu.soort is distinct from 'geblokkeerd'
      and (ervoor.soort = 'geblokkeerd' or (ervoor.soort is null and v.handeling = 'blokkeren'))
    returning aanvraag, soort`.execute(trx);
  const rijen = [...terug, ...alsnog].sort((a, b) => (a.aanvraag < b.aanvraag ? -1 : 1));
  for (const { aanvraag, soort } of rijen) {
    const handeling = soort === 'geblokkeerd' ? HANDELING_BLOKKADE_TERUG : HANDELING_OPHEFFING_TERUG;
    await audit(handeling, 'jeugdaanvraag', aanvraag);
  }

  // Wat nu nog open is, heeft geen enkele aanvraag om de blokkade aan te hangen.
  const { rows: open } = await sql<{ aanvraag: string }>`
    select e.aanvraag from (
      select distinct on (ouder, jeugdige) ouder, jeugdige, soort, aanvraag from pg_temp.blokkade_bewaard
      order by ouder, jeugdige, nummer desc) e
    where e.soort = 'geblokkeerd' and not exists (
      select 1 from public.jeugdblokkade b where b.ouder = e.ouder and b.jeugdige = e.jeugdige)
    order by e.aanvraag`.execute(trx);
  const nietBevestigd = open.map((r) => r.aanvraag).filter((id) => !mogenVervallen.includes(id));
  if (nietBevestigd.length > 0) throw new BlokkadeNietTerug([...new Set(nietBevestigd)]);
  for (const { aanvraag } of open) await audit(HANDELING_BLOKKADE_VERVALLEN, 'jeugdaanvraag', aanvraag);
  return { teruggezet: rijen.length, vervallen: open.length };
}

const TOELICHTING_TOEWIJZING = 'Na een herstel uit een back-up weer bij wie de zaak vlak ervoor had';

interface Teams {
  /** Teams van na de back-up die terug zijn, zonder leden. */
  readonly terug: readonly string[];
  /** Teams waar het herstel een zaak naartoe bracht. */
  readonly metZaak: readonly string[];
}

/** Een team van na de back-up, als er een zaak bij ligt of als de geschiedenis van een zaak het noemt. De leden komen niet mee. */
async function zetTeamsTerug(trx: Trx): Promise<string[]> {
  // De trigger van migratie 0026 schrijft de geschiedenis en de auditregel, met het doel `toegang inrichten`.
  const { rows } = await sql<{ id: string }>`
    insert into public.team
    select t.* from pg_temp.team_bewaard t
    where not exists (select 1 from public.team p where p.id = t.id) and t.id in (
      select b.team from pg_temp.melding_bewaard b join public.melding m on m.id = b.id
      union select b.team from pg_temp.jeugdaanvraag_bewaard b join public.jeugdaanvraag a on a.id = b.id
      union select b.team from pg_temp.inkomensaanvraag_bewaard b join public.inkomensaanvraag a on a.id = b.id
      union select unnest(array[b.van_team, b.naar_team]) from pg_temp.wmotoewijzing_bewaard b
        join public.melding m on m.id = b.melding
      union select unnest(array[b.van_team, b.naar_team]) from pg_temp.jeugdtoewijzing_bewaard b
        join public.jeugdaanvraag a on a.id = b.aanvraag)
    returning id`.execute(trx);
  return rows.map((r) => r.id).sort();
}

/** Het eerste hersteam zonder leden, nu en vlak vóór het herstel: een lid van een eerder hersteam krijgt er geen zaken bij. */
async function vrijHersteam(trx: Trx, objecttype: keyof typeof HERSTELTEAMS): Promise<{ id: string; naam: string }> {
  const { id, label } = HERSTELTEAMS[objecttype];
  const { rows } = await sql<{ team: string }>`
    select team from public.teamlid union select team from pg_temp.teamlid_bewaard`.execute(trx);
  const metLeden = new Set(rows.map((r) => r.team));
  for (let n = 1; ; n += 1) {
    const kandidaat = n === 1 ? id : `${id}-${n}`;
    if (!metLeden.has(kandidaat)) {
      return { id: kandidaat, naam: `Na herstel: team nagaan (${n === 1 ? label : `${label} ${n}`})` };
    }
  }
}

/** De zaken die vóór het herstel kwijt waren, en die na de back-up naar een ander team gingen: niet terug naar het team van toen. */
async function zetOpzij(
  trx: Trx,
  objecttype: keyof typeof HERSTELTEAMS,
): Promise<{ readonly team: string; readonly zaken: readonly string[] }> {
  const team = await vrijHersteam(trx, objecttype);
  const verhuisd = sql`z.objecttype = ${objecttype} and z.ander_team
    and not exists (select 1 from ${sql.table(`pg_temp.${objecttype}_bewaard`)} b where b.id = z.id)`;
  await sql`insert into public.team (id, naam, domein)
    select ${team.id}, ${team.naam}, ${HERSTELTEAMS[objecttype].domein} where exists (
      select 1 from pg_temp.zaak_verhuisd z join ${sql.table(`public.${objecttype}`)} m on m.id = z.id where ${verhuisd})
    on conflict (id) do nothing`.execute(trx);
  const { rows } = await sql<{ id: string }>`
    update ${sql.table(`public.${objecttype}`)} m set team = ${team.id}
    from pg_temp.zaak_verhuisd z where z.id = m.id and ${verhuisd} returning m.id`.execute(trx);
  return { team: team.id, zaken: rows.map((r) => r.id) };
}

/**
 * Inkomen, zoals Jeugd: het hoogste nummer geldt. Een aanvraag gaat hier niet naar een ander team (R-072 van inkomen), dus het team klopt al en er is
 * geen trigger die aan de rij ervoor toetst.
 */
async function zetInkomenTerug(trx: Trx): Promise<{ readonly terug: string[]; readonly nagaan: string[] }> {
  const { rows: historie } = await sql<{ id: string }>`
    insert into public.inkomenstoewijzing
    select b.* from pg_temp.inkomenstoewijzing_bewaard b
    where exists (select 1 from public.inkomensaanvraag a where a.id = b.aanvraag)
      and not exists (select 1 from public.inkomenstoewijzing t where t.aanvraag = b.aanvraag and t.nummer = b.nummer)
    returning aanvraag as id`.execute(trx);
  const { rows: alsnog } = await sql<{ id: string }>`
    with ervoor as (
      select distinct on (aanvraag) aanvraag, consulent from pg_temp.inkomenstoewijzing_bewaard
      order by aanvraag, nummer desc),
    nu as (
      select distinct on (aanvraag) aanvraag, nummer, consulent from public.inkomenstoewijzing
      order by aanvraag, nummer desc)
    insert into public.inkomenstoewijzing (aanvraag, nummer, consulent, reden, toelichting, actor, tijdstip)
    select nu.aanvraag, nu.nummer + 1, ervoor.consulent, 'anders', ${TOELICHTING_TOEWIJZING}, current_user, now()
    from nu join ervoor on ervoor.aanvraag = nu.aanvraag
    where ervoor.consulent <> nu.consulent
    returning aanvraag as id`.execute(trx);
  const { rows: nagaan } = await sql<{ id: string }>`
    select distinct t.aanvraag as id from public.inkomenstoewijzing t
    where case when exists (select 1 from pg_temp.inkomensaanvraag_bewaard b where b.id = t.aanvraag)
      then not exists (select 1 from pg_temp.inkomenstoewijzing_bewaard b where b.aanvraag = t.aanvraag)
      else exists (select 1 from pg_temp.zaak_verhuisd z where z.objecttype = 'inkomensaanvraag' and z.id = t.aanvraag) end
    order by id`.execute(trx);
  for (const { id } of nagaan) {
    await sql`delete from public.inkomensoppakking where aanvraag = ${id}`.execute(trx);
    await sql`delete from public.inkomenstoewijzing where aanvraag = ${id}`.execute(trx);
  }
  return { terug: [...historie, ...alsnog].map((r) => r.id), nagaan: nagaan.map((r) => r.id) };
}

/** Geeft per soort zaak wat er terug is en wat de teamleider opnieuw moet toewijzen. */
async function zetToewijzingenTerug(
  trx: Trx,
  audit: Auditschrijver,
): Promise<{ terug: number; nagaan: string[]; teams: Teams }> {
  const teamsTerug = await zetTeamsTerug(trx);
  const metZaak = new Set<string>();
  // De Wmo: de geschiedenis van na de back-up, en dan de stand waar de toegang uit volgt. Deze rijen ontstonden al eerder: of er toen
  // een reden bij moest, toetste de trigger van migratie 0081 op dat moment. Hier ligt de melding nog bij wie haar in de back-up had: dan
  // klopt die toets niet.
  await sql`alter table public.toewijzing disable trigger toewijzing_reden`.execute(trx);
  const { rows: historie } = await sql<{ id: string }>`
    insert into public.toewijzing
    select b.* from pg_temp.wmotoewijzing_bewaard b
    where exists (select 1 from public.melding m where m.id = b.melding)
      and not exists (select 1 from public.toewijzing t where t.id = b.id)
    returning melding as id`.execute(trx);
  await sql`alter table public.toewijzing enable trigger toewijzing_reden`.execute(trx);
  const { rows: stand } = await sql<{ id: string; team: string }>`
    update public.melding m set team = b.team, toegewezen_aan = b.toegewezen_aan
    from pg_temp.melding_bewaard b
    where b.id = m.id and (b.team, b.toegewezen_aan) is distinct from (m.team, m.toegewezen_aan)
    returning m.id, m.team`.execute(trx);
  // Een melding die vóór het herstel kwijt was, en die na de back-up naar een ander ging: niet terug naar de vorige.
  const { rows: wmoNagaan } = await sql<{ id: string }>`
    update public.melding m set toegewezen_aan = null
    where m.toegewezen_aan is not null
      and not exists (select 1 from pg_temp.melding_bewaard b where b.id = m.id)
      and exists (select 1 from pg_temp.zaak_verhuisd z where z.objecttype = 'melding' and z.id = m.id)
    returning m.id`.execute(trx);
  const wmoOpzij = await zetOpzij(trx, 'melding');

  // Jeugd: de rijen zijn de stand; het hoogste nummer geldt. De trigger van migratie 0075 staat hier uit: die toetst aan de rij ervoor, en die kan uit de back-up komen.
  await sql`alter table public.jeugdtoewijzing disable trigger jeugdtoewijzing_reden`.execute(trx);
  const { rows: jeugd } = await sql<{ id: string }>`
    insert into public.jeugdtoewijzing
    select b.* from pg_temp.jeugdtoewijzing_bewaard b
    where exists (select 1 from public.jeugdaanvraag a where a.id = b.aanvraag)
      and not exists (select 1 from public.jeugdtoewijzing t where t.aanvraag = b.aanvraag and t.nummer = b.nummer)
    returning aanvraag as id`.execute(trx);
  await sql`alter table public.jeugdtoewijzing enable trigger jeugdtoewijzing_reden`.execute(trx);
  const { rows: jeugdstand } = await sql<{ id: string; team: string }>`
    update public.jeugdaanvraag a set team = b.team from pg_temp.jeugdaanvraag_bewaard b
    where b.id = a.id and b.team <> a.team returning a.id, a.team`.execute(trx);
  // Heeft de back-up met hetzelfde nummer een ander, dan een rij erbij: de laatste telt. Had niemand de zaak, omdat ze net naar een
  // ander team was, dan is ook dat een rij.
  const { rows: jeugdAlsnog } = await sql<{ id: string }>`
    with ervoor as (
      select distinct on (aanvraag) aanvraag, consulent, van_team, naar_team from pg_temp.jeugdtoewijzing_bewaard
      order by aanvraag, nummer desc),
    nu as (
      select distinct on (aanvraag) aanvraag, nummer, consulent from public.jeugdtoewijzing
      order by aanvraag, nummer desc)
    insert into public.jeugdtoewijzing (aanvraag, nummer, consulent, van_team, naar_team, reden, toelichting, actor, tijdstip)
    select nu.aanvraag, nu.nummer + 1, ervoor.consulent, ervoor.van_team, ervoor.naar_team, 'anders', ${TOELICHTING_TOEWIJZING},
      current_user, now()
    from nu join ervoor on ervoor.aanvraag = nu.aanvraag
    where ervoor.consulent is distinct from nu.consulent
    returning aanvraag as id`.execute(trx);
  // Niemand kan de zaak hebben: de rijen uit de back-up gaan weg, dan is ze nog niet toegewezen.
  const { rows: jeugdNagaan } = await sql<{ id: string }>`
    select distinct t.aanvraag as id from public.jeugdtoewijzing t
    where case when exists (select 1 from pg_temp.jeugdaanvraag_bewaard b where b.id = t.aanvraag)
      then not exists (select 1 from pg_temp.jeugdtoewijzing_bewaard b where b.aanvraag = t.aanvraag)
      else exists (select 1 from pg_temp.zaak_verhuisd z where z.objecttype = 'jeugdaanvraag' and z.id = t.aanvraag) end
    order by id`.execute(trx);
  for (const { id } of jeugdNagaan) {
    await sql`delete from public.jeugdoppakking where aanvraag = ${id}`.execute(trx);
    await sql`delete from public.jeugdtoewijzing where aanvraag = ${id}`.execute(trx);
  }
  const jeugdOpzij = await zetOpzij(trx, 'jeugdaanvraag');
  const inkomen = await zetInkomenTerug(trx);

  for (const { team } of [...stand, ...jeugdstand]) metZaak.add(team);
  for (const { team, zaken } of [wmoOpzij, jeugdOpzij]) if (zaken.length > 0) metZaak.add(team);
  const uniek = (ids: readonly string[]) => [...new Set(ids)].sort();
  const ids = (rijen: readonly { id: string }[]) => rijen.map((r) => r.id);
  const terug = {
    melding: uniek(ids([...historie, ...stand])),
    jeugdaanvraag: uniek(ids([...jeugd, ...jeugdstand, ...jeugdAlsnog])),
    inkomensaanvraag: uniek(inkomen.terug),
  };
  const nagaan = {
    melding: uniek([...ids(wmoNagaan), ...wmoOpzij.zaken]),
    jeugdaanvraag: uniek([...ids(jeugdNagaan), ...jeugdOpzij.zaken]),
    inkomensaanvraag: uniek(inkomen.nagaan),
  };
  for (const objecttype of ['melding', 'jeugdaanvraag', 'inkomensaanvraag'] as const) {
    for (const id of terug[objecttype]) await audit(HANDELING_TOEWIJZING_TERUG, objecttype, id);
    // Deze regel zegt ook dat het nummer is getoond: een aparte regel `raadplegen` voegt niets toe.
    for (const id of nagaan[objecttype]) await audit(HANDELING_TOEWIJZING_INGETROKKEN, objecttype, id);
  }
  return {
    terug: terug.melding.length + terug.jeugdaanvraag.length + terug.inkomensaanvraag.length,
    nagaan: [...nagaan.inkomensaanvraag, ...nagaan.jeugdaanvraag, ...nagaan.melding],
    teams: { terug: teamsTerug, metZaak: [...metZaak] },
  };
}

type Leden = Pick<ToegangUitkomst, 'ledenBeeindigd' | 'ledenToevoegen' | 'teamsZonderTeamleider'>;

async function beeindigLedenOpnieuw(trx: Trx, metZaak: readonly string[]): Promise<Leden> {
  // De trigger van migratie 0026 schrijft per lid de geschiedenis en de auditregel, met het doel `toegang inrichten`.
  const { rows: beeindigd } = await sql<{ team: string; rol: string }>`
    delete from public.teamlid t
    where not exists (select 1 from pg_temp.teamlid_bewaard b
      where b.team = t.team and b.medewerker = t.medewerker and b.rol = t.rol)
    returning t.team, t.rol`.execute(trx);
  const { rows: ledenToevoegen } = await sql<{ team: string; medewerker: string; rol: string }>`
    select b.team, b.medewerker, b.rol from pg_temp.teamlid_bewaard b
    where not exists (select 1 from public.teamlid t
      where t.team = b.team and t.medewerker = b.medewerker and t.rol = b.rol)
    order by b.team, b.medewerker, b.rol`.execute(trx);
  const { rows: metTeamleider } = await sql<{ team: string }>`
    select distinct team from public.teamlid where rol = any(${LEIDENDE_ROLLEN})`.execute(trx);
  const heeftTeamleider = new Set(metTeamleider.map((r) => r.team));
  const teams = [...metZaak, ...beeindigd.filter((r) => LEIDENDE_ROLLEN.includes(r.rol)).map((r) => r.team)];
  return {
    ledenBeeindigd: beeindigd.length,
    ledenToevoegen,
    teamsZonderTeamleider: [...new Set(teams)].filter((team) => !heeftTeamleider.has(team)).sort(),
  };
}

/** Na het herstel en na het opnieuw vernietigen, in dezelfde transactie. De audittrail is dan al compleet. */
export async function zetToegangTerug(
  trx: Trx,
  gemeente: GemeenteId,
  opvolger: boolean,
  opties: ToegangOpties,
): Promise<ToegangUitkomst> {
  const audit = auditIn(trx, gemeente);
  if (!opvolger) {
    await audit(HANDELING_TOEGANG_UIT_BACK_UP, 'database', `gemeente_${gemeente}`);
    return UIT_BACK_UP;
  }
  const blokkades = await zetBlokkadesTerug(trx, audit, opties.blokkadeVervalt ?? []);
  const toewijzingen = await zetToewijzingenTerug(trx, audit);
  const leden = await beeindigLedenOpnieuw(trx, toewijzingen.teams.metZaak);
  await legRaadplegingVast(trx, gemeente, 'team', [
    ...leden.ledenToevoegen.map((l) => l.team),
    ...toewijzingen.teams.terug,
    ...leden.teamsZonderTeamleider,
  ]);
  return {
    uitBackUp: false,
    blokkades: blokkades.teruggezet,
    blokkadesVervallen: blokkades.vervallen,
    toewijzingen: toewijzingen.terug,
    toewijzingenNagaan: toewijzingen.nagaan,
    teamsTerug: toewijzingen.teams.terug,
    ...leden,
  };
}
