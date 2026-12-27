import { DataBadge } from '@nl-design-system-candidate/data-badge-react/css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import type { ReactNode } from 'react';
import { metPeildatum } from './adres';
import type { Cliënt } from './bff/client';
import { jeugdaanvraagscherm, type Jeugdzaakkop as Jeugdkop } from './bff/jeugd';
import type { Zaakkop as Wmokop } from './bff/werkvoorraad';
import { Cliëntregel } from './Clientregel';
import { datum } from './opmaak';
import { Schermkop } from './Schermkop';
import { TermijnBadge } from './Termijn';
import './zaakkop.css';

// De kop van een zaak (AUD-060, AUD-068): op elk scherm van een zaak hetzelfde nummer, van wie ze is, de stand, de termijn en de
// onderdelen als tabbladen. Een onderdeel is een eigen scherm met een eigen adres en een eigen raadpleging: een tabblad is een gewone
// link, en opent dus pas gegevens als je hem kiest. De API geeft de stand en de termijn; de kop rekent niets uit.

export type Zaakdeel = 'Overzicht' | 'Verslag' | 'Beoordeling' | 'Documenten' | 'Besluit';

const PAD: Record<Zaakdeel, string> = {
  Overzicht: '',
  Verslag: '/verslag',
  Beoordeling: '/beoordeling',
  Documenten: '/documenten',
  Besluit: '/besluit',
};
const WMO: readonly Zaakdeel[] = ['Overzicht', 'Verslag', 'Documenten', 'Besluit'];
const JEUGD: readonly Zaakdeel[] = ['Overzicht', 'Beoordeling', 'Documenten', 'Besluit'];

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
        <nav className="zaakkop__delen" aria-label="Onderdelen van de zaak">
          <ul>
            {delen.map((d) => (
              <li key={d}>
                <Link href={adres(PAD[d])} {...(d === deel ? { 'aria-current': 'page' as const } : {})}>
                  {d}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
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
      delen={WMO}
      adres={(pad) => metPeildatum(`/meldingen/${encodeURIComponent(id)}${pad}`, peildatum)}
      zaaknummer={zaak?.zaaknummer}
      badges={
        zaak && (
          <>
            <Badge wat="Status">
              <DataBadge>{zaak.zaakkop.status}</DataBadge>
            </Badge>
            {/* Na het afronden loopt er geen termijn meer; Termijnen op het overzicht zegt hoe het ging. */}
            {zaak.zaakkop.termijnstatus !== null && zaak.zaakkop.status !== 'afgerond' && (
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

/** De kop van een aanvraag voor jeugdhulp (R-041 van jeugd): het kind en de ouder die aanvroeg, zonder geboortedatum. */
export function JeugdZaakkop({ id, zaak, ...rest }: Kopprops & { id: string; zaak: JeugdzaakInDeKop | undefined }) {
  return (
    <Zaakkop
      {...rest}
      soort="Aanvraag"
      delen={JEUGD}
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
            {`Kind: ${zaak.zaakkop.kind.naam}, ${zaak.zaakkop.kind.leeftijd === null ? 'leeftijd onbekend' : `${zaak.zaakkop.kind.leeftijd} jaar`} · aangevraagd door ${zaak.zaakkop.aanvrager.naam}`}
          </Paragraph>
        )
      }
    />
  );
}
