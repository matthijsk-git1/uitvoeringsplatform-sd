import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Heading } from '@nl-design-system-candidate/heading-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
// Een mededeling, zoals een fout of een bevestiging; niet te verwarren met een Wmo-melding.
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Schermkop } from './Schermkop';
import { AanvullingLezen } from './Aanvulkaart';
import { Aanbodregels, Beschikkingdelen, DEELNAMEN } from './Beschikkingdelen';
import { Conceptinhoud } from './BesluitVoorbereidenScherm';
import { Reactieverzoeken } from './Reactiekaart';
import { WMO_AANVULLING } from './WmoAanvulling';
import { WMO_REACTIE } from './WmoReactie';
import { BffFout } from './bff/basis';
import {
  type Besluit,
  type Besluiten,
  type GezieneVersies,
  haalBesluit,
  haalBesluiten,
  keurGoed,
  stelVast,
  stuurTerug,
  type Uitkomst,
  type Vastgesteld,
} from './bff/besluit';
import type { Ik } from './bff/ik';
import { useFocusNa } from './focus-na';
import { Schrijfindeling } from './Schrijfscherm';
import { datum, datumOfOnbekend, tijdstip, uitersteBeslisdatum } from './opmaak';
import { Uitkomstplek } from './Uitkomstplek';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import './verslag.css';
import { TOEWIJZINGFOUTEN } from './toewijzingfouten';

// Besluiten (PL6; R-029 en R-030, ADR-0037): wat wacht op de toets (rol toetser) of op vaststellen (rol
// besluitvormer). De lijst heeft vaste velden zonder inhoud; één zaak toont de aanvraag, het laatst verstrekte verslag
// en het concept. De API beslist op rol en doel, zonder toewijzing, en schrijft elke raadpleging in de audit. De
// knoppen volgen de stand en je rollen; de API toetst alles opnieuw (ook "eigen zaak": wie voorbereidde, toetst niet en stelt niet vast).

const WACHT: Record<Besluiten['besluiten'][number]['stand'], string> = {
  'wacht op toets': 'wacht op de toets',
  'wacht op vaststellen': 'wacht op vaststellen',
};

type Lijststand = { soort: 'laden' } | { soort: 'gevonden'; besluiten: Besluiten } | { soort: 'fout' };

export function BesluitenScherm() {
  const [stand, zetStand] = useState<Lijststand>({ soort: 'laden' });

  useEffect(() => {
    haalBesluiten().then(
      (besluiten) => zetStand({ soort: 'gevonden', besluiten }),
      () => zetStand({ soort: 'fout' }),
    );
  }, []);

  return (
    <>
      <Schermkop titel="Besluiten" />
      <Paragraph>
        De conceptbeschikkingen die op de toets of op vaststellen wachten, op volgorde van de uiterste beslisdatum.
      </Paragraph>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De besluiten konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && stand.besluiten.besluiten.length === 0 && (
        <Paragraph>Er wacht nu geen conceptbeschikking op jou.</Paragraph>
      )}
      {stand.soort === 'gevonden' && stand.besluiten.besluiten.length > 0 && (
        <Tabel
          variant="overzicht"
          bijschrift="Besluiten: conceptbeschikkingen op volgorde van de uiterste beslisdatum"
          kolommen={[
            { kop: 'Zaak', smal: 'vrij', heel: true },
            { kop: 'Voorziening' },
            { kop: 'Uiterste beslisdatum' },
            { kop: 'Stand' },
          ]}
          rijen={stand.besluiten.besluiten.map((b) => ({
            sleutel: b.aanvraag,
            cellen: [
              <Link key="zaak" href={`/besluiten/${encodeURIComponent(b.aanvraag)}`}>
                {b.zaaknummer}
              </Link>,
              b.voorziening,
              datumOfOnbekend(b.uitersteDatum),
              WACHT[b.stand],
            ],
          }))}
        />
      )}
    </>
  );
}

/** Vaststellen in woorden, naar hoe de beschikking de inwoner bereikt (R-030). */
const VASTSTELLEN: Record<
  NonNullable<Besluit['kanaal']>,
  { knop: string; uitleg: string; kop: string; ja: string; gevolg: string }
