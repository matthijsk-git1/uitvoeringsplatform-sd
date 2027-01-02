import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Foutgrens } from '@uitvoeringsplatform/design-system/foutgrens';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { type ReactNode, useEffect, useState } from 'react';
import { Schermkop } from './Schermkop';
import { leesPad, leesPeildatum, metPeildatum, type Padparameters } from './adres';
import { haalIk, type Ik, logUit } from './bff/ik';
import { AfgerondScherm } from './AfgerondScherm';
import { AfwezigheidScherm } from './AfwezigheidScherm';
import { BeheerAanbodScherm } from './BeheerAanbodScherm';
import { BeheerBeleidScherm } from './BeheerBeleidScherm';
import { BeheerControlesScherm } from './BeheerControlesScherm';
import { BeheerGebruikScherm } from './BeheerGebruikScherm';
import { BeheerInrichtingScherm } from './BeheerInrichtingScherm';
import { BeheerOndertekeningScherm } from './BeheerOndertekeningScherm';
import { BeheerScherm } from './BeheerScherm';
import { BeheerSignaalgrenzenScherm } from './BeheerSignaalgrenzenScherm';
import { BeheerTeamScherm } from './BeheerTeamScherm';
import { BeheerVerdeelregelScherm } from './BeheerVerdeelregelScherm';
import { BeheerWijkenScherm } from './BeheerWijkenScherm';
import { BesluitenScherm, BesluitScherm } from './BesluitenScherm';
import { BesluitVoorbereidenScherm } from './BesluitVoorbereidenScherm';
import { BijstandbeoordelingScherm } from './BijstandbeoordelingScherm';
import { BijstandaansluitingScherm } from './BijstandaansluitingScherm';
import { BijstandbetaalstopScherm } from './BijstandbetaalstopScherm';
import { BijstandbetalingScherm } from './BijstandbetalingScherm';
import { BijstanddossierScherm } from './BijstanddossierScherm';
import { BijstandvervolgScherm } from './BijstandvervolgScherm';
import { BijstandvervolgbesluitScherm } from './BijstandvervolgbesluitScherm';
import { BijstandbetalingenScherm } from './BijstandbetalingenScherm';
import { BijstandbesluitScherm } from './BijstandbesluitScherm';
import { BijstandbesluitenScherm } from './BijstandbesluitenScherm';
import { BijstandVaststellenScherm } from './BijstandVaststellenScherm';
import { BijstandberekeningScherm } from './BijstandberekeningScherm';
import { BijstandswerkvoorraadScherm } from './BijstandswerkvoorraadScherm';
import { BijstandszaakScherm } from './BijstandszaakScherm';
import { BijstandteamScherm } from './BijstandteamScherm';
import { BijstandvernietigingslijstScherm } from './BijstandvernietigingslijstScherm';
import { ContactmomentScherm } from './ContactmomentScherm';
import { type Doel, Doelbalk, DOELEN } from './Doelbalk';
import { TELROLLEN, useGebruik } from './gebruik';
import { GoedkeurenScherm } from './GoedkeurenScherm';
import { DocumentenScherm } from './DocumentenScherm';
import { JeugdbeoordelingScherm } from './JeugdbeoordelingScherm';
import { JeugdbesluitenScherm } from './JeugdbesluitenScherm';
import { JeugdbesluitScherm } from './JeugdbesluitScherm';
import { JeugddocumentenScherm } from './JeugddocumentenScherm';
import { JeugdteamScherm } from './JeugdteamScherm';
import { JeugdVaststellenScherm } from './JeugdVaststellenScherm';
import { JeugdwerkvoorraadScherm } from './JeugdwerkvoorraadScherm';
import { JeugdverwijzingScherm } from './JeugdverwijzingScherm';
import { JeugdzaakeindeScherm } from './JeugdzaakeindeScherm';
import { JeugdzaakScherm } from './JeugdzaakScherm';
import { Kop } from './Kop';
import { OverdragenScherm } from './OverdragenScherm';
import { PapierenAanvraagScherm } from './PapierenAanvraagScherm';
import { type Inlogmelding, Startscherm } from './Startscherm';
import { StappenScherm } from './StappenScherm';
import { TakenScherm } from './TakenScherm';
import { TeamwerkvoorraadScherm } from './TeamwerkvoorraadScherm';
import { VernietigingslijstScherm } from './VernietigingslijstScherm';
import { VerslagScherm } from './VerslagScherm';
import { WerkvoorraadScherm } from './WerkvoorraadScherm';
import { AFGEROND_ANKER, leesTermijnkeuze } from './werkvoorraadselectie';
import { useSessieVerlopen } from './sessie';
import { useStoringsnummer } from './storing';
import { leesZaakdoel } from './zaakdoel';
import { ZaakeindeScherm } from './ZaakeindeScherm';
import { ZaakScherm } from './ZaakScherm';
import { ZakenInStapScherm } from './ZakenInStapScherm';
import './werkplek.css';

