import { DataBadge } from '@nl-design-system-candidate/data-badge-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import type { ReactNode } from 'react';
import { metPeildatum } from './adres';
import type { Cliënt } from './bff/client';
import { jeugdaanvraagscherm, type Jeugdzaakkop as Jeugdkop } from './bff/jeugd';
import { bijstandsaanvraagscherm, type Bijstandszaakkop } from './bff/inkomen';
import { isKlaar, type Zaakkop as Wmokop } from './bff/werkvoorraad';
import { Cliëntregel } from './Clientregel';
import { datum } from './opmaak';
import { termijnstandVanBijstand, werkstand } from './opmaak-bijstand';
import { Schermkop } from './Schermkop';
import { Tabbladen } from './Tabbladen';
import { TermijnBadge } from './Termijn';
import './zaakkop.css';

// De kop van een zaak (AUD-060, AUD-068): op elk scherm van een zaak hetzelfde nummer, van wie ze is, de stand, de termijn en de
// onderdelen als tabbladen. Een onderdeel is een eigen scherm met een eigen adres en een eigen raadpleging: een tabblad is een gewone
// link, en opent dus pas gegevens als je hem kiest. De API geeft de stand en de termijn; de kop rekent niets uit.

export type Zaakdeel =
  | 'Overzicht'
  | 'Verslag'
  | 'Verwijzing'
  | 'Beoordeling'
  | 'Berekening'
  | 'Documenten'
  | 'Besluit'
  | 'Doorsturen of sluiten'
  | 'Betaling'
  | 'Na het besluit'
  | 'Terugvorderen'
  | 'Dossier';

const PAD: Record<Zaakdeel, string> = {
  Overzicht: '',
  Verslag: '/verslag',
  Verwijzing: '/verwijzing',
  Beoordeling: '/beoordeling',
  Berekening: '/berekening',
  Documenten: '/documenten',
  Besluit: '/besluit',
  'Doorsturen of sluiten': '/einde',
  Betaling: '/betaling',
  'Na het besluit': '/vervolg',
  Terugvorderen: '/vervolgbesluit',
  Dossier: '/dossier',
};
const WMO: readonly Zaakdeel[] = ['Overzicht', 'Verslag', 'Documenten', 'Besluit'];
const JEUGD: readonly Zaakdeel[] = ['Overzicht', 'Beoordeling', 'Documenten', 'Besluit'];
/** Na een verwijzing van een arts komt de toets in de plaats van de beoordeling (R-113 van jeugd). */
const JEUGD_NA_VERWIJZING: readonly Zaakdeel[] = ['Overzicht', 'Verwijzing', 'Documenten', 'Besluit'];
/** De documenten staan bij bijzondere bijstand op het overzicht. */
const BIJSTAND: readonly Zaakdeel[] = ['Overzicht', 'Beoordeling', 'Berekening', 'Besluit', 'Betaling'];
/** Buiten de route is er in dit systeem niets te berekenen, te besluiten of te betalen. */
const BIJSTAND_BUITEN_DE_ROUTE: readonly Zaakdeel[] = ['Overzicht', 'Beoordeling'];

/** Wat er na het besluit bij komt (R-070) pas als dat er is. Terugvorderen staat er alleen als je daar bent: vanaf "Na het besluit" kom je er. */
function bijstandsdelen(kop: Bijstandszaakkop | undefined, deel: Zaakdeel): readonly Zaakdeel[] {
  if (kop && kop.buitenDeRoute.length > 0 && kop.besluit === 'geen concept') return BIJSTAND_BUITEN_DE_ROUTE;
  const besloten = kop?.besluit === 'bekendgemaakt' || kop?.besluit === 'vastgesteld, nog te versturen';
  const terugvorderen = deel === 'Terugvorderen';
  return [
    ...BIJSTAND,
    ...(besloten || terugvorderen || deel === 'Na het besluit' ? (['Na het besluit'] as const) : []),
    ...(terugvorderen ? (['Terugvorderen'] as const) : []),
    ...(besloten || deel === 'Dossier' ? (['Dossier'] as const) : []),
  ];
}