> = {
  portaal: {
    knop: 'Vaststellen en bekendmaken',
    uitleg:
      'Je stelt de beschikking vast zoals ze hierboven staat, en maakt haar in dezelfde handeling bekend aan de inwoner (R-030).',
    kop: 'De beschikking vaststellen en bekendmaken?',
    ja: 'Ja, vaststellen en bekendmaken',
    gevolg:
      'De inwoner krijgt de beschikking als bericht in Mijn Wmo, met de dag van vandaag als dagtekening, en de melding is daarna afgerond.',
  },
  post: {
    knop: 'Vaststellen',
    uitleg:
      'De inwoner stemde niet in met berichten via Mijn Wmo. Je stelt de beschikking vast zoals ze hierboven staat; daarna verstuurt de consulent haar per post. Pas dan is ze bekendgemaakt, en tot die dag loopt de beslistermijn door (R-030).',
    kop: 'De beschikking vaststellen?',
    ja: 'Ja, vaststellen',
    gevolg:
      'De beschikking krijgt de dag van vandaag als dagtekening, en de consulent krijgt de taak haar te versturen.',
  },
};

const UITKOMST = 'besluit-uitkomst';
const REDEN = 'terugsturen-reden';
const TERUGSTUREN_KNOP = 'besluit-terugsturen';
const VASTSTELLEN_KNOP = 'besluit-vaststellen';

type Zaakstand =
  | { soort: 'laden' }
  | { soort: 'gevonden'; besluit: Besluit }
  | { soort: 'vastgesteld'; uitkomst: Vastgesteld }
  | { soort: 'niet gevonden' }
  | { soort: 'geen rol' }
  | { soort: 'fout' };

/** De versies die op dit scherm staan; ze gaan mee met goedkeuren, terugsturen en vaststellen. */
const gezienOp = (besluit: Besluit): GezieneVersies => ({
  versie: besluit.concept.versie,
  verslagversie: besluit.verslag?.versie ?? null,
});

type Geweigerd = Exclude<Uitkomst<unknown>, { gelukt: unknown }>;

const bezet = (opnieuwNa: number | null): string =>
  opnieuwNa === null
    ? 'De melding is even bezet. Probeer het zo opnieuw.'
    : `De melding is even bezet. Probeer het over ${opnieuwNa} seconden opnieuw.`;