function leesInlogmelding(zoek: string): Inlogmelding {
  const waarde = new URLSearchParams(zoek).get('inloggen');
  return waarde === 'mislukt' || waarde === 'geweigerd' ? waarde : null;
}

/** Een scherm na het inloggen: welk pad, voor welke rol, met welk doel in de audit (`./Doelbalk.tsx`). */
interface Scherm {
  pad: string;
  /**
   * De rol die het scherm nodig heeft om iets te tonen, of `null`: dan beslist de API. Een scherm dat de API
   * om één melding vraagt, heeft geen rol: wie het adres opent zonder toegang, krijgt van de API 404 met een
   * auditregel, en het scherm zegt "niet gevonden" (ADR-0020; plan van aanpak, keuze 6).
   */
  rol: string | null;
  doel: Doel;
  /** Het pad van de link in de kop die bij dit scherm hoort (`./Kop.tsx`); meestal het eigen pad. */
  kop: string;
  /** Het scherm voor dit adres, of undefined als het pad niet past. */
  bij(pad: string, peildatum: string | undefined, ik: Ik): ReactNode | undefined;
}

function scherm<P extends string>(
  pad: P,
  rol: string | null,
  doel: Doel,
  toon: (adres: { parameters: Padparameters<P>; peildatum: string | undefined; ik: Ik }) => ReactNode,
  kop: string = pad,
): Scherm {
  return {
    pad,
    rol,
    doel,
    kop,
    bij(huidig, peildatum, ik) {
      const parameters = leesPad(pad, huidig);
      return parameters && toon({ parameters, peildatum, ik });
    },
  };
}

/** De teruglink op de zaak gaat altijd naar het eigen startscherm. Alleen een consulent heeft een termijnkeuze. */
function startschermVan(ik: Ik, peildatum: string | undefined) {
  const href = metPeildatum('/', peildatum);
  if (ik.rollen.includes('consulent')) {
    if (window.location.hash === AFGEROND_ANKER)
      return { href: metPeildatum('/afgerond', peildatum), naam: 'Afgerond' };
    const keuze = leesTermijnkeuze(window.location.hash);
    if (keuze.anker) return { href: href + keuze.anker, naam: keuze.label };
    return { href, naam: 'de werkvoorraad' };
  }
  return { href, naam: ik.rollen.includes('teamleider') ? 'de teamwerkvoorraad' : 'de werkvoorraad' };
}

const teamwerkvoorraad = ({ peildatum }: { peildatum: string | undefined }) => (
  <TeamwerkvoorraadScherm peildatum={peildatum} />
);

