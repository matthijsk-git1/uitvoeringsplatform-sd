import { Link } from '@nl-design-system-candidate/link-react/css';
import { type Bijstandszaak, bijstandsaanvraagscherm, type Opgave } from './bff/inkomen';
import { EerstNodig, type Punt } from './EerstNodig';
import { hoofdletter } from './Jeugdhandeling';
import { datum } from './opmaak';
import { aanvulstand, BUITEN_DE_ROUTE, isVastgesteld, ontbrekend, opsomming } from './opmaak-bijstand';

// Het blok "Eerst nodig" bij een aanvraag voor bijzondere bijstand (AUD-060): wat het besluit, de bekendmaking of de betaling tegenhoudt, en wat er na het
// besluit nog te doen is. Wat er speelt, leidt de API af (R-062, R-063 en R-068 tot en met R-071 van inkomen); hier staat alleen hoe zwaar het weegt [P].

/** Buiten de route wijst het systeem niets af (R-062): een mens behandelt de aanvraag, en de termijn loopt door. */
export function puntBuitenDeRoute(redenen: Bijstandszaak['buitenDeRoute']): Punt[] {
  if (redenen.length === 0) return [];
  return [
    {
      sleutel: 'buiten de route',
      soort: 'aandacht',
      naam: 'deze aanvraag past niet in de route',
      tekst: `${redenen.map((r) => BUITEN_DE_ROUTE[r]).join(' ')} Behandel haar buiten dit systeem; de termijn loopt door. Dit is geen reden om haar af te wijzen.`,
    },
  ];
}

/** De betaling kwam terug, of het financiële systeem weigerde het rekeningnummer (R-069). */
export const puntRekeningnummer = (actie?: Punt['actie']): Punt => ({
  sleutel: 'rekeningnummer',
  soort: 'houdt tegen',
  houdt: 'de betaling',
  naam: 'ander rekeningnummer nodig',
  tekst: 'De inwoner heeft het geld niet gekregen. Vraag de inwoner om een ander rekeningnummer.',
  actie,
});

function puntBijDeStukken({ aanvulling, besluit }: Bijstandszaak, naarBesluit: Punt['actie']): Punt[] {
  if (aanvulling?.stand === 'wacht') {
    return [{ sleutel: 'stukken', soort: 'informatie', naam: 'wacht op stukken', tekst: aanvulstand(aanvulling) }];
  }
  const nogTeBeslissen = besluit === 'geen concept' || besluit === 'concept' || besluit === 'teruggestuurd';
  if (aanvulling?.stand !== 'termijn verstreken' || !nogTeBeslissen) return [];
  const stukken = aanvulling.stukken.filter((s) => s.ontvangenOp === null).map((s) => s.soort);
  return [
    {
      sleutel: 'stukken',
      soort: 'aandacht',
      naam: 'gevraagde stukken kwamen niet',
      tekst: `${hoofdletter(ontbrekend(stukken))}. De inwoner kon dit sturen tot en met ${datum(aanvulling.uiterlijk)}. Beslis met wat er is, of stel voor om de aanvraag niet te behandelen.`,
      actie: naarBesluit,
    },
  ];
}

const OPGAVE: Readonly<Record<Opgave, string>> = {
  'opgave woonsituatie': 'met wie de inwoner woont',
  'opgave vermogen': 'het vermogen',
  'opgave rekeningnummer': 'het rekeningnummer',
  'toestemming partner': 'of de partner het eens is met de aanvraag',
};

/** Een aanvraag op papier zei niet alles (R-097), of de partner antwoordde nog niet (R-098). Invullen doet niemand voor de inwoner: de consulent vraagt erom. */
function puntOnbekend(zaak: Bijstandszaak): Punt[] {
  const { ontbrekendeOpgaven: open, aanvulling, id } = zaak;
  if (open.length === 0 || zaak.buitenDeRoute.length > 0 || isVastgesteld(zaak)) return [];
  const adres = bijstandsaanvraagscherm(id);
  const alleenRekening = open.every((o) => o === 'opgave rekeningnummer');
  return [
    {
      sleutel: 'onbekend',
      soort: 'aandacht',
      naam: 'de aanvraag zegt niet alles',
      tekst: `Nog niet bekend: ${opsomming(open.map((o) => OPGAVE[o]))}. ${aanvulling === null ? 'Vraag de inwoner erom en leg het antwoord daarna vast.' : 'Leg het vast zodra de inwoner antwoordt.'}`,
      actie: (
        <Link href={`${adres}/${alleenRekening ? 'betaling' : 'beoordeling'}`}>
          {alleenRekening ? 'Naar de betaling' : 'Naar de beoordeling'}
        </Link>
      ),
    },
  ];
}

export function BijstandEerstNodig({ zaak }: { zaak: Bijstandszaak }) {
  const naarBesluit = <Link href={`${bijstandsaanvraagscherm(zaak.id)}/besluit`}>Naar het besluit</Link>;
  const punten: Punt[] = [
    ...puntBuitenDeRoute(zaak.buitenDeRoute),
    ...puntOnbekend(zaak),
    ...puntBijDeStukken(zaak, zaak.buitenDeRoute.length === 0 ? naarBesluit : undefined),
  ];
  if (zaak.besluit === 'teruggestuurd') {
    punten.push({
      sleutel: 'teruggestuurd',
      soort: 'houdt tegen',
      houdt: 'het besluit',
      naam: 'besluit teruggestuurd',
      tekst: 'Lees waarom, pas het aan en bied het opnieuw aan. De beslistermijn loopt door.',
      actie: naarBesluit,
    });
  }
  if (zaak.besluit === 'vastgesteld, nog te versturen') {
    punten.push({
      sleutel: 'versturen',
      soort: 'houdt tegen',
      houdt: 'de bekendmaking',
      naam: 'brief nog niet verstuurd',
      tekst: 'Stuur de brief per post en leg vast op welke dag. Pas dan is het besluit bekendgemaakt.',
      actie: naarBesluit,
    });
  }
  if (zaak.rekeningnummerNodig) {
    punten.push(
      puntRekeningnummer(<Link href={`${bijstandsaanvraagscherm(zaak.id)}/betaling`}>Naar de betaling</Link>),
    );
  }
  if (zaak.vervolgNodig) {
    punten.push({
      sleutel: 'vervolg',
      soort: 'aandacht',
      naam: 'wijziging na het besluit',
      tekst:
        'De eigen bijdrage of de toevoeging veranderde na het besluit, er kwam een stuk binnen, of een later besluit moet nog op de post.',
      actie: <Link href={`${bijstandsaanvraagscherm(zaak.id)}/vervolg`}>Naar de wijziging</Link>,
    });
  }
  if (zaak.sluitenNodig) {
    punten.push({
      sleutel: 'sluiten',
      soort: 'informatie',
      naam: 'dossier te sluiten',
      tekst: 'Er staat al een maand niets meer open.',
      actie: <Link href={`${bijstandsaanvraagscherm(zaak.id)}/dossier`}>Naar het dossier</Link>,
    });
  }
  return <EerstNodig punten={punten} />;
}