/** Een weigering in een zin; het scherm leest de vaste reden, nooit de zin van de API. */
function weigering(u: Geweigerd, handeling: 'goedgekeurd' | 'teruggestuurd' | 'vastgesteld'): string {
  const niet = `De conceptbeschikking is niet ${handeling}.`;
  if (u.status === 403)
    return handeling === 'vastgesteld'
      ? `Alleen wie de rol besluitvormer heeft, stelt een beschikking vast. ${niet}`
      : `Alleen wie de rol toetser heeft, toetst een conceptbeschikking. ${niet}`;
  if (u.status === 404) return `Deze zaak is niet gevonden. ${niet}`;
  if (u.status === 503) return `${bezet(u.opnieuwNa)} ${niet}`;
  if (u.status === 409) {
    if (u.reden === 'concept veranderd')
      return `Het concept is intussen veranderd. ${niet} Vernieuw de pagina om de laatste versie te zien.`;
    if (u.reden === 'verslag veranderd')
      return `Er is een nieuwe versie van het verslag. ${niet} De consulent controleert het concept en biedt het opnieuw aan; daarna staat de zaak weer bij Besluiten.`;
    if (u.reden === 'aanbod veranderd')
      return `De gemeente wijzigde na het aanbieden de aanbieder of het product van deze voorziening. ${niet} De consulent controleert het concept en biedt het opnieuw aan; daarna staat de zaak weer bij Besluiten.`;
    if (u.reden === 'inrichting veranderd')
      return `De gemeente wijzigde na het aanbieden de toets of wie het besluit ondertekent. ${niet} De consulent biedt het concept opnieuw aan; daarna staat de zaak weer bij Besluiten.`;
    if (u.reden === 'product beëindigd')
      return `De gemeente legde na het aanbieden een laatste dag vast voor dit product, en de ingangsdatum ligt daarna. ${niet} De consulent past het concept aan en biedt het opnieuw aan; daarna staat de zaak weer bij Besluiten.`;
    if (u.reden === 'aanvulling ontvangen')
      return `Na het aanbieden kwam er een aanvulling van de aanvraag binnen. ${niet} De consulent controleert het concept en biedt het opnieuw aan; daarna staat de zaak weer bij Besluiten.`;
    if (u.reden === 'niet behandelen kan niet meer')
      return `De aanvraag niet behandelen kan niet meer: alles is er, of de vier weken na de laatste dag om aan te vullen zijn voorbij. ${niet} ${handeling === 'vastgesteld' ? 'De consulent kiest een ander besluit en biedt het opnieuw aan.' : 'Stuur het concept terug, of wacht tot de consulent het aanpast.'}`;
    if (u.reden === 'ingetrokken') return `De inwoner trok de aanvraag in. ${niet} Er komt geen besluit.`;
    if (u.reden === 'doorgestuurd') return `De consulent stuurde de aanvraag door. ${niet} Er komt geen besluit.`;
    if (u.reden === 'zaak gesloten') return `De consulent sloot de zaak. ${niet}`;
    if (u.reden === 'al vastgesteld') return 'De beschikking is al vastgesteld. De consulent verstuurt haar per post.';
    if (u.reden === 'al bekendgemaakt') return 'De beschikking is al vastgesteld en bekendgemaakt.';
    return `De conceptbeschikking wacht hier niet meer op. ${niet} Vernieuw de pagina om de stand te zien.`;
  }
  if (u.status === 422) {
    switch (u.reden) {
      case 'eigen zaak':
        return handeling === 'vastgesteld'
          ? `Je schreef mee aan het verslag of het concept. Een ander stelt de beschikking vast (R-030). ${niet}`
          : `Je hebt deze beschikking zelf voorbereid. Een ander toetst haar (R-029). ${niet}`;
      case 'geen toets in deze gemeente':
        return `Deze gemeente toetst niet vooraf. ${niet}`;
      case 'reden ontbreekt':
        return 'Vul een reden in voor het terugsturen.';
      case 'reden te lang':
        return 'De reden is te lang: hoogstens 2000 tekens.';
      case 'niet aangeboden':
        return `De laatste versie van het concept is niet aangeboden. ${niet}`;
      case 'toets ontbreekt':
        return `De conceptbeschikking is nog niet goedgekeurd bij de toets. ${niet}`;
      case 'teruggestuurd':
        return `De conceptbeschikking is teruggestuurd na de toets. ${niet}`;
      case 'onvolledig':
        return `${niet} Er ontbreekt nog iets: ${u.ontbreekt.map((d) => DEELNAMEN[d]).join(', ')}.`;
      default: {
        const toewijzing = TOEWIJZINGFOUTEN[u.reden];
        return toewijzing === undefined ? niet : `${toewijzing} ${niet}`;
      }
    }
  }
  return `${niet} Probeer het opnieuw.`;
}

