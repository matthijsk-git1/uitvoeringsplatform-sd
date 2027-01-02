import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import type { Lijstkeuze } from '@uitvoeringsplatform/design-system/keuzelijst';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { Schermkop } from './Schermkop';
import type { Herverdeelinvoer, Herverdeling, Teamoverdracht } from './bff/herverdelen';
import type { MijnTeam } from './bff/mijn-teams';
import type { Stapdomein } from './bff/stappen';
import type { Zaakverwijzing } from './bff/zaakverwijzing';
import { Aanvraagtermijn, BesluitUiterlijk, type MetTermijn, termijnkeuze, type Termijnstand } from './Aanvraagtermijn';
import { Emailsignaal } from './Emailsignaal';
import { useFocusNa } from './focus-na';
import { type Bericht, berichtNaAfloop } from './herverdeelbericht';
import { type Afloop, HerverdeelFormulier, handelingVoor } from './HerverdeelFormulier';
import './herverdelen.css';
import { Bladeren, Lijstkaart, NummerMetTeam, telling, WachtOp } from './Lijstdelen';
import { Teamtabs } from './Teamtabs';
import { Teamfilters, TERMIJNKEUZES } from './Teamfilters';
import { useTeamlijst } from './teamlijst';
import { type Teamnamen, teamnamen } from './teamnamen';
import './werkvoorraad.css';
import './teamwerkvoorraad.css';

// Het werk van de eigen teams in een domein met aanvragen: Jeugd (`./JeugdteamScherm.tsx`, R-041 van jeugd) en bijzondere bijstand
// (`./BijstandteamScherm.tsx`, R-072 van inkomen). De teamleider ziet de aanvragen zonder de inhoud, en wijst ze toe of herverdeelt ze. Eén lijst met
// zoeken, filters en bladeren, zoals bij de Wmo (`./teamlijst.ts`, AUD-068). Eén antwoord van de API geeft teams, consulenten en aanvragen, met een
// auditregel per team en per aanvraag. Geen link naar een aanvraag. Het formulier en de berichten zijn die van de Wmo (`./HerverdeelFormulier.tsx`,
// `./herverdeelbericht.ts`). [P] De eerste keer toewijzen vraagt geen reden, herverdelen wel.

/** Wat het scherm van een aanvraag nodig heeft; de rest leest het domein zelf. */
interface Teamaanvraag extends Zaakverwijzing, MetTermijn {
  consulent: string | null;
  wachtOp: string;
}
interface Aanvraagteam<A extends Teamaanvraag> extends MijnTeam {
  aanvragen: A[];
  emailNietVerstuurd: Zaakverwijzing[];
}

export interface Teamdomein<A extends Teamaanvraag> {
  /** Voor het tabblad "Waar ligt het werk" (ADR-0053). */
  domein: Stapdomein;
  titel: string;
  /** Als de gebruiker van geen team teamleider is. */
  geenTeam: string;
  /** Wie er in dit domein aan zet kan zijn. */
  wachtOp: readonly string[];
  /** Bij Jeugd heet de inwoner in `wachtOp` de ouder. */
  jeugd?: boolean;
  /** De keuzes in het filter Termijn naast een lopende termijn. */
  termijnkeuzes: readonly Lijstkeuze[];
  haal: () => Promise<Aanvraagteam<A>[]>;
  wijsToe: (id: string, invoer: Herverdeelinvoer) => Promise<Herverdeling>;
  /** Alleen als een aanvraag in dit domein naar een ander team kan. */
  naarTeam?: (id: string, invoer: Herverdeelinvoer) => Promise<Teamoverdracht>;
  termijnstand: (aanvraag: A) => Termijnstand;
  /** Is het besluit bekendgemaakt? Dan staat de aanvraag onderaan. */
  besloten: (aanvraag: A) => boolean;
  stand: (aanvraag: A) => string;
  /** Hoe de aanvraag begon, als dat iets zegt: bij Jeugd na een verwijzing (R-111 van jeugd). */
  begin?: (aanvraag: A) => string | undefined;
  /** Wat er in dit domein onder de lijst staat, met de namen van de eigen teams. */
  onder?: (namen: Teamnamen) => ReactNode;
}

const KOLOMMEN = [
  { kop: 'Aanvraag', smal: 'vrij', heel: true },
  { kop: 'Termijn', smal: 'accent' },
  { kop: 'Besluit uiterlijk' },
  { kop: 'Wacht op' },
  { kop: 'Stand' },
  { kop: 'Toegewezen', labelSmal: 'Consulent' },
  { kop: 'Actie', verborgen: true, smal: 'acties' },
] as const;

/**
 * De aanvragen van alle eigen teams in één lijst. Elk team komt al in de volgorde van de API: wat het eerst besloten moet
 * zijn bovenaan, zonder einddatum eronder en besloten onderaan. Het samenvoegen houdt die volgorde vast.
 */
function alleAanvragen<A extends Teamaanvraag>({ termijnstand, besloten }: Teamdomein<A>, teams: Aanvraagteam<A>[]) {
  const plek = (a: A) => `${besloten(a) ? 1 : 0} ${a.beslissing.einddatum ?? '9999'}`;
  return teams
    .flatMap((team) =>
      team.aanvragen.map((a) => ({
        ...a,
        team: team.id,
        toegewezenAan: a.consulent,
        termijnkeuze: termijnkeuze(a.termijn, termijnstand(a)),
      })),
    )
    .sort((a, b) => (plek(a) < plek(b) ? -1 : plek(a) > plek(b) ? 1 : 0));
}

