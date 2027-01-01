import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import type { Lijstkeuze } from '@uitvoeringsplatform/design-system/keuzelijst';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Schermkop } from './Schermkop';
import { Aanvraagtermijn, BesluitUiterlijk, type MetTermijn, type Termijnstand } from './Aanvraagtermijn';
import type { Zaakverwijzing } from './bff/zaakverwijzing';
import { useFocusNa } from './focus-na';
import { paginaMet, paginaVan, pastBijZoekterm, telPer, zoeksleutel } from './lijst';
import {
  Bladeren,
  Filterlijst,
  LIJST_ID,
  Lijstfilters,
  Lijstkaart,
  telling,
  Termijnfilter,
  type Termijnwaarde,
  WachtOp,
  wachtOpKeuzes,
  Zoekveld,
} from './Lijstdelen';
import './werkvoorraad.css';

// De eigen werkvoorraad in een domein met aanvragen: Jeugd (`./JeugdwerkvoorraadScherm.tsx`, R-041 van jeugd) en bijzondere bijstand
// (`./BijstandswerkvoorraadScherm.tsx`, R-072 van inkomen). De aanvragen die nu aan jou zijn toegewezen, wat het eerst besloten moet zijn bovenaan.
// Zoeken, filters en bladeren gaan over de lijst die de API gaf, met een auditregel per aanvraag (AUD-063). Geen naam van een inwoner, kind of ouder
// in de lijst: die staan pas op de zaak.

/** Wat het scherm van een aanvraag nodig heeft; de rest leest het domein zelf. */
interface Werkaanvraag extends Zaakverwijzing, MetTermijn {
  stand: string;
  wachtOp: string;
}

export interface Werkdomein<A extends Werkaanvraag> {
  titel: string;
  /** Als er niets aan de gebruiker is toegewezen. */
  leeg: string;
  haal: () => Promise<A[]>;
  /** Geeft de tekst voor de gebruiker. */
  pakOp: (aanvraag: A) => Promise<string>;
  adres: (id: string) => string;
  /** Wie er in dit domein aan zet kan zijn. */
  wachtOp: readonly string[];
  /** Bij Jeugd heet de inwoner in `wachtOp` de ouder. */
  jeugd?: boolean;
  termijnstand: (aanvraag: A) => Termijnstand;
  standVan: (aanvraag: A) => string;
  /** Wat `standVan` kan geven, voor het filter. */
  standen: readonly Lijstkeuze[];
  /** De kolommen die alleen dit domein heeft, vóór de stand. */
  eigen: readonly { kop: string; cel: (aanvraag: A) => ReactNode }[];
}

const alles: { zoek: string; termijn: Termijnwaarde; stand: string; wachtOp: string } = {
  zoek: '',
  termijn: 'alle',
  stand: '',
  wachtOp: '',
};

const STATUS_ID = 'werk-bericht';
const linkId = (id: string) => `aanvraag-${id}`;

