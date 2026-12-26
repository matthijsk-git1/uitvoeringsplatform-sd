import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { useCallback, useEffect, useState } from 'react';
import { Schermkop } from './Schermkop';
import {
  haalJeugdteams,
  jeugdaanvraagNaarTeam,
  type Jeugdteam,
  type Jeugdteams,
  wijsJeugdaanvraagToe,
} from './bff/jeugd';
import { Emailsignaal } from './Emailsignaal';
import { useFocusNa } from './focus-na';
import { type Bericht, berichtNaAfloop } from './herverdeelbericht';
import { type Afloop, HerverdeelFormulier, handelingVoor } from './HerverdeelFormulier';
import './herverdelen.css';
import { BesluitUiterlijk, Jeugdtermijn } from './Jeugdtermijn';
import { Bladeren, Lijstkaart, telling } from './Lijstdelen';
import { standVanJeugdwerk } from './opmaak';
import { Teamfilters, TERMIJNKEUZES } from './Teamfilters';
import { useTeamlijst } from './teamlijst';
import { teamnamen } from './teamnamen';
import './werkvoorraad.css';
import './teamwerkvoorraad.css';

// Het werk van de eigen Jeugdteams (R-041 van jeugd): de jeugdteamleider ziet de aanvragen zonder de inhoud, en wijst ze
// toe of herverdeelt ze. Eén lijst met zoeken, filters en bladeren, zoals bij de Wmo (`./teamlijst.ts`, AUD-068). `GET /api/jeugd/teams` geeft teams, consulenten en aanvragen in één antwoord, met een
// auditregel per team en per aanvraag. Geen kind, ouder, voorziening of hulpvraag, en geen link naar een aanvraag. Het
// formulier en de berichten zijn die van de Wmo (`./HerverdeelFormulier.tsx`, `./herverdeelbericht.ts`). [P] De eerste keer
// toewijzen vraagt geen reden, herverdelen wel.

const KOLOMMEN = [
  { kop: 'Aanvraag', smal: 'vrij', heel: true },
  { kop: 'Team' },
  { kop: 'Termijn', smal: 'accent' },
  { kop: 'Besluit uiterlijk' },
  { kop: 'Stand' },
  { kop: 'Toegewezen', labelSmal: 'Consulent' },
  { kop: 'Actie', verborgen: true, smal: 'acties' },
] as const;

const TERMIJNEN = [
  ...TERMIJNKEUZES,
  { waarde: 'onbekend', label: 'Onbekend' },
  { waarde: 'geen', label: 'Geen lopende termijn' },
];

type Zaak = Pick<Jeugdteam['aanvragen'][number], 'id' | 'zaaknummer'>;

/** Loopt er nog een beslistermijn? Niet na het bekendmaken en niet na het sluiten van het dossier (R-038). */
const loopt = (a: Jeugdteam['aanvragen'][number]): boolean => !a.bekendgemaakt && a.stand !== 'gesloten';

/**
 * De aanvragen van alle eigen teams in één lijst. Elk team komt al in de volgorde van de API: wat het eerst besloten moet
 * zijn bovenaan, zonder einddatum eronder en besloten onderaan. Het samenvoegen houdt die volgorde vast.
 */
function alleAanvragen(teams: Jeugdteams) {
  const plek = (a: Jeugdteam['aanvragen'][number]) => `${a.bekendgemaakt ? 1 : 0} ${a.beslissing.einddatum ?? '9999'}`;
  return teams
    .flatMap((team) =>
      team.aanvragen.map((a) => ({
        ...a,
        team: team.id,
        toegewezenAan: a.consulent,
        termijnkeuze: a.termijn?.status ?? (loopt(a) ? 'onbekend' : 'geen'),
      })),
    )
    .sort((a, b) => (plek(a) < plek(b) ? -1 : plek(a) > plek(b) ? 1 : 0));
}

const BERICHT_ID = 'jeugdteam-bericht';
const knopId = (id: string) => `toewijzen-${id}`;
const formulierId = (id: string) => `toewijzen-formulier-${id}`;

