import type { Onderzoek, Taak, VorigeConsulent } from './bff/melding';
import type { MijnTaak } from './bff/taken';
import type { Werkvoorraadregel } from './bff/werkvoorraad';

// Waarden uit de API in woorden. Hier wordt niets uitgerekend: termijn, termijnstatus, de stand van het onderzoek
// en de status van een taak komen uit de API.

// Kalenderdatums (JJJJ-MM-DD) zonder tijdzone tonen: in UTC opmaken, anders verschuift een
// datum in een andere tijdzone een dag.
const datumOpmaak = new Intl.DateTimeFormat('nl-NL', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export function datum(kalenderdatum: string): string {
  return datumOpmaak.format(new Date(`${kalenderdatum}T00:00:00Z`));
}

const maandOpmaak = new Intl.DateTimeFormat('nl-NL', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** De maand van een kalenderdatum: "januari 2027". */
export const maand = (kalenderdatum: string): string => maandOpmaak.format(new Date(`${kalenderdatum}T00:00:00Z`));

/** De eerste dag van de maand die zoveel maanden later (of eerder) ligt, bij de eerste dag van een maand. */
export function plusMaanden(eersteDag: string, maanden: number): string {
  const dag = new Date(`${eersteDag}T00:00:00Z`);
  dag.setUTCMonth(dag.getUTCMonth() + maanden);
  return dag.toISOString().slice(0, 10);
}

/** Een datum die de API niet kon bepalen (null) is "onbekend" (ADR-0015, aanvulling 2026-12-22). */
export const datumOfOnbekend = (kalenderdatum: string | null): string =>
  kalenderdatum === null ? 'onbekend' : datum(kalenderdatum);

/** Zolang de gemeente op een aanvulling van de aanvraag wacht, is er nog geen uiterste beslisdatum (R-090 van wmo-aanvraag, R-094 van jeugd). */
export const uitersteBeslisdatum = (termijn: { einddatum: string | null; staatStil: boolean }): string =>
  termijn.staatStil ? 'nog niet bekend' : datumOfOnbekend(termijn.einddatum);

// Een tijdstip (ISO, met tijdzone) in Nederlandse tijd, met de dag en het uur: "12 november 2026 om 10:15".
const tijdstipOpmaak = new Intl.DateTimeFormat('nl-NL', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Europe/Amsterdam',
});

export function tijdstip(iso: string): string {
  return tijdstipOpmaak.format(new Date(iso));
}

const dagOpmaak = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' });

/** De kalenderdatum (JJJJ-MM-DD) van een tijdstip in Nederland, om te vergelijken met een peildatum. */
export const dagInNederland = (iso: string): string => dagOpmaak.format(new Date(iso));

/** Bij een bericht aan de aanbieder: van een poging staat de uitkomst niet vast (AUD-044). Leeg als er niet zo'n poging was. */
export const pogingZonderUitkomst = ({ uitkomstOnbekendOp: op }: { uitkomstOnbekendOp: string | null }): string =>
  op === null
    ? ''
    : ` Op ${tijdstip(op)} begon een poging om dit bericht te versturen. Het is niet bekend of het toen aankwam.`;

/** "vlietdorp" -> "Vlietdorp", zoals op het startscherm. */
export const weergavenaam = (gemeente: string): string =>
  gemeente.charAt(0).toUpperCase() + gemeente.slice(1).replace(/_/g, ' ');

/** De termijnstatus in woorden (R-002, en R-038 van jeugd), met de resterende dagen erbij. */
export function termijn({
  termijnstatus,
  resterendeDagen,
}: Pick<Werkvoorraadregel, 'termijnstatus' | 'resterendeDagen'>): string {
  // Na de eerste verstrekking loopt de termijn niet meer; de API geeft dan geen resterende dagen (besluit 9).
  if (termijnstatus === 'onderzoek uitgevoerd') return 'onderzoek uitgevoerd';
  // De gemeente wacht op een aanvulling van de aanvraag (R-090 van wmo-aanvraag, R-094 van jeugd).
  if (termijnstatus === 'staat stil') return 'staat stil, wacht op stukken';
  if (termijnstatus === null || resterendeDagen === null) return 'onbekend';
  if (termijnstatus === 'vandaag') return 'vandaag';
  if (termijnstatus === 'verstreken')
    return `verstreken, ${-resterendeDagen} ${-resterendeDagen === 1 ? 'dag' : 'dagen'} geleden`;
  return `${termijnstatus}, nog ${resterendeDagen} ${resterendeDagen === 1 ? 'dag' : 'dagen'}`;
}

/**
 * Of het onderzoek is uitgevoerd (R-013): uitgevoerd is de dag waarop de eerste versie van het verslag is
 * verstrekt; binnen de termijn of niet zegt de API, en onbekend als het einde van de termijn niet te bepalen is.
 */
export function onderzoek({ dag, binnenTermijn }: Onderzoek): string {
  if (dag === null) return 'Nog niet: er is nog geen verslag verstrekt.';
  if (binnenTermijn === 'ja') return `Uitgevoerd op ${datum(dag)}, binnen de termijn.`;
  if (binnenTermijn === 'nee') return `Uitgevoerd op ${datum(dag)}, na het einde van de termijn.`;
  return `Uitgevoerd op ${datum(dag)}. Of dat binnen de termijn was, is niet te bepalen.`;
}

/**
 * Waarom een taak er is, per soort, in woorden [P] (W7; ADR-0029, aanvulling 2026-12-05). De API geeft de soort; de
 * aanleiding volgt uit de regel die de taak maakt. Van een overdracht (R-010) zegt `aanleidingOverdracht` het; een correctieverzoek als de inwoner een correctie vraagt (R-017); een mogelijke dubbele
 * persoon bij het koppelen zonder BSN (R-006). Van die laatste niets van de persoon of de kandidaat (besluit 4).
 */
export const aanleiding: Record<Exclude<Taak['soort'], 'overdracht'>, string> = {
  'mogelijke dubbele persoon': 'Een persoon zonder BSN bij deze melding lijkt op een persoon die de gemeente al kent.',
  'besluit teruggestuurd': 'Pas het concept aan en bied het opnieuw aan.',
  'besluit opnieuw aanbieden':
    'Na het aanbieden is er iets veranderd, zoals wie er ondertekent, het product of een aanvulling van de aanvraag. Open het besluit om te zien wat, en bied het opnieuw aan.',
  'besluit versturen':
    'De beschikking is vastgesteld. Druk de brief af, verstuur hem en leg vast wanneer hij op de post ging.',
  correctieverzoek: 'De inwoner vraagt een correctie op het verslag.',
  // R-032 van wmo-aanvraag; met de aanleiding erbij: `aanleidingRetourtaak`.
  retourbericht:
    'De aanbieder keurde het toewijzingsbericht af, het retourbericht bleef uit, of het bericht is niet verzonden.',
};

/** Een overdracht ontstaat als de teamleider de melding toewijst, herverdeelt of overdraagt (R-010): van wie komt ze (AUD-067)? */
export function aanleidingOverdracht(vorige: VorigeConsulent | null): string {
  if (vorige === null) return 'De teamleider heeft deze melding aan jou toegewezen. Er was nog geen consulent.';
  return vorige.naam === null
    ? 'De teamleider heeft deze melding aan jou gegeven. De naam van de vorige consulent is niet bekend.'
    : `De teamleider heeft deze melding aan jou gegeven. De vorige consulent was ${vorige.naam}.`;
}

/** Waarom deze taak er is, met wat de API erover meegeeft. */
export function aanleidingVan(taak: Pick<MijnTaak, 'soort' | 'retourbericht' | 'vorigeConsulent'>): string {
  if (taak.soort === 'overdracht') return aanleidingOverdracht(taak.vorigeConsulent);
  if (taak.soort === 'retourbericht' && taak.retourbericht) return aanleidingRetourtaak(taak.retourbericht);
  return aanleiding[taak.soort];
}

/** Keurde de aanbieder het bericht van deze taak af? Alleen dan zijn er retourcodes (R-032). */
export const heeftAfkeur = (retourbericht: { retourcodes: string[] }): boolean => retourbericht.retourcodes.length > 0;

/**
 * De aanleiding van een taak `retourbericht` (R-032): afgekeurd met de retourcodes van de keten, uitgebleven, of niet
 * verzonden (het versturen mislukt steeds; het systeem blijft het proberen). Niets van de cliënt.
 */
export function aanleidingRetourtaak(retourbericht: {
  aanleiding: 'afgekeurd' | 'uitgebleven' | 'niet verzonden';
  retourcodes: string[];
}): string {
  // Alleen een afkeur heeft retourcodes. Kwam die na het ontstaan van de taak, dan is dat het nieuws (AUD-023).
  if (heeftAfkeur(retourbericht)) {
    return `De aanbieder keurde de toewijzing af (retourcode ${retourbericht.retourcodes.join(', ')}).`;
  }
  if (retourbericht.aanleiding === 'niet verzonden') {
    return 'De toewijzing is na drie werkdagen nog niet bij de aanbieder aangekomen: het versturen mislukt steeds. Het systeem blijft het proberen.';
  }
  if (retourbericht.aanleiding === 'uitgebleven') {
    return 'De aanbieder reageerde niet binnen drie werkdagen op de toewijzing.';
  }
  return 'De aanbieder keurde de toewijzing af.';
}

/** De taken over het conceptbesluit zelf (ADR-0037): ze leiden naar het besluit, en verdwijnen vanzelf als het is gedaan. */
export const isBesluittaak = (soort: Taak['soort']): boolean =>
  soort === 'besluit teruggestuurd' || soort === 'besluit opnieuw aanbieden' || soort === 'besluit versturen';

/**
 * De soort van een taak (ADR-0029) zoals de consulent hem leest. Van een mogelijke dubbele persoon alleen dat de taak er
 * is, niets van de kandidaat (R-006).
 */
export const taaksoort: Record<Taak['soort'], string> = {
  'mogelijke dubbele persoon': 'Mogelijke dubbele persoon',
  overdracht: 'Overdracht',
  'besluit teruggestuurd': 'Besluit teruggestuurd',
  'besluit opnieuw aanbieden': 'Besluit opnieuw aanbieden',
  'besluit versturen': 'Besluit versturen',
  correctieverzoek: 'Correctieverzoek',
  // R-032 van wmo-aanvraag: de aanbieder keurde het toewijzingsbericht af, of het retourbericht bleef uit.
  retourbericht: 'Retourbericht',
};

/** Hoe een zaak van Jeugd begon; een aanvraag van een ouder is het gewone geval en krijgt geen woord (R-111 van jeugd). */
export const beginVanJeugdwerk = (weg: 'portaal' | 'verwijzing'): string | undefined =>
  weg === 'verwijzing' ? 'na een verwijzing' : undefined;

/** De stand van een aanvraag voor jeugdhulp in een lijst; na het bekendmaken telt alleen dat nog, tot het dossier dicht is (R-043 en R-046). */
export const standVanJeugdwerk = (stand: string, bekendgemaakt: boolean): string =>
  bekendgemaakt && stand !== 'gesloten' ? 'besluit bekendgemaakt' : stand;

/** Loopt er nog een beslistermijn? Niet na het bekendmaken en niet na het sluiten van het dossier (R-038 van jeugd). */
export const termijnstandVanJeugd = (stand: string, bekendgemaakt: boolean): 'loopt' | 'geen' =>
  bekendgemaakt || stand === 'gesloten' ? 'geen' : 'loopt';
