import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { useState } from 'react';
import { jeugdaanvraagscherm, type Jeugdzaak, wachtOpBesluit } from './bff/jeugd';
import { type JeugdgezagOpgevraagd, vraagGezagOp } from './bff/jeugdverwijzing';
import type { Gevraagd, Gezagsdrager, Toetsvraag, Verwijzertype, Verwijzing } from './bff/verwijzing';
import type { Punt } from './EerstNodig';
import { GEZAG } from './JeugdGezag';
import { type Handelprops, hoofdletter } from './Jeugdhandeling';
import { waaromNietNaVerwijzing, weigering } from './jeugdeisen';
import { datum, tijdstip } from './opmaak';

// Een zaak die met een verwijzing van een arts begon (R-111 tot en met R-114 van jeugd; ADR-0058): er is geen aanvrager en geen hulpvraag, maar een
// verzoek van een aanbieder. Wat hij vroeg, wat de gezagsbron zei en wat er nog in de weg staat. De API leidt alles af; het scherm toont het. Het
// commentaar van de aanbieder is vrije tekst over een kind: nooit in browseropslag of in een log.

const BEDRAG = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });

/** De arts zoals hij in een zin past; de andere typen handelt de gemeente buiten het platform af. */
export const verwijzerInWoorden = (type: Verwijzertype): string =>
  type === 'geen verwijzer' ? 'niemand: de aanbieder noemt geen verwijzer' : type;

/** Wat de aanbieder vroeg: bij de zaak, de toets en het besluit hetzelfde. */
export function Gevraagdregels({ gevraagd: g }: { gevraagd: Gevraagd }) {
  const product = [g.categorie && `categorie ${g.categorie}`, g.code && `code ${g.code}`].filter(Boolean).join(', ');
  return (
    <>
      <dt>Gevraagd product</dt>
      <dd>{product === '' ? 'niet genoemd' : hoofdletter(product)}</dd>
      <dt>Gevraagde periode</dt>
      <dd>
        {g.einddatum === null
          ? `Vanaf ${datum(g.ingangsdatum)}, zonder einddatum`
          : `${datum(g.ingangsdatum)} tot en met ${datum(g.einddatum)}`}
      </dd>
      <dt>Gevraagde omvang</dt>
      <dd>{g.omvang === null ? 'niet genoemd' : `${g.omvang.volume} ${g.omvang.eenheid} ${g.omvang.frequentie}`}</dd>
      {g.budget !== null && (
        <>
          <dt>Gevraagd budget</dt>
          <dd>{BEDRAG.format(g.budget)}</dd>
        </>
      )}
      <dt>Referentie van de aanbieder</dt>
      <dd>{g.referentie}</dd>
    </>
  );
}

const KENT_DE_OUDER = (bekend: boolean | null): string => {
  if (bekend === null) return 'niet genoemd';
  return bekend ? 'ja' : 'nee';
};

/** Het verzoek van de aanbieder, met wie er verwees. Alleen voor de consulent met de zaak. */
export function Verwijzingskaart({ verwijzing: v, variant }: { verwijzing: Verwijzing; variant?: 'overzicht' }) {
  const wie = [v.verwijzer.naam, v.verwijzer.code && `AGB-code ${v.verwijzer.code}`].filter(Boolean).join(', ');
  return (
    <Kaart titel="Verwijzing" {...(variant && { variant })}>
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Verwezen door</dt>
        <dd>
          {hoofdletter(verwijzerInWoorden(v.verwijzer.type))}
          {wie !== '' && ` (${wie})`}
        </dd>
        <dt>Aanbieder die erom vroeg</dt>
        <dd>{v.aanbieder}</dd>
        <Gevraagdregels gevraagd={v.gevraagd} />
        <dt>Kent de aanbieder de ouder met gezag?</dt>
        <dd>{KENT_DE_OUDER(v.gezagsdragerBekend)}</dd>
        {v.commentaar !== null && (
          <>
            <dt>Opmerking van de aanbieder</dt>
            <dd className="uitvoeringsplatform-vrije-tekst">{v.commentaar}</dd>
          </>
        )}
      </dl>
    </Kaart>
  );
}