export function JeugdteamScherm() {
  const [teams, zetTeams] = useState<Jeugdteams>();
  const [fout, zetFout] = useState(false);
  const [open, zetOpen] = useState<string>();
  const [bericht, zetBericht] = useState<Bericht>();
  const [bezig, zetBezig] = useState(false);
  const [metToelichting, zetMetToelichting] = useState(false);
  const [metUitleg, zetMetUitleg] = useState(false);
  const focusNa = useFocusNa();
  const namen = teamnamen({ teams: teams ?? [] }, 'aanvraag');
  const regels = alleAanvragen(teams ?? []);
  const lijst = useTeamlijst(regels, {
    bekend: new Set(namen.consulenten.map((c) => c.id)),
    knopId,
    onWijzig: () => zetBericht(undefined),
  });
  const { keuze, selectie, pagina } = lijst;
  const geblokkeerd = open !== undefined || bezig;

  const laad = useCallback(async (): Promise<Jeugdteams | undefined> => {
    try {
      const gevonden = await haalJeugdteams();
      zetTeams(gevonden);
      zetFout(false);
      return gevonden;
    } catch {
      zetFout(true);
      return undefined;
    }
  }, []);

  useEffect(() => {
    void laad();
  }, [laad]);

  async function afloop({ id, zaaknummer }: Zaak, gedaan: string, uitkomst: Afloop) {
    zetOpen(undefined);
    if (uitkomst.soort === 'geannuleerd') {
      focusNa(knopId(id));
      return;
    }
    zetBezig(true);
    const nieuw = await laad();
    zetBezig(false);
    const getoond = nieuw ?? teams ?? [];
    const nieuweNamen = teamnamen({ teams: getoond }, 'aanvraag');
    const aanvraag = getoond.flatMap((t) => t.aanvragen).find((a) => a.id === id);
    zetBericht(
      berichtNaAfloop(
        { woord: 'aanvraag', zaaknummer, gedaan, lijst: 'de lijst van jouw teams' },
        uitkomst,
        nieuw && { ligtBij: aanvraag && nieuweNamen.toegewezen(aanvraag.consulent) },
        nieuweNamen,
      ),
    );
    focusNa(lijst.volg(id, alleAanvragen(getoond)) ? knopId(id) : BERICHT_ID);
  }

  function openFormulier(id: string) {
    // Een getypte toelichting verdwijnt alleen met Annuleren (AUD-021).
    if (bezig || metToelichting) return;
    lijst.vergeetBuiten();
    zetBericht(undefined);
    zetOpen((huidig) => (huidig === id ? undefined : id));
  }

  return (
    <div className="werkvoorraad teamwerkvoorraad">
      <div className="werkvoorraad__titel">
        <Schermkop titel="Teamwerkvoorraad Jeugd" />
      </div>
      {!teams && !fout && <p role="status">Teamwerkvoorraad ophalen…</p>}
      <Emailsignaal zaken={teams?.flatMap((t) => t.emailNietVerstuurd) ?? []} woord="aanvraag" />
      {regels.length > 0 && (
        <Teamfilters
          regels={regels}
          keuze={keuze}
          teams={(teams ?? []).map((t) => ({ waarde: t.id, label: t.naam }))}
          termijnen={TERMIJNEN}
          consulenten={namen.consulenten.map((c) => ({ waarde: c.id, label: c.label }))}
          geblokkeerd={geblokkeerd}
          kies={lijst.kies}
        />
      )}
      {/* Eén blok voor de bevestiging en de fout, zodat de focus erheen kan als de regel weg is. */}
      <div id={BERICHT_ID} tabIndex={-1}>
        <div role="status">
          {bericht?.soort === 'bevestiging' && <Mededeling soort="info">{bericht.tekst}</Mededeling>}
        </div>
        {bericht?.soort === 'fout' && (
          <Mededeling soort="fout" rol="alert">
            {bericht.tekst}
          </Mededeling>
        )}
        {lijst.buiten && (
          <p>
            De aanvraag valt buiten je selectie.{' '}
            <Button purpose="secondary" onClick={lijst.toonBuiten}>
              Toon {lijst.buiten.zaaknummer} in de lijst
            </Button>
          </p>
        )}
      </div>
      {fout && (
        <Mededeling soort="fout" rol="alert">
          De teamwerkvoorraad kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {teams?.length === 0 && <Paragraph>Je bent van geen enkel Jeugdteam teamleider.</Paragraph>}
      {teams && teams.length > 0 && regels.length === 0 && (
        <Paragraph>Er liggen geen aanvragen bij jouw teams.</Paragraph>
      )}
      {regels.length > 0 && (
        <Lijstkaart
          titel="Aanvragen van mijn teams"
          kop={
            selectie.length > 0
              ? `${telling(selectie.length, regels.length, 'aanvraag')}, eerst wat het eerst besloten moet zijn`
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
                bijschriftVerborgen
                bijschrift="Teamwerkvoorraad Jeugd: aanvragen van jouw teams op volgorde van de uiterste datum van het besluit"
                kolommen={KOLOMMEN}
                rijen={pagina.regels.map((a) => {
                  const handeling = handelingVoor(a);
                  return {
                    sleutel: a.id,
                    cellen: [
                      <strong key="nummer">{a.zaaknummer}</strong>,
                      <div key="team" className="teamnaam">
                        {namen.team(a.team)}
                      </div>,
                      <Jeugdtermijn key="termijn" aanvraag={a} loopt={loopt(a)} metUitleg={metUitleg} />,
                      <BesluitUiterlijk key="uiterlijk" beslissing={a.beslissing} />,
                      <span key="stand" className="werkvoorraad__status">
                        {standVanJeugdwerk(a.stand, a.bekendgemaakt)}
                      </span>,
                      <div key="consulent" className="teamconsulent">
                        {namen.toegewezen(a.consulent)}
                      </div>,
                      <Button
                        key="toewijzen"
                        id={knopId(a.id)}
                        disabled={bezig || metToelichting}
                        purpose="secondary"
                        aria-label={`${handeling.naam} aanvraag ${a.zaaknummer}`}
                        aria-expanded={open === a.id}
                        aria-controls={open === a.id ? formulierId(a.id) : undefined}
                        onClick={() => openFormulier(a.id)}
                      >
                        {handeling.naam}
                      </Button>,
                    ],
                    onder: open === a.id && (
                      <HerverdeelFormulier
                        id={formulierId(a.id)}
                        zaak={a}
                        woord="aanvraag"
                        verstuur={wijsJeugdaanvraagToe}
                        verstuurNaarTeam={jeugdaanvraagNaarTeam}
                        metReden={a.consulent !== null}
                        gevolg="De consulent ziet de aanvraag daarna in de eigen werkvoorraad en pakt haar zelf op."
                        termijn="De termijn van het besluit loopt door."
                        namen={namen}
                        bezig={bezig}
                        zetBezig={zetBezig}
                        onToelichting={zetMetToelichting}
                        onAfloop={(uitkomst, gedaan) => void afloop(a, gedaan, uitkomst)}
                      />
                    ),
                  };
                })}
              />
              <Bladeren pagina={pagina} geblokkeerd={geblokkeerd} onBlader={lijst.blader} />
            </>
          )}
        </Lijstkaart>
      )}
    </div>
  );
}