interface Kopprops {
  deel: Zaakdeel;
  /** Kreeg je geen toegang (of niet meer), dan zijn er geen onderdelen om te openen. */
  geenToegang: boolean;
  /** Het ID van de kop, voor een scherm dat er de focus heen zet. */
  kopId?: string;
  /** Een handeling op de hele zaak, zoals Oppakken. */
  children?: ReactNode;
}

function Zaakkop({
  soort,
  delen,
  adres,
  deel,
  geenToegang,
  kopId,
  zaaknummer,
  badges,
  wie,
  rechts,
  children,
}: Kopprops & {
  soort: 'Melding' | 'Aanvraag';
  delen: readonly Zaakdeel[];
  adres: (pad: string) => string;
  /** Undefined zolang de zaak er niet is. */
  zaaknummer: string | undefined;
  badges: ReactNode;
  wie: ReactNode;
  rechts?: ReactNode;
}) {
  return (
    <div className="zaakkop">
      <div className="zaakkop__regel">
        <Schermkop
          titel={deel === 'Overzicht' ? soort : deel}
          zaaknummer={zaaknummer}
          {...(kopId === undefined ? {} : { id: kopId, tabIndex: -1 })}
        >
          {soort}
          {zaaknummer !== undefined && (
            <>
              {' '}
              <span className="zaakkop__nummer">{zaaknummer}</span>
            </>
          )}
          {deel !== 'Overzicht' && <span className="uitvoeringsplatform-verborgen">, {deel.toLowerCase()}</span>}
        </Schermkop>
        {badges && <dl className="zaakkop__stand">{badges}</dl>}
        {(rechts || children) && (
          <div className="zaakkop__rechts">
            {rechts}
            {children}
          </div>
        )}
      </div>
      {wie}
      {!geenToegang && (
        <Tabbladen
          label="Onderdelen van de zaak"
          tabbladen={delen.map((d) => ({ naam: d, href: adres(PAD[d]), huidig: d === deel }))}
        />
      )}
    </div>
  );
}

const Badge = ({ wat, children }: { wat: string; children: ReactNode }) => (
  <div>
    <dt className="uitvoeringsplatform-verborgen">{wat}</dt>
    <dd>{children}</dd>
  </div>
);

/** Wat de kop nodig heeft; het antwoord van elke `GET` onder de zaak past erop. */
export interface WmozaakInDeKop {
  readonly zaaknummer: string;
  readonly cliënt: Cliënt;
  readonly zaakkop: Wmokop;
}
export interface JeugdzaakInDeKop {
  readonly zaaknummer: string;
  readonly zaakkop: Jeugdkop;
}
export interface BijstandszaakInDeKop {
  readonly zaaknummer: string;
  readonly zaakkop: Bijstandszaakkop;
}

/** De kop van een Wmo-zaak (R-052 van wmo-melding). */
export function WmoZaakkop({
  id,
  peildatum,
  zaak,
  ...rest
}: Kopprops & { id: string; peildatum: string | undefined; zaak: WmozaakInDeKop | undefined }) {
  return (
    <Zaakkop
      {...rest}
      soort="Melding"
      // Doorsturen en sluiten zijn zeldzaam: het tabblad staat er alleen als je daar bent, vanaf het overzicht kom je er.
      delen={rest.deel === 'Doorsturen of sluiten' ? [...WMO, rest.deel] : WMO}
      adres={(pad) => metPeildatum(`/meldingen/${encodeURIComponent(id)}${pad}`, peildatum)}
      zaaknummer={zaak?.zaaknummer}
      badges={
        zaak && (
          <>
            <Badge wat="Status">
              <DataBadge>{zaak.zaakkop.status}</DataBadge>
            </Badge>
            {/* Na het afronden of sluiten loopt er geen termijn meer; Termijnen op het overzicht zegt hoe het ging. */}
            {zaak.zaakkop.termijnstatus !== null && !isKlaar(zaak.zaakkop) && (
              <Badge wat="Termijn">
                <TermijnBadge melding={zaak.zaakkop} />
              </Badge>
            )}
          </>
        )
      }
      wie={zaak && <Cliëntregel cliënt={zaak.cliënt} />}
      rechts={zaak && peildatum && <span>Peildatum {datum(peildatum)}</span>}
    />
  );
}

