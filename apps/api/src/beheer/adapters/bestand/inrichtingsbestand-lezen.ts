import { z } from 'zod';
import { DOMEINEN } from '../../../autorisatie/domain/doelomschrijving.js';
import { INKOMENSRESULTATEN } from '../../../inkomen/domain/bewaring.js';
import { parameterinvoerSchema } from '../../../inkomen/adapters/bestand/parameterinvoer-lezen.js';
import { JEUGDVOORZIENINGEN } from '../../../jeugd/domain/voorziening.js';
import { TERMIJNEN } from '../../../signaalgrens/domain/signaalgrens.js';
import { fouten, type Inrichtingsbestand } from '../../domain/inrichtingsbestand.js';
import { VERDEELKEUZES } from '../../domain/verdeelregel-wijzigen.js';

// Het inrichtingsbestand van een gemeente lezen en controleren, vóór er iets naar de database gaat (R-050, AUD-050). De vorm van elk veld is die
// van de controles in de database (migraties 0004, 0029, 0032, 0037, 0049 en 0065). Elk veld is verplicht en een onbekend veld is een fout: een
// tikfout in een naam valt dan op, en er blijft nooit stil iets leeg. Alleen `laatsteDag` mag weg; dan is er geen einde. Bij een bewaartermijn
// staat er `jaren` of `weken`, en zonder `resultaat` is dat `verstrekt`.

const gevuld = z.string().trim().min(1, 'mag niet leeg zijn');
const vorm = (patroon: RegExp, uitleg: string) => z.string().regex(patroon, uitleg);
const naamId = vorm(/^[a-z][a-z0-9-]{0,62}$/, 'kleine letters, cijfers en streepjes, en een letter vooraan');
const teamId = vorm(/^[A-Za-z0-9-]{1,64}$/, 'letters, cijfers en streepjes, hoogstens 64');
const laatsteDag = z.iso.date('een datum als JJJJ-MM-DD').nullable().default(null);

const domeininstelling = z.strictObject({ team: teamId, functie: gevuld, mandaatbesluit: gevuld });
const product = {
  aanbieder: naamId,
  categorie: vorm(/^[0-9]{2}$/, 'twee cijfers'),
  code: vorm(/^[A-Za-z0-9]{1,5}$/, 'hoogstens vijf letters en cijfers'),
  laatsteDag,
};

const bestandSchema = z.strictObject({
  gemeente: z.string(),
  teams: z.array(z.strictObject({ id: teamId, naam: gevuld, domein: z.enum(DOMEINEN) })).min(1),
  instelling: z.strictObject({
    gemeentecode: vorm(/^[0-9]{4}$/, 'vier cijfers'),
    toets: z.enum(['altijd', 'nooit']),
    voorbereiderMagVaststellen: z.boolean(),
    meldenNamensAnder: z.boolean(),
    wmo: domeininstelling,
    jeugd: domeininstelling.extend({ artikelVerordening: gevuld.max(300).nullable().default(null) }).nullable(),
    inkomen: domeininstelling.extend({ beleid: z.array(parameterinvoerSchema) }).nullable(),
  }),
  aanbieders: z
    .array(z.strictObject({ id: naamId, naam: gevuld, agbCode: vorm(/^[0-9]{8}$/, 'acht cijfers'), laatsteDag }))
    .min(1),
  voorzieningen: z.array(z.strictObject({ id: naamId, naam: gevuld, product: z.strictObject(product) })).min(1),
  jeugdproducten: z.array(z.strictObject({ voorziening: z.enum(JEUGDVOORZIENINGEN.map((v) => v.id)), ...product })),
  bewaarcategorieen: z.array(
    z.strictObject({
      domein: z.enum(DOMEINEN),
      nummer: vorm(/^[0-9]{1,3}([.][0-9]{1,3}){0,3}$/, 'een nummer uit de selectielijst, zoals 8.1.1'),
      omschrijving: gevuld,
      // Een termijn in jaren of in weken; `fouten` toetst dat er precies één is.
      jaren: z.int().min(1).max(200).nullable().default(null),
      weken: z.int().min(1).max(520).nullable().default(null),
      resultaat: z.enum(INKOMENSRESULTATEN).default('verstrekt'),
      grondslag: gevuld,
    }),
  ),
  verdeelregels: z.array(z.strictObject({ team: teamId, soort: z.enum(VERDEELKEUZES) })),
  wijkteams: z.array(
    z.strictObject({ wijkcode: vorm(/^[0-9]{4}[0-9A-Z]{2}$/, 'zes tekens, zoals 999801'), team: teamId }),
  ),
  signaalgrenzen: z.array(z.strictObject({ termijn: z.enum(TERMIJNEN), dagen: z.int() })),
});

export type Gelezen = { readonly bestand: Inrichtingsbestand } | { readonly fouten: readonly string[] };

/** Het bestand, of alles wat er niet aan klopt. De gemeente moet die van de opdracht zijn: anders is het het verkeerde bestand. */
export function leesInrichtingsbestand(tekst: string, gemeente: string): Gelezen {
  let json: unknown;
  try {
    json = JSON.parse(tekst);
  } catch {
    return { fouten: ['het bestand is geen geldige JSON'] };
  }
  const gelezen = bestandSchema.safeParse(json, { error: z.locales.nl().localeError });
  if (!gelezen.success) {
    return {
      fouten: gelezen.error.issues.map(({ path, message }) => `${path.map(String).join('.') || 'bestand'}: ${message}`),
    };
  }
  const bestand: Inrichtingsbestand = gelezen.data;
  if (bestand.gemeente !== gemeente) {
    return { fouten: [`gemeente: het bestand is van ${bestand.gemeente}, de opdracht is voor ${gemeente}`] };
  }
  const gevonden = fouten(bestand);
  return gevonden.length > 0 ? { fouten: gevonden } : { bestand };
}
