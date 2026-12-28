import { leesBetalerConfiguratie } from '../gemeente/configuratie.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { BetalerOpslag } from '../inkomen/adapters/database/betaler-opslag.js';
import { NagebootstFinancieelSysteem } from '../inkomen/adapters/financieel/nagebootst-financieel-systeem.js';
import { Betaler, type Betaalverslag } from '../inkomen/application/betaler.js';
import { schrijfHartslag } from '../kennisgever/hartslag.js';
import { nuAlsTijdstip } from '../klok.js';
import { GEEN_GEMEENTE, log } from '../log/log.js';
import { leesBetalerInstellingen } from './instellingen.js';

// Het betaalproces (R-069 van inkomen; ADR-0049, optie 1B): een eigen proces met hetzelfde image als de API, met de rol betaler_<gemeente>. Elke ronde per
// gemeente de vrijgegeven betaalopdrachten. Het financiële systeem is nagebootst: er gaat geen geld ergens heen. Stopt bij SIGTERM of SIGINT na de lopende
// opdracht. De log noemt alleen gemeenten, aantallen en kenmerken, nooit een naam, rekeningnummer of bedrag (R-072).

const configuratie = leesBetalerConfiguratie(process.env);
const instellingen = leesBetalerInstellingen(process.env);
const databases = new GemeenteDatabases(configuratie);
const betaler = new Betaler(
  new BetalerOpslag(databases),
  new NagebootstFinancieelSysteem(instellingen.url),
  instellingen,
);

// Een fout buiten een ronde stopt het proces. Eerst in de log wat het was: de soort en de plek, niet de melding zelf.
for (const soort of ['uncaughtException', 'unhandledRejection'] as const) {
  process.on(soort, (fout: unknown) => {
    log.fout(GEEN_GEMEENTE, `betaler: gestopt na ${soort}`, fout);
    process.exit(1);
  });
}

let stoppen = false;
let wekken: (() => void) | undefined;
for (const signaal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signaal, () => {
    stoppen = true;
    wekken?.();
  });
}
const wacht = (seconden: number) =>
  new Promise<void>((klaar) => {
    const wekker = setTimeout(klaar, seconden * 1000);
    wekken = () => {
      clearTimeout(wekker);
      klaar();
    };
  });

/** Na de start, na elke opdracht en na elke ronde per gemeente, ook een mislukte: de probe ziet zo of de lus nog loopt. */
async function klop(): Promise<void> {
  if (instellingen.hartslag === undefined) return;
  try {
    await schrijfHartslag(instellingen.hartslag, Date.now());
  } catch (fout) {
    log.fout(GEEN_GEMEENTE, 'hartslag schrijven mislukt', fout);
  }
}

const aantallen = (v: Betaalverslag) =>
  `aangeboden ${v.aangeboden}, onbekend ${v.onbekend}, bijgewerkt ${v.bijgewerkt}, niet bekend ${v.nietBekend}, gevonden ${v.gevonden}`;

await klop();
log.info(
  GEEN_GEMEENTE,
  `betaler: elke ${instellingen.intervalSeconden} s, gemeenten ${configuratie.gemeenten.map((g) => g.gemeente).join(', ')}; het financiële systeem is nagebootst`,
);
let eerste = true;
while (!stoppen) {
  for (const { gemeente } of configuratie.gemeenten) {
    try {
      const verslag = await betaler.ronde(gemeente, nuAlsTijdstip, klop, () => stoppen);
      const iets =
        verslag.aangeboden + verslag.onbekend + verslag.bijgewerkt + verslag.nietBekend + verslag.gevonden > 0;
      if (eerste || iets) log.info(gemeente, `${eerste ? 'eerste ' : ''}ronde klaar (${aantallen(verslag)})`);
      if (verslag.geenAntwoord) {
        log.waarschuwing(gemeente, 'ronde gestopt: geen antwoord van het financiële systeem');
      }
      for (const { kenmerk, fout } of verslag.onverwacht) log.fout(gemeente, `betaling ${kenmerk} mislukt`, fout);
    } catch (fout) {
      // De volgende ronde probeert het opnieuw; wat er staat, staat in de database.
      log.fout(gemeente, 'ronde mislukt', fout);
    }
    await klop();
  }
  eerste = false;
  if (!stoppen) await wacht(instellingen.intervalSeconden);
}

await databases.onModuleDestroy();
log.info(GEEN_GEMEENTE, 'betaler: gestopt');