/**
 * De kop van een aanvraag voor jeugdhulp (R-041 van jeugd): het kind en de ouder die aanvroeg, zonder geboortedatum. Na een verwijzing is er geen aanvrager
 * (R-111).
 */
export function JeugdZaakkop({ id, zaak, ...rest }: Kopprops & { id: string; zaak: JeugdzaakInDeKop | undefined }) {
  const naVerwijzing = zaak ? zaak.zaakkop.aanvrager === null : rest.deel === 'Verwijzing';
  const delen = naVerwijzing ? JEUGD_NA_VERWIJZING : JEUGD;
  return (
    <Zaakkop
      {...rest}
      soort="Aanvraag"
      // Zoals bij de Wmo: het tabblad staat er alleen als je daar bent.
      delen={rest.deel === 'Doorsturen of sluiten' ? [...delen, rest.deel] : delen}
      adres={(pad) => jeugdaanvraagscherm(id) + pad}
      zaaknummer={zaak?.zaaknummer}
      badges={
        zaak && (
          <>
            <Badge wat="Stand">
              <DataBadge>{zaak.zaakkop.stand}</DataBadge>
            </Badge>
            {zaak.zaakkop.termijn && (
              <Badge wat="Termijn">
                <TermijnBadge
                  melding={{
                    termijn: 'beslistermijn',
                    termijnstatus: zaak.zaakkop.termijn.status,
                    resterendeDagen: zaak.zaakkop.termijn.resterendeDagen,
                  }}
                />
              </Badge>
            )}
          </>
        )
      }
      wie={
        zaak && (
          <Paragraph>
            {`Kind: ${zaak.zaakkop.kind.naam}, ${zaak.zaakkop.kind.leeftijd === null ? 'leeftijd onbekend' : `${zaak.zaakkop.kind.leeftijd} jaar`} · ${zaak.zaakkop.aanvrager === null ? 'na een verwijzing' : `aangevraagd door ${zaak.zaakkop.aanvrager.naam}`}`}
          </Paragraph>
        )
      }
    />
  );
}

/**
 * De kop van een aanvraag voor bijzondere bijstand (R-061 en R-072 van inkomen): de inwoner, zonder leeftijd. Buiten de route is er in dit systeem niets te
 * berekenen of te besluiten (R-062); is er al een concept, dan blijft dat te lezen.
 */
export function BijstandZaakkop({
  id,
  zaak,
  ...rest
}: Kopprops & { id: string; zaak: BijstandszaakInDeKop | undefined }) {
  const kop = zaak?.zaakkop;
  // Zonder oppakken weigert de API elke vastlegging, ook na een herverdeling: zeg dat voordat iemand een formulier invult.
  const eerstOppakken = kop?.stand === 'toegewezen' && rest.deel !== 'Overzicht';
  return (
    <>
      <Zaakkop
        {...rest}
        soort="Aanvraag"
        delen={bijstandsdelen(kop, rest.deel)}
        adres={(pad) => bijstandsaanvraagscherm(id) + pad}
        zaaknummer={zaak?.zaaknummer}
        badges={
          kop && (
            <>
              <Badge wat="Stand">
                <DataBadge>{werkstand(kop)}</DataBadge>
              </Badge>
              {kop.termijn && (
                <Badge wat="Termijn">
                  <TermijnBadge
                    melding={{ termijnstatus: kop.termijn.status, resterendeDagen: kop.termijn.resterendeDagen }}
                  />
                </Badge>
              )}
              {termijnstandVanBijstand(kop) === 'staat stil' && (
                <Badge wat="Termijn">
                  <DataBadge>staat stil, wacht op stukken</DataBadge>
                </Badge>
              )}
            </>
          )
        }
        wie={kop && <Paragraph>Inwoner: {kop.inwoner.naam}</Paragraph>}
      />
      {eerstOppakken && (
        <Mededeling>
          <p>
            <strong>Je hebt deze aanvraag nog niet opgepakt.</strong> Pak haar op in het{' '}
            <Link href={bijstandsaanvraagscherm(id)}>overzicht</Link>. Daarna kun je hier iets vastleggen.
          </p>
        </Mededeling>
      )}
    </>
  );
}
