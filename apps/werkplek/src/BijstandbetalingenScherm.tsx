import { DataBadge } from '@nl-design-system-candidate/data-badge-react/css';
import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { toonBedrag } from '@uitvoeringsplatform/design-system/bedrag';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { useEffect, useRef, useState } from 'react';
import { type Betaalwerk, BETAALWERK, isOpen, pastBijBetaling, standInWoorden, werkBij } from './betaalwerk';
import { type Betaling, type Betalingen, geefBetalingVrij, haalBetalingen } from './bff/bijstandsbetaling';
import { BetaalHandeling, HANDELING, handelingId, Rekeninghouder } from './BijstandBetaalhandeling';
import { bijstandsfout, bijstandsweigering } from './bijstandeisen';
import { EerstNodig } from './EerstNodig';
import { useFocusNa } from './focus-na';
import { paginaVan, telPer } from './lijst';
import { Bladeren, Filterlijst, LIJST_ID, Lijstfilters, Lijstkaart } from './Lijstdelen';
import { datum } from './opmaak';
import { Schermkop } from './Schermkop';
import './werkvoorraad.css';
import './betalingen.css';

// De betalingen van bijzondere bijstand die nog niet klaar zijn (R-069 van inkomen, ADR-0049), voor de uitkeringsadministrateur: vrijgeven, opnieuw laten
// aanbieden, en vastleggen dat er buiten het systeem is betaald. Hij ziet niet waarvoor een betaling is. Zoeken, filteren en bladeren gaan over de lijst
// die de API gaf, met een auditregel per betaling. Na een handeling komt alleen die ene betaling opnieuw.

const KOLOMMEN = [
  { kop: 'Aan', smal: 'vrij' },
  { kop: 'Bedrag', heel: true },
  { kop: 'Betalen uiterlijk' },
  { kop: 'Stand' },
  { kop: 'Actie', verborgen: true, smal: 'acties' },
] as const;

const STATUS_ID = 'betalingen-bericht';
const knopId = (kenmerk: string) => `betaling-${kenmerk}`;
const ALLES_VRIJGEVEN = 'alles-vrijgeven';
const NIETS_GEKOZEN = { zoek: '', werk: '' };

const samen = (betalingen: readonly Betaling[]) => toonBedrag(betalingen.reduce((som, b) => som + b.bedrag, 0));
const aantal = (n: number) => `${n} ${n === 1 ? 'betaling' : 'betalingen'}`;

