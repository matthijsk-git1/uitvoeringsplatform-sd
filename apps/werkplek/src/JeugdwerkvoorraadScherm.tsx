import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useEffect, useRef, useState } from 'react';
import { Schermkop } from './Schermkop';
import { haalJeugdwerkvoorraad, JEUGD_WACHT_OP, type Jeugdwerkvoorraad, pakJeugdaanvraagOp } from './bff/jeugd';
import { useFocusNa } from './focus-na';
import { JEUGDTAAK } from './JeugdTaken';
import { BesluitUiterlijk, Jeugdtermijn } from './Jeugdtermijn';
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
import { standVanJeugdwerk } from './opmaak';
import './werkvoorraad.css';

// De werkvoorraad van de jeugdconsulent (R-041 van jeugd): de aanvragen die nu aan jou zijn toegewezen, wat het eerst
// besloten moet zijn bovenaan. `GET /api/jeugd/werkvoorraad`, met een auditregel per aanvraag. Geen naam van een kind of
// ouder in de lijst: die staan pas op de zaak.

const KOLOMMEN = [
  { kop: 'Aanvraag', smal: 'vrij', heel: true },
  { kop: 'Termijn', smal: 'accent' },
  { kop: 'Besluit uiterlijk' },
  { kop: 'Wacht op' },
  { kop: 'Voorziening' },
  { kop: 'Open taken' },
  { kop: 'Stand' },
  { kop: 'Actie', verborgen: true, smal: 'acties' },
] as const;

type Aanvraag = Jeugdwerkvoorraad[number];

const standVan = (a: Aanvraag): string => standVanJeugdwerk(a.stand, a.besluit === 'bekendgemaakt');
const STANDEN = [
  { waarde: 'toegewezen', label: 'Toegewezen' },
  { waarde: 'in behandeling', label: 'In behandeling' },
  { waarde: 'besluit bekendgemaakt', label: 'Besluit bekendgemaakt' },
  { waarde: 'gesloten', label: 'Gesloten' },
];

/** Een eigen aanvraag heeft een consulent, dus ze wacht nooit op de teamleider (R-041 van jeugd). */
const WACHT_OP_KEUZES = wachtOpKeuzes(
  JEUGD_WACHT_OP.filter((w) => w !== 'teamleider'),
  true,
);

const alles: { zoek: string; termijn: Termijnwaarde; stand: string; wachtOp: string } = {
  zoek: '',
  termijn: 'alle',
  stand: '',
  wachtOp: '',
};

const past = (a: Aanvraag, keuze: typeof alles): boolean =>
  (keuze.termijn === 'alle' || a.termijn?.status === keuze.termijn) &&
  (!keuze.stand || standVan(a) === keuze.stand) &&
  (!keuze.wachtOp || a.wachtOp === keuze.wachtOp) &&
  pastBijZoekterm(a.zaaknummer, zoeksleutel(keuze.zoek));

const STATUS_ID = 'jeugdwerk-bericht';
const linkId = (id: string) => `aanvraag-${id}`;

export function JeugdwerkvoorraadScherm() {
  const [stand, zetStand] = useState<Jeugdwerkvoorraad | 'fout'>();
  const [bericht, zetBericht] = useState('');
  const [bezig, zetBezig] = useState(false);
  const [keuze, zetKeuze] = useState(alles);
  const [gevraagd, zetGevraagd] = useState(0);
  const [metUitleg, zetMetUitleg] = useState(false);
  const zoekveld = useRef<HTMLInputElement>(null);
  const focusNa = useFocusNa();

  const laad = () => haalJeugdwerkvoorraad().catch(() => 'fout' as const);

  useEffect(() => {
    let actief = true;
    void laad().then((lijst) => {
      if (actief) zetStand(lijst);
    });
    return () => {
      actief = false;
    };
  }, []);

  async function oppakken(aanvraag: Jeugdwerkvoorraad[number]) {
    // De knop blijft bij aria-disabled focusbaar; blokkeer ook een tweede klik.
    if (bezig) return;
    zetBezig(true);
    zetBericht('');
    const tekst = await pakJeugdaanvraagOp(aanvraag);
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
        <Schermkop titel="Werkvoorraad Jeugd" />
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
          <Paragraph>Er zijn geen aanvragen voor jeugdhulp aan jou toegewezen.</Paragraph>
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
              opties={WACHT_OP_KEUZES}
              aantal={aantalWachtOp}
              gekozen={keuze.wachtOp}
              onKies={(wachtOp) => kies({ wachtOp })}
            />
            <Filterlijst
              id="filter-stand"
              label="Stand"
              leeg="Alle standen"
              opties={STANDEN}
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
                  bijschrift="Werkvoorraad Jeugd: aanvragen op volgorde van de uiterste datum van het besluit"
                  bijschriftVerborgen
                  kolommen={KOLOMMEN}
                  rijen={pagina.regels.map((a) => ({
                    sleutel: a.id,
                    cellen: [
                      <Link key="id" id={linkId(a.id)} href={`/jeugd/aanvragen/${encodeURIComponent(a.id)}`}>
                        {a.zaaknummer}
                      </Link>,
                      <Jeugdtermijn
                        key="termijn"
                        aanvraag={a}
                        loopt={a.besluit !== 'bekendgemaakt' && a.stand !== 'gesloten'}
                        metUitleg={metUitleg}
                      />,
                      <BesluitUiterlijk key="uiterlijk" beslissing={a.beslissing} />,
                      <WachtOp key="wacht-op" wie={a.wachtOp} eigen />,
                      a.voorziening,
                      a.taken.length === 0 ? 'geen' : a.taken.map((taak) => JEUGDTAAK[taak].naam).join(', '),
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