/** Eén zaak voor de toetser of de besluitvormer. De API beslist of je haar mag zien. */
export function BesluitScherm({ aanvraag, ik }: { aanvraag: string; ik: Ik }) {
  const [stand, zetStand] = useState<Zaakstand>({ soort: 'laden' });
  const [bericht, zetBericht] = useState('');
  const [fout, zetFout] = useState<string | null>(null);
  const [bezig, zetBezig] = useState(false);
  const [stap, zetStap] = useState<'geen' | 'terugsturen' | 'vaststellen'>('geen');
  const [reden, zetReden] = useState('');
  const [redenFout, zetRedenFout] = useState<string | undefined>();
  const focusNa = useFocusNa();
  useWaarschuwBijVertrek(reden !== '');

  /** Naar boven: daar staat de nieuwe stand, en onder de plek van de oude knop kan intussen een andere handeling staan. */
  function meld(tekst: string): void {
    zetBericht(tekst);
    focusNa(UITKOMST);
  }

  /** Een stap openen of sluiten wisselt de knoppen; de focus gaat mee naar wat ervoor in de plaats komt. */
  function naarStap(nieuw: typeof stap, focus?: string): void {
    zetStap(nieuw);
    if (focus !== undefined) focusNa(focus);
  }

  const laad = useCallback(async () => {
    try {
      const gevonden = await haalBesluit(aanvraag);
      zetStand(gevonden ? { soort: 'gevonden', besluit: gevonden } : { soort: 'niet gevonden' });
    } catch (f) {
      zetStand(f instanceof BffFout && f.status === 403 ? { soort: 'geen rol' } : { soort: 'fout' });
    }
  }, [aanvraag]);

  useEffect(() => {
    void laad();
  }, [laad]);

  const besluit = stand.soort === 'gevonden' ? stand.besluit : undefined;
  // Ook na het vaststellen: dan is het besluit van dit scherm weg, maar gaat het nog over dezelfde zaak.
  const zaaknummer = stand.soort === 'vastgesteld' ? stand.uitkomst.zaaknummer : besluit?.zaaknummer;
  const magToetsen = besluit?.stand === 'wacht op toets' && ik.rollen.includes('toetser');
  const vaststelwoorden = VASTSTELLEN[besluit?.kanaal ?? 'portaal'];
  const magVaststellen = besluit?.stand === 'wacht op vaststellen' && ik.rollen.includes('besluitvormer');

  /** Annuleren wist de getypte reden bewust, met de fout die erbij hoorde. */
  function annuleerTerugsturen(): void {
    if (bezig) return;
    zetReden('');
    zetRedenFout(undefined);
    zetFout(null);
    naarStap('geen', TERUGSTUREN_KNOP);
  }

  async function goedkeuren() {
    if (bezig || besluit === undefined) return;
    zetBezig(true);
    zetFout(null);
    const uitkomst = await keurGoed(aanvraag, gezienOp(besluit));
    if ('gelukt' in uitkomst) {
      zetStand({ soort: 'gevonden', besluit: uitkomst.gelukt });
      meld('De conceptbeschikking is goedgekeurd. Ze wacht nu op vaststellen.');
    } else {
      zetFout(weigering(uitkomst, 'goedgekeurd'));
    }
    zetBezig(false);
  }

  async function terugsturen(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (bezig || besluit === undefined) return;
    if (reden.trim() === '') {
      zetRedenFout('Vul een reden in: de consulent leest haar bij het concept.');
      focusNa(REDEN);
      return;
    }
    zetRedenFout(undefined);
    zetBezig(true);
    zetFout(null);
    const uitkomst = await stuurTerug(aanvraag, gezienOp(besluit), reden);
    if ('gelukt' in uitkomst) {
      zetStand({ soort: 'gevonden', besluit: uitkomst.gelukt });
      zetStap('geen');
      zetReden('');
      meld('De conceptbeschikking is teruggestuurd naar de consulent. De beslistermijn loopt door.');
    } else {
      zetFout(weigering(uitkomst, 'teruggestuurd'));
    }
    zetBezig(false);
  }

  async function vaststellen() {
    if (bezig || besluit === undefined) return;
    zetBezig(true);
    zetFout(null);
    const uitkomst = await stelVast(aanvraag, gezienOp(besluit));
    if ('gelukt' in uitkomst) {
      zetStand({ soort: 'vastgesteld', uitkomst: uitkomst.gelukt });
      meld(
        uitkomst.gelukt.stand === 'bekendgemaakt'
          ? 'De beschikking is vastgesteld en bekendgemaakt.'
          : 'De beschikking is vastgesteld. De consulent verstuurt haar per post.',
      );
    } else {
      zetFout(weigering(uitkomst, 'vastgesteld'));
      naarStap('geen', VASTSTELLEN_KNOP);
    }
    zetBezig(false);
  }

  return (
    <>
      <Paragraph>
        <Link href="/besluiten">Terug naar Besluiten</Link>
      </Paragraph>
      <Schermkop titel="Besluit" bij="bij zaak" zaaknummer={zaaknummer} />
      <Uitkomstplek id={UITKOMST} bericht={bericht} />
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze zaak is niet gevonden, of ze wacht niet (meer) op jouw rol.
        </Mededeling>
      )}
      {stand.soort === 'geen rol' && (
        <Mededeling soort="fout" rol="alert">
          Dit scherm is er alleen voor de toetser en de besluitvormer.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Het besluit kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand.soort === 'vastgesteld' && <Uitkomstkaart uitkomst={stand.uitkomst} />}
      {besluit && (
        <>
          {/* Links wat je toetst, rechts wat vastligt; pas daaronder beslis je. */}
          <Schrijfindeling
            ernaast={
              <>
                <Kaart titel="Aanvraag">
                  <dl className="uitvoeringsplatform-gegevens">
                    <dt>Voorziening</dt>
                    <dd>{besluit.aanvraag.voorziening.naam}</dd>
                    {besluit.concept.uitkomst === 'toekenning' && <Aanbodregels aanbod={besluit.aanbod} />}
                    <dt>Aanvraagdatum</dt>
                    <dd>{datum(besluit.aanvraag.aanvraagdatum)}</dd>
                    <dt>Uiterste beslisdatum</dt>
                    <dd>{uitersteBeslisdatum(besluit.aanvraag.beslistermijn)}</dd>
                    <dt>Stand</dt>
                    <dd>{besluit.stand === 'wacht op toets' ? 'wacht op de toets' : besluit.stand}</dd>
                  </dl>
                  <p className="uitvoeringsplatform-uitleg">{besluit.aanvraag.beslistermijn.uitleg}</p>
                </Kaart>
                <Beschikkingdelen vast={besluit.vast} />
              </>
            }
          >
            <Conceptinhoud concept={besluit.concept} />
            {besluit.aanvulling !== null && (
              <AanvullingLezen
                taal={WMO_AANVULLING}
                aanvulling={besluit.aanvulling}
                nietBehandelen={besluit.concept.uitkomst === 'niet behandelen'}
              />
            )}
            {besluit.reactieverzoeken.length > 0 && (
              <Kaart titel="Reactie van de inwoner">
                <Reactieverzoeken taal={WMO_REACTIE} verzoeken={besluit.reactieverzoeken} />
              </Kaart>
            )}
            <Verslag verslag={besluit.verslag} openCorrectieverzoeken={besluit.openCorrectieverzoeken} />
          </Schrijfindeling>

          {(magToetsen || magVaststellen) && (
            <Kaart titel={magToetsen ? 'Toetsen' : vaststelwoorden.knop}>
              {fout && (
                <Mededeling soort="fout" rol="alert">
                  {fout}
                </Mededeling>
              )}
              {magToetsen && stap !== 'terugsturen' && (
                <>
                  <Paragraph>
                    Keur je goed, dan wacht de conceptbeschikking op vaststellen. Stuur je terug, dan past de consulent
                    haar aan; de beslistermijn loopt door.
                  </Paragraph>
                  <div className="uitvoeringsplatform-verslag__knoppen">
                    <Button purpose="primary" disabled={bezig} onClick={() => void goedkeuren()}>
                      Goedkeuren
                    </Button>
                    <Button
                      id={TERUGSTUREN_KNOP}
                      purpose="secondary"
                      disabled={bezig}
                      onClick={() => !bezig && naarStap('terugsturen', REDEN)}
                    >
                      Terugsturen
                    </Button>
                  </div>
                </>
              )}
              {magToetsen && stap === 'terugsturen' && (
                <form noValidate onSubmit={(e) => void terugsturen(e)}>
                  <Veld
                    id={REDEN}
                    label="Reden van het terugsturen"
                    uitleg="De consulent leest de reden bij het concept. Hoogstens 2000 tekens."
                    fout={redenFout}
                  >
                    {(koppeling) => (
                      <textarea
                        {...koppeling}
                        rows={4}
                        value={reden}
                        readOnly={bezig}
                        onChange={(e) => zetReden(e.target.value)}
                      />
                    )}
                  </Veld>
                  <div className="uitvoeringsplatform-verslag__knoppen">
                    <Button type="submit" purpose="primary" disabled={bezig}>
                      Terugsturen naar de consulent
                    </Button>
                    <Button type="button" purpose="secondary" disabled={bezig} onClick={annuleerTerugsturen}>
                      Annuleren
                    </Button>
                  </div>
                </form>
              )}
              {magVaststellen &&
                !magToetsen &&
                (stap === 'vaststellen' ? (
                  <Bevestiging
                    kop={vaststelwoorden.kop}
                    niveau={3}
                    ja={vaststelwoorden.ja}
                    bezig={bezig}
                    onJa={() => void vaststellen()}
                    onAnnuleren={() => naarStap('geen', VASTSTELLEN_KNOP)}
                  >
                    {besluit.openCorrectieverzoeken > 0 && `${openVerzoeken(besluit.openCorrectieverzoeken)} `}
                    {vaststelwoorden.gevolg} Dit kan niet worden teruggedraaid.
                  </Bevestiging>
                ) : (
                  <>
                    <Paragraph>{vaststelwoorden.uitleg}</Paragraph>
                    <Paragraph>
                      <Button
                        id={VASTSTELLEN_KNOP}
                        purpose="primary"
                        disabled={bezig}
                        onClick={() => naarStap('vaststellen')}
                      >
                        {vaststelwoorden.knop}
                      </Button>
                    </Paragraph>
                  </>
                ))}
            </Kaart>
          )}
        </>
      )}
    </>
  );
}