/** Wat de bron zei en wie de brief krijgt. Houdt het gezag iets tegen, dan staat de knop in het blok "Eerst nodig". */
export function GezagNaVerwijzing({
  zaak,
  verwijzing,
  onAfloop,
  knopStaatBoven,
}: Handelprops & { verwijzing: Verwijzing; knopStaatBoven: boolean }) {
  return (
    <Kaart variant="overzicht" titel="Gezag">
      <dl className="uitvoeringsplatform-gegevens">
        <dt>Volgens de gezagsbron</dt>
        <dd>
          {zaak.gezag === null
            ? 'nog niet opgevraagd'
            : `${GEZAG[zaak.gezag.antwoord]}${zaak.gezag.inOnderzoek ? ', in onderzoek' : ''} (${tijdstip(zaak.gezag.op)})`}
        </dd>
        {verwijzing.gezagsdragers.length > 0 && (
          <>
            <dt>Krijgt een brief met het besluit</dt>
            {verwijzing.gezagsdragers.map((g) => (
              <dd key={g.id}>
                {g.naam}
                {g.geblokkeerd && ', geblokkeerd'}
                {g.briefGeopendOp !== null && `, brief geopend op ${tijdstip(g.briefGeopendOp)}`}
              </dd>
            ))}
          </>
        )}
      </dl>
      {!knopStaatBoven && magGezagOpvragen(zaak) && zaak.besluit !== 'bekendgemaakt' && (
        <GezagOpvragenKnop zaak={zaak} onAfloop={onAfloop} />
      )}
    </Kaart>
  );
}

const magGezagOpvragen = (zaak: Jeugdzaak): boolean => zaak.stand === 'in behandeling';

const NA_HET_OPVRAGEN: Record<JeugdgezagOpgevraagd['uitkomst'], { soort: 'info' | 'fout'; tekst: string }> = {
  vastgesteld: { soort: 'info', tekst: 'Het gezag is vastgesteld. Bij Gezag staat wie de brief krijgt.' },
  'niet vastgesteld': {
    soort: 'fout',
    tekst:
      'De gezagsbron antwoordde, maar het gezag staat niet vast. In het blok "Eerst nodig" staat wat je kunt doen.',
  },
  'bron niet bereikbaar': {
    soort: 'fout',
    tekst: 'De gezagsbron antwoordt niet. Er is niets veranderd; probeer het later opnieuw.',
  },
};

function GezagOpvragenKnop({ zaak, onAfloop }: Handelprops) {
  const [bezig, zetBezig] = useState(false);

  async function opvragen() {
    if (bezig) return;
    zetBezig(true);
    const nietGedaan = 'Het gezag is niet opgevraagd';
    const uitkomst = await vraagGezagOp(zaak.id).catch(() => undefined);
    zetBezig(false);
    if (uitkomst?.soort === 'gedaan') return onAfloop(NA_HET_OPVRAGEN[uitkomst.antwoord.uitkomst]);
    onAfloop({
      soort: 'fout',
      tekst:
        uitkomst === undefined || uitkomst.soort === 'ongeldig'
          ? `${nietGedaan}. Probeer het opnieuw.`
          : weigering(uitkomst, nietGedaan),
    });
  }

  return (
    <Button purpose="secondary" disabled={bezig} onClick={() => void opvragen()}>
      {zaak.gezag === null ? 'Gezag opvragen' : 'Gezag opnieuw opvragen'}
    </Button>
  );
}

const VRAAG: Record<Toetsvraag, string> = {
  'toets woonplaats': 'de woonplaats van het kind',
  'toets verwijzing': 'de verwijzing van de arts',
  'toets contract': 'het contract en de verordening',
};
const opsomming = (delen: readonly string[]): string =>
  delen.length < 2 ? delen.join('') : `${delen.slice(0, -1).join(', ')} en ${delen.at(-1)}`;

/** De vragen van R-113 die nog open staan, als zin. */
export const nogTeBeantwoorden = (vragen: readonly Toetsvraag[]): string =>
  `Beantwoord eerst ${vragen.length === 1 ? 'de vraag' : 'de vragen'} over ${opsomming(vragen.map((v) => VRAAG[v]))}. Zo kan het besluit niet worden aangeboden.`;