export function AanvraagwerkvoorraadScherm<A extends Werkaanvraag>({ domein }: { domein: Werkdomein<A> }) {
  const [stand, zetStand] = useState<A[] | 'fout'>();
  const [bericht, zetBericht] = useState('');
  const [bezig, zetBezig] = useState(false);
  const [keuze, zetKeuze] = useState(alles);
  const [gevraagd, zetGevraagd] = useState(0);
  const [metUitleg, zetMetUitleg] = useState(false);
  const zoekveld = useRef<HTMLInputElement>(null);
  const focusNa = useFocusNa();

  const { haal, standVan } = domein;
  const laad = useCallback(() => haal().catch(() => 'fout' as const), [haal]);
  const past = (a: A, gekozen: typeof alles): boolean =>
    (gekozen.termijn === 'alle' || a.termijn?.status === gekozen.termijn) &&
    (!gekozen.stand || standVan(a) === gekozen.stand) &&
    (!gekozen.wachtOp || a.wachtOp === gekozen.wachtOp) &&
    pastBijZoekterm(a.zaaknummer, zoeksleutel(gekozen.zoek));

  useEffect(() => {
    let actief = true;
    void laad().then((lijst) => {
      if (actief) zetStand(lijst);
    });
    return () => {
      actief = false;
    };
  }, [laad]);

  async function oppakken(aanvraag: A) {
    // De knop blijft bij aria-disabled focusbaar; blokkeer ook een tweede klik.
    if (bezig) return;
    zetBezig(true);
    zetBericht('');
    const tekst = await domein.pakOp(aanvraag);
    const lijst = await laad();
    zetStand(lijst);
    zetBericht(tekst);
    zetBezig(false);
    // De knop van deze regel is weg (WCAG 2.4.3); staat de aanvraag nog in de selectie, dan naar haar link.
    const nummer =
      lijst === 'fout'
        ? undefined
        : paginaMet(
            lijst.filter((a) => past(a, keuze)),
            aanvraag.id,
          );
    if (nummer !== undefined) zetGevraagd(nummer);
    focusNa(nummer === undefined ? STATUS_ID : linkId(aanvraag.id));
  }

  function kies(nieuw: Partial<typeof alles>, nummer = 0) {
    zetKeuze({ ...keuze, ...nieuw });
    zetGevraagd(nummer);
    zetBericht('');
  }

  const aanvragen = stand === 'fout' ? undefined : stand;
  const selectie = (aanvragen ?? []).filter((a) => past(a, keuze));
  const pagina = paginaVan(selectie, gevraagd);
  // Het aantal bij een keuze: wat je overhoudt als je haar kiest en de andere filters zo laat.
  const perTermijn = (aanvragen ?? []).filter((a) => past(a, { ...keuze, termijn: 'alle' }));
  const aantalMetTermijn = telPer(perTermijn, (a) => a.termijn?.status ?? '');
  const aantalMetStand = telPer(
    (aanvragen ?? []).filter((a) => past(a, { ...keuze, stand: '' })),
    standVan,
  );
  const aantalWachtOp = telPer(
    (aanvragen ?? []).filter((a) => past(a, { ...keuze, wachtOp: '' })),
    (a) => a.wachtOp,
  );
  return (
    <div className="werkvoorraad">
      <div className="werkvoorraad__titel">
        <Schermkop titel={domein.titel} />
      </div>
      <div role="status" id={STATUS_ID} tabIndex={-1}>
        {stand === undefined && <Paragraph>Werkvoorraad laden…</Paragraph>}
        {bericht && <Mededeling soort="info">{bericht}</Mededeling>}
      </div>
      {stand === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De werkvoorraad kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {aanvragen?.length === 0 && (
        <Kaart variant="overzicht" titel="Toegewezen aanvragen">
          <Paragraph>{domein.leeg}</Paragraph>
        </Kaart>
      )}
      {aanvragen && aanvragen.length > 0 && (
        <>
          <Lijstfilters geblokkeerd={bezig}>
            <Zoekveld veld={zoekveld} tekst={keuze.zoek} onZoek={(zoek) => kies({ zoek })} />
            <Termijnfilter
              aantal={(waarde) => (waarde === 'alle' ? perTermijn.length : aantalMetTermijn(waarde))}
              gekozen={keuze.termijn}
              geblokkeerd={bezig}
              onKies={(termijn) => kies({ termijn })}
            />
            <Filterlijst
              id="filter-wacht-op"
              label="Wacht op"
              leeg="Iedereen"
              opties={wachtOpKeuzes(
                // Een eigen aanvraag heeft een consulent, dus ze wacht nooit op de teamleider.
                domein.wachtOp.filter((w) => w !== 'teamleider'),
                true,
                domein.jeugd,
              )}
              aantal={aantalWachtOp}
              gekozen={keuze.wachtOp}
              onKies={(wachtOp) => kies({ wachtOp })}
            />
            <Filterlijst
              id="filter-stand"
              label="Stand"
              leeg="Alle standen"
              opties={domein.standen}
              aantal={aantalMetStand}
              gekozen={keuze.stand}
              onKies={(gekozen) => kies({ stand: gekozen })}
            />
            {(keuze.zoek || keuze.termijn !== 'alle' || keuze.stand || keuze.wachtOp) && (
              <Button
                purpose="secondary"
                onClick={() => {
                  kies(alles);
                  zoekveld.current?.focus();
                }}
              >
                Alles wissen
              </Button>
            )}
          </Lijstfilters>
          <Lijstkaart
            titel="Toegewezen aanvragen"
            kop={
              selectie.length > 0
                ? `${telling(selectie.length, aanvragen.length, 'aanvraag')}, eerst wat het eerst besloten moet zijn`
                : undefined
            }
            metUitleg={metUitleg}
            onUitleg={zetMetUitleg}
          >
            {selectie.length === 0 ? (
              <p role="status">Geen aanvragen met deze filters. Pas je selectie aan of wis de filters.</p>
            ) : (
              <>
                <Tabel
                  variant="overzicht"
                  bijschrift={`${domein.titel}: aanvragen op volgorde van de uiterste datum van het besluit`}
                  bijschriftVerborgen
                  kolommen={[
                    { kop: 'Aanvraag', smal: 'vrij', heel: true },
                    { kop: 'Termijn', smal: 'accent' },
                    { kop: 'Besluit uiterlijk' },
                    { kop: 'Wacht op' },
                    ...domein.eigen.map(({ kop }) => ({ kop })),
                    { kop: 'Stand' },
                    { kop: 'Actie', verborgen: true, smal: 'acties' },
                  ]}
                  rijen={pagina.regels.map((a) => ({
                    sleutel: a.id,
                    cellen: [
                      <Link key="id" id={linkId(a.id)} href={domein.adres(a.id)}>
                        {a.zaaknummer}
                      </Link>,
                      <Aanvraagtermijn
                        key="termijn"
                        aanvraag={a}
                        stand={domein.termijnstand(a)}
                        metUitleg={metUitleg}
                      />,
                      <BesluitUiterlijk key="uiterlijk" beslissing={a.beslissing} stand={domein.termijnstand(a)} />,
                      <WachtOp key="wacht-op" wie={a.wachtOp} eigen jeugd={domein.jeugd === true} />,
                      ...domein.eigen.map(({ cel }) => cel(a)),
                      <span key="stand" className="werkvoorraad__status">
                        {standVan(a)}
                      </span>,
                      a.stand === 'toegewezen' && (
                        <Button
                          key="oppakken"
                          purpose="secondary"
                          aria-label={`Oppakken aanvraag ${a.zaaknummer}`}
                          disabled={bezig}
                          onClick={() => void oppakken(a)}
                        >
                          Oppakken
                        </Button>
                      ),
                    ],
                  }))}
                />
                <Bladeren
                  pagina={pagina}
                  geblokkeerd={bezig}
                  onBlader={(nummer) => {
                    kies({}, nummer);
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