/** Hoeveel correctieverzoeken nog openstaan, als zin (R-029, R-030). */
function openVerzoeken(aantal: number): string {
  return aantal === 1
    ? 'Er staat nog 1 correctieverzoek van de inwoner bij het verslag open.'
    : `Er staan nog ${aantal} correctieverzoeken van de inwoner bij het verslag open.`;
}

/**
 * Het laatst verstrekte verslag, om te lezen (R-029): de onderwerpen zoals de inwoner ze kreeg, en of er nog
 * correctieverzoeken openstaan. De tekst van een verzoek staat er niet bij: die leest de consulent.
 */
function Verslag({ verslag, openCorrectieverzoeken }: { verslag: Besluit['verslag']; openCorrectieverzoeken: number }) {
  return (
    <Kaart titel="Verslag van het onderzoek">
      {verslag === null ? (
        <Paragraph>Er is geen verstrekt verslag bij deze melding.</Paragraph>
      ) : (
        <>
          <Paragraph>
            Versie {verslag.versie}, verstrekt op {tijdstip(verslag.verstrektOp)}.
          </Paragraph>
          {openCorrectieverzoeken > 0 && (
            <Mededeling>
              {openVerzoeken(openCorrectieverzoeken)} De consulent handelt {openCorrectieverzoeken === 1 ? 'het' : 'ze'}{' '}
              af.
            </Mededeling>
          )}
          {verslag.onderwerpen.map((o) => (
            <section key={o.letter} aria-label={`Onderwerp ${o.letter}`}>
              <Heading level={3}>Onderwerp {o.letter}</Heading>
              {o.inhoud !== null ? (
                <Paragraph className="uitvoeringsplatform-vrije-tekst">{o.inhoud}</Paragraph>
              ) : o.nietVanToepassingReden !== null ? (
                <Paragraph className="uitvoeringsplatform-vrije-tekst">
                  Niet van toepassing: {o.nietVanToepassingReden}
                </Paragraph>
              ) : (
                <Paragraph>Niet ingevuld.</Paragraph>
              )}
              {o.herkomst !== null && <p className="uitvoeringsplatform-uitleg">Herkomst: {o.herkomst}</p>}
            </section>
          ))}
        </>
      )}
    </Kaart>
  );
}