/** Wat de drie antwoorden tegenhouden (R-113), voor het overzicht en het besluit. */
export function puntenBijDeToets(
  zaak: string,
  {
    onbeantwoord,
    houdtTegen,
  }: {
    onbeantwoord: readonly Toetsvraag[];
    /** Ook de woonplaats, want die vraag hoort na een verwijzing bij de toets. */
    houdtTegen: readonly (string | null)[];
  },
): Punt[] {
  const punt = (sleutel: string, naam: string, tekst: string): Punt => ({
    sleutel,
    soort: 'houdt tegen',
    houdt: 'het besluit',
    naam,
    tekst,
    actie: <Link href={`${jeugdaanvraagscherm(zaak)}/verwijzing`}>Naar de toets</Link>,
  });
  const open =
    onbeantwoord.length > 0 ? [punt('toets', 'toets van de verwijzing', nogTeBeantwoorden(onbeantwoord))] : [];
  return [
    ...open,
    ...houdtTegen
      // Een vraag zonder antwoord staat al in de regel hierboven.
      .filter((reden) => reden !== null && reden !== 'woonplaats niet vastgelegd')
      .map((reden) => punt(`toets ${reden}`, 'toekennen kan niet', waaromNietNaVerwijzing(reden ?? ''))),
  ];
}

function gezagspunt(zaak: Jeugdzaak, verwijzing: Verwijzing, onAfloop: Handelprops['onAfloop']): Punt | undefined {
  const { gezagHoudtTegen, gezagsdragers } = verwijzing;
  if (gezagHoudtTegen === null) return undefined;
  const delen = {
    sleutel: 'gezag',
    soort: 'houdt tegen',
    houdt: wachtOpBesluit(zaak) ? 'het besluit' : 'de bekendmaking',
  } as const;
  if (gezagHoudtTegen === 'blokkade bij een ouder') {
    const wie = opsomming(gezagsdragers.filter((g) => g.geblokkeerd).map((g) => g.naam));
    return {
      ...delen,
      naam: 'blokkade bij een ouder',
      tekst: `Voor ${wie} geldt een blokkade. Zolang die er is, gaat er geen brief naar een van de ouders. Zoek uit of de blokkade nog klopt. Opheffen doe je bij de aanvraag die deze ouder zelf deed.`,
    };
  }
  const actie = magGezagOpvragen(zaak) ? { actie: <GezagOpvragenKnop zaak={zaak} onAfloop={onAfloop} /> } : {};
  return zaak.gezag === null
    ? {
        ...delen,
        ...actie,
        naam: 'gezag nog niet opgevraagd',
        tekst: 'Elke ouder met gezag krijgt een brief met het besluit. Vraag eerst op wie dat zijn.',
      }
    : {
        ...delen,
        ...actie,
        naam: 'gezag vaststellen',
        tekst:
          'De gezagsbron noemt geen ouder aan wie de gemeente kan schrijven, of het gezag is in onderzoek. Zoek uit wie het gezag heeft, en vraag het daarna opnieuw op.',
      };
}

/** Wat er bij deze zaak eerst moet. Hoort ze niet in het platform, dan staat alleen die taak er. */
export function puntenNaVerwijzing(zaak: Jeugdzaak, verwijzing: Verwijzing, onAfloop: Handelprops['onAfloop']): Punt[] {
  if (verwijzing.buitenDezeRonde !== null || zaak.besluit === 'bekendgemaakt' || zaak.stand === 'gesloten') return [];
  const toets = wachtOpBesluit(zaak)
    ? puntenBijDeToets(zaak.id, {
        onbeantwoord: verwijzing.onbeantwoord,
        houdtTegen: [zaak.woonplaats.houdtTegen, verwijzing.toetsHoudtTegen],
      })
    : [];
  const gezag = gezagspunt(zaak, verwijzing, onAfloop);
  return gezag ? [...toets, gezag] : toets;
}

/** Na een verwijzing telt de termijn voor een antwoord aan de aanbieder (R-111), niet die van de Awb. */
export const uiterlijkKop = (naVerwijzing: boolean): string =>
  naVerwijzing ? 'Antwoord aan de aanbieder uiterlijk' : 'Besluit uiterlijk';

/** Het besluit gaat altijd per post (R-114), zodat de consulent het niet pas op het eind hoort. */
export function BrievenNaVerwijzing() {
  return (
    <Paragraph className="uitvoeringsplatform-uitleg">
      Na een verwijzing gaat het besluit per post naar elke ouder met gezag. Na het vaststellen open je elke brief, druk
      je hem af en leg je vast wanneer de brieven zijn verstuurd.
    </Paragraph>
  );
}

export const alleBrievenGeopend = (gezagsdragers: readonly Gezagsdrager[]): boolean =>
  gezagsdragers.length > 0 && gezagsdragers.every((g) => g.briefGeopendOp !== null);
