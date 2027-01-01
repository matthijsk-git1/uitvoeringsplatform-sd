import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { Fragment, useEffect, useState } from 'react';
import { metPeildatum } from './adres';
import { type Duur, haalStappen, type Stap, type Stapdomein, type Stappenoverzicht } from './bff/stappen';
import { Lijstkaart, WachtOp } from './Lijstdelen';
import { datum } from './opmaak';
import { Schermkop } from './Schermkop';
import { stappenpad, Teamtabs } from './Teamtabs';
import './werkvoorraad.css';

// Waar ligt het werk (ADR-0053): per eigen team en per stap hoeveel zaken er nu liggen en hoelang de langst wachtende, en hoelang de stap duurde bij wat
// in de laatste drie maanden klaar kwam (R-086). Bij de Wmo op
// `/team/waar-ligt-het-werk` (R-083), bij Jeugd onder `/jeugd/team` (R-084 van jeugd) en bij bijzondere bijstand onder `/bijstand/team` (R-085 van
// inkomen). Alleen aantallen, dus één auditregel per team. Een stap openen is een eigen raadpleging (`./ZakenInStapScherm.tsx`).

/** Zoals de stap op het scherm heet. */
export const STAPNAAM: Record<Stap, string> = {
  toewijzen: 'Toewijzen',
  onderzoek: 'Onderzoek',
  aanvraag: 'Aanvraag doen',
  taak: 'Taak afhandelen',
  voorbereiden: 'Besluit voorbereiden',
  stukken: 'Stukken aanleveren',
  toetsen: 'Toetsen',
  vaststellen: 'Vaststellen',
  versturen: 'Versturen per post',
  antwoord: 'Antwoord van de aanbieder',
  betalen: 'Betalen',
};

const DOMEIN: Record<Stapdomein, { titel: string; geenTeam: string }> = {
  Wmo: { titel: 'Teamwerkvoorraad', geenTeam: 'Je bent van geen enkel team de teamleider.' },
  Jeugd: { titel: 'Teamwerkvoorraad Jeugd', geenTeam: 'Je bent van geen enkel Jeugdteam teamleider.' },
  'Bijzondere bijstand': {
    titel: 'Teamwerkvoorraad bijzondere bijstand',
    geenTeam: 'Je bent van geen enkel team van Inkomen teamleider.',
  },
};

export const inDagen = (dagen: number): string => (dagen === 1 ? '1 dag' : `${dagen} dagen`);

const TE_WEINIG = 'te weinig zaken';
const inTekst = (duur: Duur): string =>
  duur === null ? TE_WEINIG : `${inDagen(duur.meestal)}, 9 van de 10 binnen ${inDagen(duur.negenVanTien)}`;

const KOLOMMEN = [
  { kop: 'Stap', smal: 'vrij' },
  { kop: 'Wacht op' },
  { kop: 'Zaken nu' },
  { kop: 'Langst wachtend' },
  { kop: 'Duurde meestal' },
] as const;

const DOORLOOPTIJD = [{ kop: 'Van ontvangst tot bekendmaken', smal: 'vrij' }, { kop: 'Duurde meestal' }] as const;

type Team = Stappenoverzicht['teams'][number];

/** De hele doorlooptijd van wat klaar is. De inwoner staat er alleen bij als er een stap is waarin een zaak op de inwoner wacht. */
function Doorlooptijd({ team, jeugd }: { team: Team; jeugd: boolean }) {
  const { geheel, gemeente, inwoner } = team.terugblik;
  const metInwoner = team.stappen.some((s) => s.wachtOp === 'inwoner');
  const rijen: [string, Duur][] = [
    ['Hele doorlooptijd', geheel],
    ...(metInwoner && geheel !== null
      ? ([
          ['Daarvan bij de gemeente', gemeente],
          [jeugd ? 'Daarvan bij de ouder' : 'Daarvan bij de inwoner', inwoner],
        ] satisfies [string, Duur][])
      : []),
  ];
  return (
    <Tabel
      variant="overzicht"
      bijschrift={`${team.naam}, ${geheel === null ? 'doorlooptijd' : `doorlooptijd van ${geheel.aantal} zaken`}`}
      kolommen={DOORLOOPTIJD}
      rijen={rijen.map(([naam, duur]) => ({ sleutel: naam, cellen: [naam, inTekst(duur)] }))}
    />
  );
}