// De schermen van de werkplek, zonder router: een nieuw scherm is één regel. Het eerste scherm dat past op het pad
// en op je rollen, wint.
const SCHERMEN: readonly Scherm[] = [
  scherm('/', 'consulent', DOELEN.werkvoorraad, ({ peildatum }) => <WerkvoorraadScherm peildatum={peildatum} />),
  // De eigen afgeronde meldingen, nog zes weken (R-004): een tabblad van de werkvoorraad met een eigen raadpleging.
  scherm('/afgerond', 'consulent', DOELEN.afgerond, ({ peildatum }) => <AfgerondScherm peildatum={peildatum} />, '/'),
  scherm('/taken', 'consulent', DOELEN.taken, ({ peildatum }) => <TakenScherm peildatum={peildatum} />),
  // Met alleen de rol teamleider is de teamwerkvoorraad het startscherm (plan van aanpak, keuze 5).
  scherm('/', 'teamleider', DOELEN.teamwerkvoorraad, teamwerkvoorraad, '/team'),
  scherm('/team', 'teamleider', DOELEN.teamwerkvoorraad, teamwerkvoorraad),
  // Waar ligt het werk (R-083, ADR-0053): een tabblad van de teamwerkvoorraad met alleen aantallen, en per stap de zaken.
  scherm(
    '/team/waar-ligt-het-werk',
    'teamleider',
    DOELEN.stappen,
    ({ peildatum }) => <StappenScherm domein="Wmo" peildatum={peildatum} />,
    '/team',
  ),
  scherm(
    '/team/waar-ligt-het-werk/:team/:stap',
    'teamleider',
    DOELEN.zakenInStap,
    ({ parameters, peildatum }) => (
      <ZakenInStapScherm domein="Wmo" team={parameters.team} stap={parameters.stap} peildatum={peildatum} />
    ),
    '/team',
  ),
  scherm('/team/overdragen', 'teamleider', DOELEN.overdragen, ({ peildatum }) => (
    <OverdragenScherm domein="Wmo" peildatum={peildatum} />
  )),
  // Afwezigheid (R-009, AUD-069): alleen bij de Wmo, want alleen daar wijst het systeem zelf toe.
  scherm('/team/afwezigheid', 'teamleider', DOELEN.afwezigheid, ({ peildatum }) => (
    <AfwezigheidScherm peildatum={peildatum} />
  )),
  // De vernietigingslijst (R-035, ADR-0041): alleen de vaste velden, met het doel `bewaartermijn bewaken`.
  scherm('/vernietigingslijst', 'teamleider', DOELEN.vernietigingslijst, ({ peildatum }) => (
    <VernietigingslijstScherm peildatum={peildatum} />
  )),
  scherm('/meldingen/:id', null, DOELEN.zaak, ({ parameters, peildatum, ik }) => (
    <ZaakScherm id={parameters.id} peildatum={peildatum} terugNaar={startschermVan(ik, peildatum)} />
  )),
  scherm('/meldingen/:id/verslag', null, DOELEN.verslag, ({ parameters, peildatum }) => (
    <VerslagScherm id={parameters.id} peildatum={peildatum} />
  )),
  scherm('/meldingen/:id/documenten', null, DOELEN.documenten, ({ parameters, peildatum }) => (
    <DocumentenScherm id={parameters.id} peildatum={peildatum} />
  )),
  scherm('/meldingen/:id/besluit', null, DOELEN.besluitVoorbereiden, ({ parameters, peildatum }) => (
    <BesluitVoorbereidenScherm id={parameters.id} peildatum={peildatum} />
  )),
  // Doorsturen, of sluiten zonder besluit (R-091 en R-092 van wmo-aanvraag).
  scherm('/meldingen/:id/einde', null, DOELEN.zaakeinde, ({ parameters, peildatum }) => (
    <ZaakeindeScherm id={parameters.id} peildatum={peildatum} />
  )),
  // Besluiten (PL6): voor de toetser en de besluitvormer, elk met het doel van de eigen rol. Wie beide rollen heeft,
  // krijgt de eerste regel; de balk noemt daar ook het tweede doel.
  scherm('/besluiten', 'toetser', DOELEN.besluitToetsen, () => <BesluitenScherm />),
  scherm('/besluiten', 'besluitvormer', DOELEN.besluitNemen, () => <BesluitenScherm />),
  scherm(
    '/besluiten/:aanvraag',
    'toetser',
    DOELEN.besluitToetsen,
    ({ parameters, ik }) => <BesluitScherm aanvraag={parameters.aanvraag} ik={ik} />,
    '/besluiten',
  ),
  scherm(
    '/besluiten/:aanvraag',
    'besluitvormer',
    DOELEN.besluitNemen,
    ({ parameters, ik }) => <BesluitScherm aanvraag={parameters.aanvraag} ik={ik} />,
    '/besluiten',
  ),
  scherm('/contactmoment', 'consulent', DOELEN.contactmoment, () => <ContactmomentScherm />),
  // Jeugd (R-041 van jeugd, ADR-0042): een eigen pad per scherm, en nooit een lijst met beide domeinen. Wie alleen een
  // rol van Jeugd heeft, begint hier; wie in beide werkt, begint bij de Wmo en wisselt in de kop. De zaak heeft geen rol:
  // de API beslist, met een auditregel.
  scherm('/', 'jeugdconsulent', DOELEN.jeugdwerkvoorraad, () => <JeugdwerkvoorraadScherm />, '/jeugd'),
  scherm('/jeugd', 'jeugdconsulent', DOELEN.jeugdwerkvoorraad, () => <JeugdwerkvoorraadScherm />),
  scherm('/', 'jeugdteamleider', DOELEN.jeugdteam, () => <JeugdteamScherm />, '/jeugd/team'),
  scherm('/jeugd/team', 'jeugdteamleider', DOELEN.jeugdteam, () => <JeugdteamScherm />),
  scherm(
    '/jeugd/team/waar-ligt-het-werk',
    'jeugdteamleider',
    DOELEN.jeugdstappen,
    () => <StappenScherm domein="Jeugd" />,
    '/jeugd/team',
  ),
  scherm(
    '/jeugd/team/waar-ligt-het-werk/:team/:stap',
    'jeugdteamleider',
    DOELEN.jeugdzakenInStap,
    ({ parameters }) => <ZakenInStapScherm domein="Jeugd" team={parameters.team} stap={parameters.stap} />,
    '/jeugd/team',
  ),
  scherm('/jeugd/team/overdragen', 'jeugdteamleider', DOELEN.jeugdOverdragen, ({ peildatum }) => (
    <OverdragenScherm domein="Jeugd" peildatum={peildatum} />
  )),
  scherm('/jeugd/aanvragen/:id', null, DOELEN.jeugdzaak, ({ parameters }) => <JeugdzaakScherm id={parameters.id} />),
  scherm('/jeugd/aanvragen/:id/beoordeling', null, DOELEN.jeugdbeoordeling, ({ parameters }) => (
    <JeugdbeoordelingScherm id={parameters.id} />
  )),
  // Na een verwijzing van een arts komt de toets in de plaats van de beoordeling (R-113 van jeugd, ADR-0058).
  scherm('/jeugd/aanvragen/:id/verwijzing', null, DOELEN.jeugdverwijzing, ({ parameters }) => (
    <JeugdverwijzingScherm id={parameters.id} />
  )),
  scherm('/jeugd/aanvragen/:id/documenten', null, DOELEN.jeugddocumenten, ({ parameters }) => (
    <JeugddocumentenScherm id={parameters.id} />
  )),
  scherm('/jeugd/aanvragen/:id/besluit', null, DOELEN.jeugdbesluitVoorbereiden, ({ parameters }) => (
    <JeugdbesluitScherm id={parameters.id} />
  )),
  scherm('/jeugd/aanvragen/:id/einde', null, DOELEN.jeugdzaakeinde, ({ parameters }) => (
    <JeugdzaakeindeScherm id={parameters.id} />
  )),
  scherm('/', 'jeugdbesluitvormer', DOELEN.jeugdbesluitNemen, () => <JeugdbesluitenScherm />, '/jeugd/besluiten'),
  scherm('/jeugd/besluiten', 'jeugdbesluitvormer', DOELEN.jeugdbesluitNemen, () => <JeugdbesluitenScherm />),
  scherm(
    '/jeugd/besluiten/:id',
    'jeugdbesluitvormer',
    DOELEN.jeugdbesluitNemen,
    ({ parameters }) => <JeugdVaststellenScherm id={parameters.id} />,
    '/jeugd/besluiten',
  ),
  // Bijzondere bijstand (R-072 van inkomen, ADR-0050): zoals bij Jeugd een eigen pad per scherm, en nooit een lijst met een ander domein.
  scherm('/', 'inkomensconsulent', DOELEN.bijstandswerkvoorraad, () => <BijstandswerkvoorraadScherm />, '/bijstand'),
  scherm('/bijstand', 'inkomensconsulent', DOELEN.bijstandswerkvoorraad, () => <BijstandswerkvoorraadScherm />),
  scherm('/', 'inkomensteamleider', DOELEN.bijstandteam, () => <BijstandteamScherm />, '/bijstand/team'),
  scherm('/bijstand/team', 'inkomensteamleider', DOELEN.bijstandteam, () => <BijstandteamScherm />),
  scherm(
    '/bijstand/team/waar-ligt-het-werk',
    'inkomensteamleider',
    DOELEN.bijstandsstappen,
    () => <StappenScherm domein="Bijzondere bijstand" />,
    '/bijstand/team',
  ),
  scherm(
    '/bijstand/team/waar-ligt-het-werk/:team/:stap',
    'inkomensteamleider',
    DOELEN.bijstandszakenInStap,
    ({ parameters }) => (
      <ZakenInStapScherm domein="Bijzondere bijstand" team={parameters.team} stap={parameters.stap} />
    ),
    '/bijstand/team',
  ),
  scherm('/bijstand/vernietigingslijst', 'inkomensteamleider', DOELEN.bijstandsvernietigingslijst, () => (
    <BijstandvernietigingslijstScherm />
  )),
  // Een aanvraag op papier aannemen (R-097 van inkomen): elke rol met het eigen doel, want daaruit volgt wie de inwoner ziet.
  scherm('/bijstand/papieren-aanvraag', 'inkomensconsulent', DOELEN.papierenAanvraag, () => <PapierenAanvraagScherm />),
  scherm('/bijstand/papieren-aanvraag', 'inkomensteamleider', DOELEN.papierenAanvraagAlsTeamleider, () => (
    <PapierenAanvraagScherm />
  )),
  scherm('/bijstand/aanvragen/:id', null, DOELEN.bijstandszaak, ({ parameters }) => (
    <BijstandszaakScherm id={parameters.id} />
  )),
  scherm('/bijstand/aanvragen/:id/beoordeling', null, DOELEN.bijstandsbeoordeling, ({ parameters }) => (
    <BijstandbeoordelingScherm id={parameters.id} />
  )),
  scherm('/bijstand/aanvragen/:id/berekening', null, DOELEN.bijstandsberekening, ({ parameters }) => (
    <BijstandberekeningScherm id={parameters.id} />
  )),
  scherm('/bijstand/aanvragen/:id/besluit', null, DOELEN.bijstandsbesluitVoorbereiden, ({ parameters }) => (
    <BijstandbesluitScherm id={parameters.id} />
  )),
  scherm('/bijstand/aanvragen/:id/betaling', null, DOELEN.bijstandsrekening, ({ parameters }) => (
    <BijstandbetalingScherm id={parameters.id} />
  )),
  scherm('/bijstand/aanvragen/:id/vervolg', null, DOELEN.bijstandsvervolg, ({ parameters }) => (
    <BijstandvervolgScherm id={parameters.id} />
  )),
  scherm('/bijstand/aanvragen/:id/vervolgbesluit', null, DOELEN.bijstandsvervolgbesluit, ({ parameters }) => (
    <BijstandvervolgbesluitScherm id={parameters.id} />
  )),
  scherm('/bijstand/aanvragen/:id/dossier', null, DOELEN.bijstandsdossier, ({ parameters }) => (
    <BijstanddossierScherm id={parameters.id} />
  )),
  scherm(
    '/',
    'inkomensbesluitvormer',
    DOELEN.bijstandsbesluitNemen,
    () => <BijstandbesluitenScherm />,
    '/bijstand/besluiten',
  ),
  scherm('/bijstand/besluiten', 'inkomensbesluitvormer', DOELEN.bijstandsbesluitNemen, () => (
    <BijstandbesluitenScherm />
  )),
  scherm(
    '/bijstand/besluiten/:id',
    'inkomensbesluitvormer',
    DOELEN.bijstandsbesluitNemen,
    ({ parameters }) => <BijstandVaststellenScherm id={parameters.id} />,
    '/bijstand/besluiten',
  ),
  scherm(
    '/',
    'uitkeringsadministrateur',
    DOELEN.bijstandBetalen,
    () => <BijstandbetalingenScherm />,
    '/bijstand/betalingen',
  ),
  scherm('/bijstand/betalingen', 'uitkeringsadministrateur', DOELEN.bijstandBetalen, () => (
    <BijstandbetalingenScherm />
  )),
  scherm('/bijstand/aansluiting', 'uitkeringsadministrateur', DOELEN.bijstandBetalen, () => (
    <BijstandaansluitingScherm />
  )),
  scherm(
    '/bijstand/betaalstop',
    'uitkeringsadministrateur',
    DOELEN.bijstandBetalen,
    () => <BijstandbetaalstopScherm />,
    '/bijstand/betalingen',
  ),
  // Met de rol beheerder (en nooit een andere dan goedkeurder, BH2 en R-079) is Beheer het startscherm (R-023, ADR-0035).
  scherm('/', 'beheerder', DOELEN.beheer, () => <BeheerScherm />, '/beheer'),
  scherm('/beheer', 'beheerder', DOELEN.beheer, () => <BeheerScherm />),
  scherm('/beheer/inrichting', 'beheerder', DOELEN.beheerInrichting, () => <BeheerInrichtingScherm />),
  scherm(
    '/beheer/inrichting/aanbod',
    'beheerder',
    DOELEN.beheerAanbod,
    () => <BeheerAanbodScherm />,
    '/beheer/inrichting',
  ),
  scherm(
    '/beheer/inrichting/ondertekening/:domein',
    'beheerder',
    DOELEN.beheerOndertekening,
    ({ parameters }) => <BeheerOndertekeningScherm domein={parameters.domein} />,
    '/beheer/inrichting',
  ),
  scherm(
    '/beheer/inrichting/beleid',
    'beheerder',
    DOELEN.beheerBeleid,
    () => <BeheerBeleidScherm />,
    '/beheer/inrichting',
  ),
  scherm(
    '/beheer/inrichting/controles',
    'beheerder',
    DOELEN.beheerControles,
    () => <BeheerControlesScherm />,
    '/beheer/inrichting',
  ),
  scherm(
    '/beheer/inrichting/gebruik',
    'beheerder',
    DOELEN.beheerGebruik,
    () => <BeheerGebruikScherm />,
    '/beheer/inrichting',
  ),
  scherm(
    '/beheer/inrichting/signaalgrenzen',
    'beheerder',
    DOELEN.beheerSignaalgrenzen,
    () => <BeheerSignaalgrenzenScherm />,
    '/beheer/inrichting',
  ),
  scherm(
    '/beheer/inrichting/verdeelregel/:team',
    'beheerder',
    DOELEN.beheerVerdeelregel,
    ({ parameters }) => <BeheerVerdeelregelScherm team={parameters.team} />,
    '/beheer/inrichting',
  ),
  scherm(
    '/beheer/inrichting/wijken',
    'beheerder',
    DOELEN.beheerWijken,
    () => <BeheerWijkenScherm />,
    '/beheer/inrichting',
  ),
  // Wie alleen goedkeurt, begint bij de voorstellen; wie ook beheert, bij de teams (R-079, ADR-0052).
  scherm('/', 'goedkeurder', DOELEN.beheerGoedkeuren, () => <GoedkeurenScherm />, '/beheer/goedkeuren'),
  scherm('/beheer/goedkeuren', 'goedkeurder', DOELEN.beheerGoedkeuren, () => <GoedkeurenScherm />),
  scherm(
    '/beheer/teams/:team',
    'beheerder',
    DOELEN.beheerTeam,
    ({ parameters }) => <BeheerTeamScherm id={parameters.team} />,
    '/beheer',
  ),
];