const BERICHT_ID = 'team-bericht';
const knopId = (id: string) => `toewijzen-${id}`;
const formulierId = (id: string) => `toewijzen-formulier-${id}`;

export function AanvraagteamScherm<A extends Teamaanvraag>({ domein }: { domein: Teamdomein<A> }) {
  const [teams, zetTeams] = useState<Aanvraagteam<A>[]>();
  const [fout, zetFout] = useState(false);
  const [open, zetOpen] = useState<string>();
  const [bericht, zetBericht] = useState<Bericht>();
  const [bezig, zetBezig] = useState(false);
  const [metToelichting, zetMetToelichting] = useState(false);
  const [metUitleg, zetMetUitleg] = useState(false);
  const focusNa = useFocusNa();
  const namen = teamnamen({ teams: teams ?? [] }, 'aanvraag');
  const regels = alleAanvragen(domein, teams ?? []);
  const lijst = useTeamlijst(regels, {
    bekend: new Set(namen.consulenten.map((c) => c.id)),
    knopId,
    onWijzig: () => zetBericht(undefined),
  });
  const { keuze, selectie, pagina } = lijst;
  const geblokkeerd = open !== undefined || bezig;

  const { haal } = domein;
  const laad = useCallback(async (): Promise<Aanvraagteam<A>[] | undefined> => {
    try {
      const gevonden = await haal();
      zetTeams(gevonden);
      zetFout(false);
      return gevonden;
    } catch {
      zetFout(true);
      return undefined;
    }
  }, [haal]);

  useEffect(() => {
    void laad();
  }, [laad]);

  async function afloop({ id, zaaknummer }: Zaakverwijzing, gedaan: string, uitkomst: Afloop) {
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
    focusNa(lijst.volg(id, alleAanvragen(domein, getoond)) ? knopId(id) : BERICHT_ID);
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
        <Schermkop titel={domein.titel} />
      </div>
      {!teams && !fout && <p role="status">Teamwerkvoorraad ophalen…</p>}
      <Emailsignaal zaken={teams?.flatMap((t) => t.emailNietVerstuurd) ?? []} woord="aanvraag" />
      {regels.length > 0 && (
        <Teamfilters
          regels={regels}
          keuze={keuze}
          teams={(teams ?? []).map((t) => ({ waarde: t.id, label: t.naam }))}
          termijnen={[...TERMIJNKEUZES, ...domein.termijnkeuzes]}
          consulenten={namen.consulenten.map((c) => ({ waarde: c.id, label: c.label }))}
          wachtOp={domein.wachtOp}
          jeugd={domein.jeugd}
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
      {(teams || fout) && (
        <Lijstkaart
          titel="Aanvragen van mijn teams"
          tabbladen={<Teamtabs domein={domein.domein} huidig="lijst" />}
          kop={
            selectie.length > 0
              ? `${telling(selectie.length, regels.length, 'aanvraag')}, eerst wat het eerst besloten moet zijn`
              : undefined
          }
          metUitleg={metUitleg}
          onUitleg={zetMetUitleg}
        >
          {teams?.length === 0 && <Paragraph>{domein.geenTeam}</Paragraph>}
          {teams && teams.length > 0 && regels.length === 0 && (
            <Paragraph>Er liggen geen aanvragen bij jouw teams.</Paragraph>
          )}
          {regels.length > 0 && selectie.length === 0 && (
            <p role="status">Geen aanvragen met deze filters. Pas je selectie aan of wis de filters.</p>
          )}
          {selectie.length > 0 && (
            <>
              <Tabel
                variant="overzicht"
                bijschriftVerborgen
                bijschrift={`${domein.titel}: aanvragen van jouw teams op volgorde van de uiterste datum van het besluit`}
                kolommen={KOLOMMEN}
                rijen={pagina.regels.map((a) => {
                  const handeling = handelingVoor(a);
                  return {
                    sleutel: a.id,
                    cellen: [
                      <NummerMetTeam
                        key="nummer"
                        zaaknummer={a.zaaknummer}
                        team={namen.team(a.team) ?? a.team}
                        begin={domein.begin?.(a)}
                      />,
                      <Aanvraagtermijn
                        key="termijn"
                        aanvraag={a}
                        stand={domein.termijnstand(a)}
                        metUitleg={metUitleg}
                      />,
                      <BesluitUiterlijk key="uiterlijk" beslissing={a.beslissing} stand={domein.termijnstand(a)} />,
                      <WachtOp key="wacht-op" wie={a.wachtOp} jeugd={domein.jeugd === true} />,
                      domein.stand(a),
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
                        verstuur={domein.wijsToe}
                        {...(domein.naarTeam && { verstuurNaarTeam: domein.naarTeam })}
                        metReden={a.consulent !== null}
                        gevolg="De consulent ziet de aanvraag daarna in de eigen werkvoorraad en pakt haar zelf op."
                        termijn={`De termijn van het besluit ${termijnkeuze(a.termijn, domein.termijnstand(a)) === 'staat stil' ? 'staat stil' : 'loopt door'}.`}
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
      {teams && teams.length > 0 && domein.onder?.(namen)}
    </div>
  );
}
