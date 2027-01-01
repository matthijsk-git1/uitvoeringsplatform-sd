declare const merk: unique symbol;

/** Een kalenderdatum JJJJ-MM-DD, zonder tijd en zonder tijdzone. */
export type Kalenderdatum = string & { readonly [merk]: 'Kalenderdatum' };

export type Weekdag = 'zondag' | 'maandag' | 'dinsdag' | 'woensdag' | 'donderdag' | 'vrijdag' | 'zaterdag';

const WEEKDAGEN: readonly Weekdag[] = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
const MAANDEN = [
  'januari',
  'februari',
  'maart',
  'april',
  'mei',
  'juni',
  'juli',
  'augustus',
  'september',
  'oktober',
  'november',
  'december',
] as const;
const DAG_IN_MS = 86_400_000;

// Rekenen gebeurt op middernacht UTC; zo verschuift geen tijdzone of zomertijd een datum.
function alsUtc(datum: Kalenderdatum): Date {
  return new Date(`${datum}T00:00:00Z`);
}

function uitUtc(moment: Date): Kalenderdatum {
  return moment.toISOString().slice(0, 10) as Kalenderdatum;
}

export function kalenderdatum(tekst: string): Kalenderdatum {
  // Het jaar 0 bestaat niet in de kalender die de database gebruikt; zonder deze regel mislukt pas het opslaan.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tekst) || tekst.startsWith('0000')) {
    throw new Error(`Ongeldige kalenderdatum: ${JSON.stringify(tekst)}`);
  }
  const moment = new Date(`${tekst}T00:00:00Z`);
  // Een datum als 2026-02-30 rolt door naar maart; dan klopt de terugvertaling niet.
  if (Number.isNaN(moment.getTime()) || moment.toISOString().slice(0, 10) !== tekst) {
    throw new Error(`Ongeldige kalenderdatum: ${JSON.stringify(tekst)}`);
  }
  return tekst as Kalenderdatum;
}

/** Invoer van een mens: met spaties eromheen mag, en undefined als het geen datum is. */
export function leesKalenderdatum(invoer: string | undefined): Kalenderdatum | undefined {
  try {
    return kalenderdatum((invoer ?? '').trim());
  } catch {
    return undefined;
  }
}

export function plusDagen(datum: Kalenderdatum, dagen: number): Kalenderdatum {
  return uitUtc(new Date(alsUtc(datum).getTime() + dagen * DAG_IN_MS));
}

/** Dezelfde dag, zoveel maanden later; bestaat die dag niet, dan de eerste dag van de maand erna. */
export function plusMaanden(datum: Kalenderdatum, maanden: number): Kalenderdatum {
  const [jaartal = 0, maand = 0, dag = 0] = datum.split('-').map(Number);
  const eersteVan = (verschil: number) => uitUtc(new Date(Date.UTC(jaartal, maand - 1 + verschil, 1)));
  const zelfdeDag = plusDagen(eersteVan(maanden), dag - 1);
  const maandErna = eersteVan(maanden + 1);
  return zelfdeDag < maandErna ? zelfdeDag : maandErna;
}

/** Aantal dagen van `van` tot `tot`; negatief als `tot` eerder is. */
export function dagenTussen(van: Kalenderdatum, tot: Kalenderdatum): number {
  return Math.round((alsUtc(tot).getTime() - alsUtc(van).getTime()) / DAG_IN_MS);
}

export function weekdag(datum: Kalenderdatum): Weekdag {
  return WEEKDAGEN[alsUtc(datum).getUTCDay()] as Weekdag;
}

export function jaar(datum: Kalenderdatum): number {
  return Number(datum.slice(0, 4));
}

/** Bijvoorbeeld "14 december 2026". */
export function formatteerLang(datum: Kalenderdatum): string {
  const moment = alsUtc(datum);
  return `${moment.getUTCDate()} ${MAANDEN[moment.getUTCMonth()]} ${moment.getUTCFullYear()}`;
}