const NAAR_HET_BEGIN = (
  <Paragraph>
    <Link href="/">Naar het begin van de werkplek</Link>
  </Paragraph>
);

const VASTGELOPEN = (
  <>
    <Mededeling soort="fout" rol="alert">
      Dit scherm kan nu niet worden getoond. Vernieuw de pagina om het opnieuw te proberen.
    </Mededeling>
    {NAAR_HET_BEGIN}
  </>
);

/**
 * Boven elk scherm en blijft in beeld: een verlopen sessie, en het nummer van een storing. Live-gebieden die er al staan, zodat een
 * schermlezer de tekst voorleest. Het nummer wacht tot de schermlezer klaar is met wat het scherm zelf over de fout zegt.
 */
function Meldingen() {
  const verlopen = useSessieVerlopen();
  const verzoeknummer = useStoringsnummer();
  return (
    <div className="uitvoeringsplatform-blijft-in-beeld">
      <div aria-live="assertive">
        {verlopen && (
          <Mededeling soort="fout">
            <p>
              Je sessie is verlopen. Laat deze pagina open,{' '}
              <Link href="/" target="_blank" rel="noopener">
                log opnieuw in in een nieuw tabblad
              </Link>{' '}
              en probeer het daarna hier opnieuw.
            </p>
          </Mededeling>
        )}
      </div>
      <div aria-live="polite">
        {verzoeknummer !== undefined && (
          <Mededeling>
            <p>
              Er ging iets mis. Gaat het steeds mis? Geef dan dit verzoeknummer door aan je beheerder: {verzoeknummer}
            </p>
          </Mededeling>
        )}
      </div>
    </div>
  );
}

