import { z } from 'zod';
import { metPeildatum } from '../adres';
import { haal } from '../sessie';
import { json } from './basis';
import { WACHT_OP, werkvoorraadregelSchema } from './werkvoorraad';

// Waar ligt het werk (R-083 en R-086 van wmo-melding, R-084 van jeugd, R-085 van inkomen; ADR-0053), in elk domein in dezelfde vorm: per team en per stap hoeveel zaken er liggen en hoelang de stap duurde, en de zaken in één stap. Er staat nooit een medewerker bij.

/** Per domein de routes en de stappen, op volgorde van het werk: `domain/stap.ts` van wmo-melding, jeugd en inkomen in apps/api/src. */
const DOMEINEN = {
  Wmo: {
    overzicht: '/api/teamwerkvoorraad/stappen',
    teams: '/api/teams',
    stappen: [
      'toewijzen',
      'onderzoek',
      'aanvraag',
      'taak',
      'voorbereiden',
      'stukken',
      'toetsen',
      'vaststellen',
      'versturen',
      'antwoord',
    ],
  },
  Jeugd: {
    overzicht: '/api/jeugd/teams/stappen',
    teams: '/api/jeugd/teams',
    stappen: ['toewijzen', 'taak', 'voorbereiden', 'stukken', 'vaststellen', 'versturen', 'antwoord'],
  },
  'Bijzondere bijstand': {
    overzicht: '/api/inkomen/teams/stappen',
    teams: '/api/inkomen/teams',
    stappen: ['toewijzen', 'taak', 'voorbereiden', 'stukken', 'vaststellen', 'versturen', 'betalen'],
  },
} as const;
export type Stapdomein = keyof typeof DOMEINEN;
export type Stap = (typeof DOMEINEN)[Stapdomein]['stappen'][number];

const stapSchema = z.enum([...DOMEINEN.Wmo.stappen, 'betalen']);

/** Bij minder dan vijf zaken null (R-086 van wmo-melding). In dagen. */
const duurSchema = z
  .strictObject({ aantal: z.number().int(), meestal: z.number().int(), negenVanTien: z.number().int() })
  .nullable();
export type Duur = z.infer<typeof duurSchema>;

// `strictObject`: komt er in de API een veld bij, zoals een naam, dan weigert het scherm het antwoord.
export const stappenSchema = z.strictObject({
  peildatum: z.string(),
  /** De terugblik telt wat klaar kwam vanaf deze dag. */
  terugblikVanaf: z.string(),
  teams: z.array(
    z.strictObject({
      id: z.string(),
      naam: z.string(),
      stappen: z.array(
        z.strictObject({
          stap: stapSchema,
          wachtOp: z.enum([...WACHT_OP, 'aanbieder', 'uitkeringsadministrateur']),
          aantal: z.number().int(),
          /** In dagen; null als er niets ligt. */
          langstWachtend: z.number().int().nullable(),
          duurde: duurSchema,
        }),
      ),
      /** Zaken waarvan het besluit in de laatste drie maanden bekend werd, van de ontvangst tot die dag. */
      terugblik: z.strictObject({
        geheel: duurSchema,
        gemeente: duurSchema,
        inwoner: duurSchema,
      }),
    }),
  ),
});
export type Stappenoverzicht = z.infer<typeof stappenSchema>;

const { termijn, einddatum, termijnstatus, resterendeDagen } = werkvoorraadregelSchema.shape;

export const zakenInStapSchema = z.strictObject({
  peildatum: z.string(),
  team: z.strictObject({ id: z.string(), naam: z.string() }),
  stap: stapSchema,
  zaken: z.array(
    z.strictObject({
      zaaknummer: z.string(),
      dagen: z.number().int(),
      /** Null als er geen termijn meer loopt: bij een afgeronde melding, of na het besluit op een aanvraag. */
      termijn: termijn.nullable(),
      einddatum,
      termijnstatus,
      resterendeDagen,
    }),
  ),
});
export type ZakenInStap = z.infer<typeof zakenInStapSchema>;

/** Een auditregel per eigen team. */
export async function haalStappen(domein: Stapdomein, peildatum?: string): Promise<Stappenoverzicht> {
  return json(await haal(metPeildatum(DOMEINEN[domein].overzicht, peildatum)), stappenSchema);
}

/** Een auditregel per zaak. Undefined bij een onbekende stap, of als je geen teamleider (meer) van dit team bent (404). */
export async function haalZakenInStap(
  domein: Stapdomein,
  team: string,
  stap: string,
  peildatum?: string,
): Promise<ZakenInStap | undefined> {
  const { teams, stappen } = DOMEINEN[domein];
  const gekozen = stappen.find((s) => s === stap);
  if (gekozen === undefined) return undefined;
  const pad = `${teams}/${encodeURIComponent(team)}/stappen/${gekozen}`;
  const antwoord = await haal(metPeildatum(pad, peildatum));
  return antwoord.status === 404 ? undefined : json(antwoord, zakenInStapSchema);
}