function Uitkomstkaart({ uitkomst }: { uitkomst: Vastgesteld }) {
  return (
    <Kaart titel={uitkomst.bekendgemaaktOp === null ? 'Vastgesteld' : 'Bekendgemaakt'}>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Zaak</dt>
        <dd>{uitkomst.zaaknummer}</dd>
        <dt>Dagtekening</dt>
        <dd>{datum(uitkomst.dagtekening)}</dd>
        {uitkomst.bekendgemaaktOp !== null && (
          <>
            <dt>Bekendgemaakt op</dt>
            <dd>{tijdstip(uitkomst.bekendgemaaktOp)}</dd>
          </>
        )}
        <dt>Uiterste beslisdatum</dt>
        <dd>{uitersteDatumNaVaststellen(uitkomst)}</dd>
      </dl>
      <Paragraph>
        {uitkomst.bekendgemaaktOp === null
          ? 'De consulent heeft de taak om de beschikking per post te versturen. Pas op de dag van verzending is ze bekendgemaakt en is de melding afgerond.'
          : 'De inwoner leest de beschikking als bericht in Mijn Wmo. De melding is afgerond.'}
      </Paragraph>
    </Kaart>
  );
}

function uitersteDatumNaVaststellen({ bekendgemaaktOp, uitersteDatum, binnenBeslistermijn }: Vastgesteld): string {
  if (bekendgemaaktOp === null) return datumOfOnbekend(uitersteDatum);
  if (uitersteDatum === null || binnenBeslistermijn === null)
    return 'onbekend; of dit binnen de beslistermijn was, is niet te bepalen';
  return `${datum(uitersteDatum)} (${binnenBeslistermijn ? 'binnen' : 'na het einde van'} de beslistermijn)`;
}