type Stand = { soort: 'laden' } | { soort: 'uitgelogd' } | { soort: 'ingelogd'; ik: Ik } | { soort: 'fout' };

/** De werkplek. `navigeer` is te vervangen in tests; standaard een volledige navigatie. */
export function App({ navigeer = (url: string) => window.location.assign(url) }: { navigeer?: (url: string) => void }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });

  useEffect(() => {
    haalIk().then(
      (ik) => zetStand(ik ? { soort: 'ingelogd', ik } : { soort: 'uitgelogd' }),
      () => zetStand({ soort: 'fout' }),
    );
  }, []);

  async function uitloggen() {
    navigeer(await logUit());
  }

  const pad = window.location.pathname;
  const peildatum = leesPeildatum(window.location.search);
  const keuze = stand.soort === 'ingelogd' ? kies(stand.ik, pad, peildatum) : undefined;

  return (
    <>
      {stand.soort === 'ingelogd' && (
        <Kop
          ik={stand.ik}
          pad={keuze?.soort === 'scherm' ? keuze.scherm.kop : pad}
          peildatum={peildatum}
          onUitloggen={() => void uitloggen()}
        />
      )}
      <Meldingen />
      <main>
        {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
        {stand.soort === 'fout' && (
          <Paragraph role="alert">De werkplek is nu niet bereikbaar. Probeer het later opnieuw.</Paragraph>
        )}
        {stand.soort === 'uitgelogd' && (
          <Startscherm
            inlogmelding={leesInlogmelding(window.location.search)}
            opEenAdres={pad !== '/'}
            zaakdoel={leesZaakdoel(pad)}
          />
        )}
        {stand.soort === 'ingelogd' && keuze && (
          <Foutgrens bijFout={VASTGELOPEN}>
            <Ingelogd ik={stand.ik} keuze={keuze} pad={pad} />
          </Foutgrens>
        )}
      </main>
    </>
  );
}