export function StappenScherm({ domein, peildatum }: { domein: Stapdomein; peildatum?: string | undefined }) {
  const { titel, geenTeam } = DOMEIN[domein];
  const jeugd = domein === 'Jeugd';
  const [stand, zetStand] = useState<Stappenoverzicht | 'fout'>();

  useEffect(() => {
    let actief = true;
    void haalStappen(domein, peildatum)
      .catch(() => 'fout' as const)
      .then((overzicht) => {
        if (actief) zetStand(overzicht);
      });
    return () => {
      actief = false;
    };
  }, [domein, peildatum]);

  const overzicht = stand === 'fout' ? undefined : stand;
  return (
    <div className="werkvoorraad">
      <div className="werkvoorraad__titel">
        <Schermkop titel={`${titel}, waar ligt het werk`}>
          {titel}
          <span className="uitvoeringsplatform-verborgen">, waar ligt het werk</span>
        </Schermkop>
        {overzicht && <span>Peildatum {datum(overzicht.peildatum)}.</span>}
      </div>
      <div role="status">{stand === undefined && <Paragraph>Aantallen per stap ophalen…</Paragraph>}</div>
      {stand === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De aantallen per stap konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand !== undefined && (
        <Lijstkaart
          titel="Waar ligt het werk"
          tabbladen={<Teamtabs domein={domein} huidig="stappen" peildatum={peildatum} />}
          kop={undefined}
        >
          {overzicht?.teams.length === 0 && <Paragraph>{geenTeam}</Paragraph>}
          {overzicht && overzicht.teams.length > 0 && (
            <>
              <Paragraph>
                De dagen tellen vanaf het begin van de stap. Een andere consulent zet de telling niet terug. Kies een
                stap om de zaken te zien.
              </Paragraph>
              <Paragraph>
                “Duurde meestal” gaat over zaken die klaar kwamen sinds {datum(overzicht.terugblikVanaf)}: de middelste
                zaak, en binnen hoeveel dagen 9 van de 10 klaar waren. Bij minder dan vijf zaken staat er geen getal.
              </Paragraph>
            </>
          )}
          {overzicht?.teams.map((team) => (
            <Fragment key={team.id}>
              <Doorlooptijd team={team} jeugd={jeugd} />
              <Tabel
                variant="overzicht"
                bijschrift={team.naam}
                kolommen={KOLOMMEN}
                rijen={team.stappen.map(({ stap, wachtOp, aantal, langstWachtend, duurde }) => ({
                  sleutel: stap,
                  cellen: [
                    aantal === 0 ? (
                      STAPNAAM[stap]
                    ) : (
                      <Link
                        key="stap"
                        href={metPeildatum(`${stappenpad(domein)}/${encodeURIComponent(team.id)}/${stap}`, peildatum)}
                      >
                        {STAPNAAM[stap]}
                        {/* Bij twee teams heet een link anders twee keer hetzelfde (WCAG 2.4.4). */}
                        <span className="uitvoeringsplatform-verborgen">, {team.naam}</span>
                      </Link>
                    ),
                    <WachtOp key="wacht-op" wie={wachtOp} jeugd={jeugd} />,
                    aantal,
                    langstWachtend === null ? 'geen' : inDagen(langstWachtend),
                    // Van een taak die klaar is, is niet overal bekend wanneer: die dagen tellen bij de stap waarin de zaak toen lag.
                    stap === 'taak' ? 'telt bij de andere stappen' : inTekst(duurde),
                  ],
                }))}
              />
            </Fragment>
          ))}
        </Lijstkaart>
      )}
    </div>
  );
}
