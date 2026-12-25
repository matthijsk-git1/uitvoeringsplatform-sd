import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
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
import { datum, datumOfOnbekend, standVanJeugdwerk } from './opmaak';
import { type Teamnamen, teamnamen } from './teamnamen';
import './overzicht.css';
import './werkvoorraad.css';
import './teamwerkvoorraad.css';

// Het werk van de eigen Jeugdteams (R-041 van jeugd): de jeugdteamleider ziet per team de aanvragen zonder de inhoud, en
// wijst ze toe of herverdeelt ze. `GET /api/jeugd/teams` geeft teams, consulenten en aanvragen in één antwoord, met een
// auditregel per team en per aanvraag. Geen kind, ouder, voorziening of hulpvraag, en geen link naar een aanvraag. Het
// formulier en de berichten zijn die van de Wmo (`./HerverdeelFormulier.tsx`, `./herverdeelbericht.ts`). [P] De eerste keer
// toewijzen vraagt geen reden, herverdelen wel.

const KOLOMMEN = [
  { kop: 'Aanvraag', smal: 'vrij', heel: true },
  { kop: 'Ontvangen op' },
  { kop: 'Besluit uiterlijk' },
  { kop: 'Stand' },
  { kop: 'Toegewezen', labelSmal: 'Consulent' },
  { kop: 'Actie', verborgen: true, smal: 'acties' },
] as const;

type Zaak = Pick<Jeugdteam['aanvragen'][number], 'id' | 'zaaknummer'>;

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
  const focusNa = useFocusNa();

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
    const lijst = await laad();
    zetBezig(false);
    const getoond = lijst ?? teams ?? [];
    const namen = teamnamen({ teams: getoond }, 'aanvraag');
    const aanvraag = getoond.flatMap((t) => t.aanvragen).find((a) => a.id === id);
    zetBericht(
      berichtNaAfloop(
        { woord: 'aanvraag', zaaknummer, gedaan, lijst: 'de lijst van jouw teams' },
        uitkomst,
        lijst && { ligtBij: aanvraag && namen.toegewezen(aanvraag.consulent) },
        namen,
      ),
    );
    focusNa(aanvraag ? knopId(id) : BERICHT_ID);
  }

  function openFormulier(id: string) {
    // Een getypte toelichting verdwijnt alleen met Annuleren (AUD-021).
    if (bezig || metToelichting) return;
    zetBericht(undefined);
    zetOpen((huidig) => (huidig === id ? undefined : id));
  }

  const namen = teamnamen({ teams: teams ?? [] }, 'aanvraag');
  return (
    <div className="uitvoeringsplatform-thema uitvoeringsplatform-werkplek werkplek-overzicht werkvoorraad teamwerkvoorraad">
      <div className="werkvoorraad__titel">
        <Schermkop titel="Teamwerkvoorraad Jeugd" />
      </div>
      {!teams && !fout && <p role="status">Teamwerkvoorraad ophalen…</p>}
      <Emailsignaal zaken={teams?.flatMap((t) => t.emailNietVerstuurd) ?? []} woord="aanvraag" />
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
      </div>
      {fout && (
        <Mededeling soort="fout" rol="alert">
          De teamwerkvoorraad kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {teams?.length === 0 && <Paragraph>Je bent van geen enkel Jeugdteam teamleider.</Paragraph>}
      {teams?.map((team) => (
        <Kaart key={team.id} variant="overzicht" titel={team.naam}>
          {team.aanvragen.length === 0 ? (
            <Paragraph>Er liggen geen aanvragen bij dit team.</Paragraph>
          ) : (
            <Teamtabel
              team={team}
              namen={namen}
              open={open}
              bezig={bezig}
              zetBezig={zetBezig}
              metToelichting={metToelichting}
              onToelichting={zetMetToelichting}
              onOpen={openFormulier}
              onAfloop={(zaak, gedaan, uitkomst) => void afloop(zaak, gedaan, uitkomst)}
            />
          )}
        </Kaart>
      ))}
    </div>
  );
}

function Teamtabel({
  team,
  namen,
  open,
  bezig,
  zetBezig,
  metToelichting,
  onToelichting,
  onOpen,
  onAfloop,
}: {
  team: Jeugdteam;
  namen: Teamnamen;
  open: string | undefined;
  bezig: boolean;
  zetBezig: (bezig: boolean) => void;
  metToelichting: boolean;
  onToelichting: (ingevuld: boolean) => void;
  onOpen: (id: string) => void;
  onAfloop: (zaak: Zaak, gedaan: string, uitkomst: Afloop) => void;
}) {
  return (
    <>
      <p className="werkvoorraad__volgorde">
        Op volgorde van de uiterste datum van het besluit; wat al besloten is, staat onderaan.
      </p>
      <Tabel
        variant="overzicht"
        bijschriftVerborgen
        bijschrift={`Aanvragen van ${team.naam} op volgorde van de uiterste datum van het besluit`}
        kolommen={KOLOMMEN}
        rijen={team.aanvragen.map((a) => {
          const zaak = { id: a.id, zaaknummer: a.zaaknummer, team: team.id, toegewezenAan: a.consulent };
          const handeling = handelingVoor(zaak);
          return {
            sleutel: a.id,
            cellen: [
              <strong key="nummer">{a.zaaknummer}</strong>,
              <time key="ontvangen" dateTime={a.datumVanOntvangst}>
                {datum(a.datumVanOntvangst)}
              </time>,
              datumOfOnbekend(a.beslissing.einddatum),
              <span key="stand" className="werkvoorraad__status">
                {standVanJeugdwerk(a.stand, a.bekendgemaakt)}
              </span>,
              namen.toegewezen(a.consulent),
              <Button
                key="toewijzen"
                id={knopId(a.id)}
                disabled={bezig || metToelichting}
                purpose="secondary"
                aria-label={`${handeling.naam} aanvraag ${a.zaaknummer}`}
                aria-expanded={open === a.id}
                aria-controls={open === a.id ? formulierId(a.id) : undefined}
                onClick={() => onOpen(a.id)}
              >
                {handeling.naam}
              </Button>,
            ],
            onder: open === a.id && (
              <HerverdeelFormulier
                id={formulierId(a.id)}
                zaak={zaak}
                woord="aanvraag"
                verstuur={wijsJeugdaanvraagToe}
                verstuurNaarTeam={jeugdaanvraagNaarTeam}
                metReden={a.consulent !== null}
                gevolg="De consulent ziet de aanvraag daarna in de eigen werkvoorraad en pakt haar zelf op."
                termijn="De termijn van het besluit loopt door."
                namen={namen}
                bezig={bezig}
                zetBezig={zetBezig}
                onToelichting={onToelichting}
                onAfloop={(uitkomst, gedaan) => onAfloop(a, gedaan, uitkomst)}
              />
            ),
          };
        })}
      />
    </>
  );
}