/** Welk scherm bij dit pad en deze rollen hoort; of dat het pad wel bestaat, maar niet voor jouw rollen. */
type Keuze = { soort: 'scherm'; scherm: Scherm; inhoud: ReactNode } | { soort: 'geen rol' } | { soort: 'onbekend' };

function kies(ik: Ik, pad: string, peildatum: string | undefined): Keuze {
  let bestaat = false;
  for (const s of SCHERMEN) {
    const inhoud = s.bij(pad, peildatum, ik);
    if (inhoud === undefined) continue;
    bestaat = true;
    if (s.rol === null || ik.rollen.includes(s.rol)) return { soort: 'scherm', scherm: s, inhoud };
  }
  return bestaat ? { soort: 'geen rol' } : { soort: 'onbekend' };
}

/** De naam waaronder een scherm telt (R-087): het pad, en bij een startscherm het pad in de kop. Alleen een scherm van een rol uit een team telt mee. */
function schermnaam({ pad, kop, rol }: Scherm): string | undefined {
  if (rol !== null && !TELROLLEN.includes(rol)) return undefined;
  return pad === '/' ? kop : pad;
}

/** Het gekozen scherm met de doelbalk erboven; of waarom er geen scherm is. */
function Ingelogd({ ik, keuze, pad }: { ik: Ik; keuze: Keuze; pad: string }) {
  const telt = useGebruik(ik, keuze.soort === 'scherm' ? schermnaam(keuze.scherm) : undefined);
  if (keuze.soort === 'geen rol') {
    // Zonder rol voor het scherm vraagt de werkplek de API niets; de API zou weigeren (403). Zonder rol consulent of
    // teamleider is er geen startscherm.
    const start = leesPad('/', pad) !== undefined;
    return (
      <>
        <Schermkop titel={start ? 'Nog geen werkvoorraad' : 'Geen toegang tot dit scherm'} />
        <Paragraph>
          {start
            ? 'Voor jouw account is er nog geen werkvoorraad in deze werkplek.'
            : 'Dit scherm is er niet voor jouw rol.'}
        </Paragraph>
      </>
    );
  }
  if (keuze.soort === 'onbekend') {
    return (
      <>
        <Schermkop titel="Pagina niet gevonden" />
        <Paragraph>Dit adres bestaat niet in de werkplek.</Paragraph>
        {NAAR_HET_BEGIN}
      </>
    );
  }
  // De doelbalk ook als de API weigert: de poging staat met hetzelfde doel in de audit (melding-inzien.ts).
  return (
    <>
      <Doelbalk doel={keuze.scherm.doel} telt={telt} />
      {keuze.inhoud}
    </>
  );
}