export function BijstandbetalingenScherm() {
  const [stand, zetStand] = useState<Betalingen | 'fout'>();
  const [bericht, zetBericht] = useState<{ soort: 'info' | 'fout'; tekst: string }>();
  const [open, zetOpen] = useState<string>();
  const [bezig, zetBezig] = useState(false);
  const [keuze, zetKeuze] = useState(NIETS_GEKOZEN);
  const [gevraagd, zetGevraagd] = useState(0);
  const zoekveld = useRef<HTMLInputElement>(null);
  const focusNa = useFocusNa();

  useEffect(() => {
    let actief = true;
    haalBetalingen().then(
      (lijst) => actief && zetStand(lijst),
      () => actief && zetStand('fout'),
    );
    return () => {
      actief = false;
    };
  }, []);

  const gevonden = stand === 'fout' ? undefined : stand;
  const alle = gevonden?.betalingen ?? [];
  const past = (b: Betaling, gekozen: typeof NIETS_GEKOZEN) =>
    (!gekozen.werk || werkBij(b) === gekozen.werk) && pastBijBetaling(b, gekozen.zoek);
  const selectie = alle.filter((b) => past(b, keuze));
  const pagina = paginaVan(selectie, gevraagd);
  // Naar dit rekeningnummer ging al iets zonder besluit: die bekijkt een mens apart.
  const samenVrijTeGeven = selectie.filter((b) => werkBij(b) === 'vrijgeven' && !b.eerderBetaald);
  const geblokkeerd = bezig || open !== undefined;

  function kies(nieuw: Partial<typeof NIETS_GEKOZEN>) {
    zetKeuze({ ...keuze, ...nieuw });
    zetGevraagd(0);
    zetBericht(undefined);
  }

  const vervang = (nieuw: readonly Betaling[]) =>
    zetStand((huidig) =>
      huidig === undefined || huidig === 'fout'
        ? huidig
        : {
            ...huidig,
            betalingen: huidig.betalingen
              .map((b) => nieuw.find((n) => n.kenmerk === b.kenmerk) ?? b)
              .filter((b) => isOpen(b)),
          },
    );

  function klaar(nieuw: readonly Betaling[], uitkomst: { soort: 'info' | 'fout'; tekst: string }) {
    vervang(nieuw);
    zetOpen(undefined);
    zetBericht(uitkomst);
    focusNa(STATUS_ID);
  }

  /** Een voor een, elk met een eigen auditregel. Bij een onduidelijk antwoord stopt het: dan eerst kijken wat er staat. */
  async function geefSamenVrij(betalingen: readonly Betaling[]) {
    if (bezig) return;
    zetBezig(true);
    const gelukt: Betaling[] = [];
    let mis = '';
    for (const betaling of betalingen) {
      const uitkomst = await geefBetalingVrij(betaling).catch(() => ({ soort: 'onzeker' }) as const);
      if (uitkomst.soort === 'gedaan') {
        gelukt.push(uitkomst.antwoord);
        continue;
      }
      const nietGedaan = `De betaling aan ${betaling.naam} is niet vrijgegeven`;
      const waarom =
        uitkomst.soort === 'ongeldig'
          ? `${nietGedaan}. ${bijstandsfout(uitkomst.reden)?.tekst ?? 'De invoer klopt niet.'}`
          : bijstandsweigering(uitkomst, nietGedaan, 'Deze betaling is niet gevonden');
      mis = [mis, waarom].filter(Boolean).join(' ');
      if (uitkomst.soort === 'onzeker' || uitkomst.soort === 'bezet') break;
    }
    zetBezig(false);
    klaar(gelukt, {
      soort: mis ? 'fout' : 'info',
      tekst: mis
        ? `${gelukt.length} van ${aantal(betalingen.length)} vrijgegeven. ${mis}`
        : `${aantal(gelukt.length)} vrijgegeven, samen ${samen(gelukt)}.`,
    });
  }

  return (
    <div className="werkvoorraad betalingen">
      <div className="werkvoorraad__titel">
        <Schermkop titel="Betalingen bijzondere bijstand" />
      </div>
      <div id={STATUS_ID} tabIndex={-1}>
        <div role="status">
          {stand === undefined && <Paragraph>Betalingen ophalen…</Paragraph>}
          {bericht?.soort === 'info' && <Mededeling soort="info">{bericht.tekst}</Mededeling>}
        </div>
        {bericht?.soort === 'fout' && (
          <Mededeling soort="fout" rol="alert">
            {bericht.tekst}
          </Mededeling>
        )}
      </div>
      {stand === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De betalingen konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {gevonden?.staatStil && (
        <EerstNodig
          punten={[
            {
              sleutel: 'staat stil',
              soort: 'houdt tegen',
              houdt: 'de betaling',
              naam: 'het betalen staat stil',
              tekst:
                'Er is een back-up teruggezet. Ga eerst na wat er al is betaald. Wat je hieronder vrijgeeft, wacht tot het betalen weer aan staat.',
              actie: <Link href="/bijstand/betaalstop">Naar het nagaan</Link>,
            },
          ]}
        />
      )}
      {gevonden && alle.length === 0 && (
        <Kaart variant="overzicht" titel="Nog niet klaar">
          <Paragraph>Er zijn geen open betalingen.</Paragraph>
        </Kaart>
      )}
      {alle.length > 0 && (
        <>
          <Lijstfilters geblokkeerd={geblokkeerd}>
            <Veld id="zoek" label="Zoek op naam, rekeningnummer of kenmerk">
              {(koppeling) => (
                <input
                  {...koppeling}
                  type="search"
                  ref={zoekveld}
                  autoComplete="off"
                  spellCheck={false}
                  value={keuze.zoek}
                  onChange={(e) => kies({ zoek: e.target.value })}
                />
              )}
            </Veld>
            <Filterlijst
              id="filter-werk"
              label="Wat er nodig is"
              leeg="Alles"
              opties={BETAALWERK}
              aantal={telPer(
                alle.filter((b) => past(b, { ...keuze, werk: '' })),
                werkBij,
              )}
              gekozen={keuze.werk}
              onKies={(werk) => kies({ werk })}
            />
            {(keuze.zoek || keuze.werk) && (
              <Button
                purpose="secondary"
                onClick={() => {
                  kies(NIETS_GEKOZEN);
                  zoekveld.current?.focus();
                }}
              >
                Alles wissen
              </Button>
            )}
          </Lijstfilters>
          <Lijstkaart
            titel="Nog niet klaar"
            kop={
              selectie.length > 0
                ? `${selectie.length === alle.length ? '' : `${selectie.length} van `}${aantal(alle.length)}, samen ${samen(selectie)}, eerst wat het eerst betaald moet zijn`
                : undefined
            }
          >
            {selectie.length === 0 ? (
              <p role="status">Geen betalingen met deze filters. Pas je selectie aan of wis de filters.</p>
            ) : (
              <>
                {samenVrijTeGeven.length > 1 && open !== ALLES_VRIJGEVEN && (
                  <p>
                    <Button
                      id={ALLES_VRIJGEVEN}
                      purpose="secondary"
                      disabled={geblokkeerd}
                      onClick={() => {
                        if (geblokkeerd) return;
                        zetBericht(undefined);
                        zetOpen(ALLES_VRIJGEVEN);
                      }}
                    >
                      {aantal(samenVrijTeGeven.length)} samen vrijgeven
                    </Button>
                  </p>
                )}
                {open === ALLES_VRIJGEVEN && (
                  <Bevestiging
                    kop={`${aantal(samenVrijTeGeven.length)} vrijgeven, samen ${samen(samenVrijTeGeven)}?`}
                    niveau={3}
                    ja="Ja, vrijgeven"
                    bezig={bezig}
                    onJa={() => void geefSamenVrij(samenVrijTeGeven)}
                    onAnnuleren={() => {
                      zetOpen(undefined);
                      focusNa(ALLES_VRIJGEVEN);
                    }}
                  >
                    Het gaat om elke betaling in je selectie die jij kunt vrijgeven, ook op een volgende pagina: aan{' '}
                    {samenVrijTeGeven.map((b) => b.naam).join(', ')}. Dit kan niet worden teruggedraaid.
                  </Bevestiging>
                )}
                <Tabel
                  variant="overzicht"
                  bijschrift="Betalingen van bijzondere bijstand die nog niet klaar zijn, op volgorde van de laatste dag om te betalen"
                  bijschriftVerborgen
                  kolommen={KOLOMMEN}
                  rijen={pagina.regels.map((b) => {
                    const werk = werkBij(b);
                    const handeling = HANDELING[werk];
                    return {
                      sleutel: b.kenmerk,
                      cellen: [
                        <Rekeninghouder key="aan" betaling={b} />,
                        toonBedrag(b.bedrag),
                        <Uiterlijk key="uiterlijk" betaling={b} />,
                        <Stand key="stand" betaling={b} werk={werk} />,
                        handeling && (
                          <Button
                            key="actie"
                            id={knopId(b.kenmerk)}
                            purpose="secondary"
                            disabled={bezig || (geblokkeerd && open !== b.kenmerk)}
                            aria-label={`${handeling}: ${b.naam}, ${toonBedrag(b.bedrag)}`}
                            aria-expanded={open === b.kenmerk}
                            aria-controls={open === b.kenmerk ? handelingId(b.kenmerk) : undefined}
                            onClick={() => {
                              // De knop blijft bij aria-disabled te gebruiken.
                              if (geblokkeerd) return;
                              zetBericht(undefined);
                              zetOpen(b.kenmerk);
                            }}
                          >
                            {handeling}
                          </Button>
                        ),
                      ],
                      onder: open === b.kenmerk && handeling && (
                        <BetaalHandeling
                          betaling={b}
                          werk={werk}
                          onKlaar={(nieuw, tekst) => klaar([nieuw], { soort: 'info', tekst })}
                          onAnnuleren={() => {
                            zetOpen(undefined);
                            focusNa(knopId(b.kenmerk));
                          }}
                        />
                      ),
                    };
                  })}
                />
                <Bladeren
                  pagina={pagina}
                  geblokkeerd={geblokkeerd}
                  onBlader={(nummer) => {
                    zetGevraagd(nummer);
                    zetBericht(undefined);
                    focusNa(LIJST_ID);
                  }}
                />
              </>
            )}
          </Lijstkaart>
        </>
      )}
    </div>
  );
}

const Uiterlijk = ({ betaling: { uiterlijk, dringend } }: { betaling: Betaling }) =>
  uiterlijk === null ? (
    'niet bekend'
  ) : (
    <>
      <time dateTime={uiterlijk}>{datum(uiterlijk)}</time>
      {dringend && (
        <>
          {' '}
          <DataBadge className="uitvoeringsplatform-termijn--let-op">dringend</DataBadge>
        </>
      )}
    </>
  );

/** Wat er verder te weten is, als de stand alleen niet zegt wie er aan zet is. */
const TOELICHTING: Partial<Record<Betaalwerk, string>> = {
  ander: 'Je werkte zelf aan de toekenning. Een andere administrateur doet dit.',
  consulent: 'Wacht op een ander rekeningnummer, van de consulent.',
  'besluit weg': 'Het besluit is er na een herstel niet meer. Zoek het uit met de consulent.',
};

function Stand({ betaling, werk }: { betaling: Betaling; werk: Betaalwerk }) {
  const uitleg =
    betaling.stand === 'onbekend'
      ? `Er kwam geen antwoord op ${betaling.pogingen === 1 ? 'de poging' : `poging ${betaling.pogingen}`}.`
      : undefined;
  return (
    <>
      {standInWoorden(betaling)}
      {[uitleg, TOELICHTING[werk]].filter(Boolean).map((tekst) => (
        <span key={tekst} className="betalingen__uitleg">
          {tekst}
        </span>
      ))}
    </>
  );
}
