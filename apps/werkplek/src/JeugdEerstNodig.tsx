import type { Jeugdtaak, Jeugdzaak } from './bff/jeugd';
import { wachtOpBesluit } from './bff/jeugd';
import { EerstNodig, type Punt } from './EerstNodig';
import { AndereOuderVastleggen, andereOuderHoudtTegen, BlokkadeOpheffen } from './JeugdGezag';
import type { Handelprops } from './Jeugdhandeling';
import { JEUGDTAAK, Taakactie } from './JeugdTaken';
import { puntenNaVerwijzing } from './JeugdVerwijzing';
import { WoonplaatsVastleggen, woonplaatsHoudtTegen } from './JeugdWoonplaats';
import { datum, tijdstip } from './opmaak';

// Het blok "Eerst nodig" bij een aanvraag voor jeugdhulp (AUD-060): alles wat het besluit, de bekendmaking of de toewijzing tegenhoudt,
// de open taken en een blokkade, op één plek met de knop erbij. Wat er speelt, leidt de API af (R-039, R-040, R-043 tot en met R-047 van
// jeugd); hier staat alleen hoe zwaar het weegt [P].

type Gewicht = 'aandacht' | (Punt & { soort: 'houdt tegen' })['houdt'];

const GEWICHT: Record<Jeugdtaak, Gewicht> = {
  'andere ouder': 'aandacht',
  'kind twaalf geworden': 'aandacht',
  'besluit teruggestuurd': 'het besluit',
  'besluit opnieuw aanbieden': 'het besluit',
  'besluit versturen': 'de bekendmaking',
  'gezag vaststellen': 'het besluit',
  'blokkade bij een ouder': 'het besluit',
  'buiten het platform afhandelen': 'het besluit',
  'bevoegdheid veranderd': 'aandacht',
  'bekendmaking aan de andere ouder': 'aandacht',
  'toewijzing: afgekeurd': 'de toewijzing',
  'toewijzing: uitgebleven': 'aandacht',
  'toewijzing: niet verzonden': 'de toewijzing',
  'toewijzing: gezagsdrager veranderd': 'de toewijzing',
  'toewijzing: bron niet bereikbaar': 'de toewijzing',
  'toewijzing: contactgegeven beoordelen': 'de toewijzing',
  'toewijzing: niet via het berichtenverkeer': 'aandacht',
  'toewijzing: bericht niet geldig': 'de toewijzing',
  'retourbericht na sluiten': 'aandacht',
};

/** Staat de knop in het blok, dan staat hij niet ook nog in de kaart. */
export const inHetBlok = (zaak: Jeugdzaak) => ({
  andereOuder: wachtOpBesluit(zaak) && zaak.andereOuder.houdtTegen !== null,
  woonplaats: wachtOpBesluit(zaak) && zaak.woonplaats.houdtTegen !== null,
});

const metKleineLetter = (tekst: string): string => tekst.charAt(0).toLowerCase() + tekst.slice(1);

export function JeugdEerstNodig({ zaak, onAfloop }: Handelprops) {
  const handelprops = { zaak, onAfloop };
  const blok = inHetBlok(zaak);
  const punten: Punt[] = zaak.verwijzing
    ? puntenNaVerwijzing(zaak, zaak.verwijzing, onAfloop)
    : puntenBijDeOuder(zaak, onAfloop);
  for (const taak of zaak.taken) {
    // Wat er over de andere ouder uitkwam, staat er dan al, met de reden en de knop.
    if (taak === 'andere ouder' && blok.andereOuder) continue;
    // Na een verwijzing staat het gezag er al, met wat de consulent kan doen.
    if (taak === 'gezag vaststellen' || taak === 'blokkade bij een ouder') continue;
    const gewicht = GEWICHT[taak];
    const { naam, uitleg } = JEUGDTAAK[taak];
    punten.push({
      sleutel: taak,
      ...(gewicht === 'aandacht' ? { soort: gewicht } : { soort: 'houdt tegen', houdt: gewicht }),
      naam: metKleineLetter(naam),
      tekst: uitleg,
      actie: <Taakactie taak={taak} {...handelprops} />,
    });
  }
  if (zaak.blokkade !== null) {
    punten.push({
      sleutel: 'blokkade',
      soort: 'aandacht',
      naam: 'ouder geblokkeerd',
      tekst: `De ouder die aanvroeg is geblokkeerd sinds ${tijdstip(zaak.blokkade.sinds)}, en kan in het portaal niets meer voor dit kind, ook niet bij een andere aanvraag. Reden: ${zaak.blokkade.reden}.`,
      actie: <BlokkadeOpheffen {...handelprops} />,
    });
  }
  if (zaak.verwijzing === null && zaak.kind.wordtTwaalfOp !== null && wachtOpBesluit(zaak)) {
    punten.push({
      sleutel: 'wordt twaalf',
      soort: 'informatie',
      naam: 'kind wordt twaalf',
      tekst: `Het kind wordt twaalf op ${datum(zaak.kind.wordtTwaalfOp)}. Vanaf die dag ziet de ouder de aanvraag niet meer in het portaal${zaak.instemmingPortaal ? ', en gaat het besluit per post' : ''}.`,
    });
  }
  return <EerstNodig punten={punten} />;
}

/** Het gezag van de ouder die aanvroeg, de andere ouder en de woonplaats. */
function puntenBijDeOuder(zaak: Jeugdzaak, onAfloop: Handelprops['onAfloop']): Punt[] {
  const handelprops = { zaak, onAfloop };
  const blok = inHetBlok(zaak);
  const punten: Punt[] = [];
  if (blok.woonplaats && zaak.woonplaats.houdtTegen !== null) {
    punten.push({
      sleutel: 'woonplaats',
      soort: 'houdt tegen',
      houdt: 'het besluit',
      naam: 'woonplaats van het kind',
      tekst: woonplaatsHoudtTegen(zaak.woonplaats.houdtTegen),
      actie: <WoonplaatsVastleggen {...handelprops} />,
    });
  }
  if (zaak.gezag?.inOnderzoek) {
    const gevolg = 'Zolang dat zo is, kan de ouder in het portaal niets voor dit kind';
    punten.push({
      sleutel: 'gezag',
      ...(wachtOpBesluit(zaak) ? { soort: 'houdt tegen', houdt: 'het besluit' } : { soort: 'aandacht' }),
      naam: 'gezag in onderzoek',
      tekst: `Dit gezag is volgens de bron in onderzoek. ${gevolg}${wachtOpBesluit(zaak) ? ', en kan het besluit niet worden vastgesteld' : ''}.`,
    });
  }
  if (blok.andereOuder && zaak.andereOuder.houdtTegen !== null) {
    punten.push({
      sleutel: 'andere ouder',
      soort: 'houdt tegen',
      houdt: 'het besluit',
      naam: 'andere ouder',
      tekst: andereOuderHoudtTegen(zaak.andereOuder.houdtTegen),
      actie: <AndereOuderVastleggen {...handelprops} />,
    });
  }
  return punten;
}
