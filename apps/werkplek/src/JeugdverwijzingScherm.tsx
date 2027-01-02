import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzegroep } from '@uitvoeringsplatform/design-system/keuzegroep';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useEffect, useState } from 'react';
import { WOONPLAATS_GRONDEN, WOONPLAATS_UITKOMSTEN } from './bff/jeugd';
import {
  haalVerwijzingstoets,
  type Jeugdverwijzingstoets,
  type Productstand,
  slaVerwijzingstoetsOp,
  TOETSTOELICHTING_MAX,
} from './bff/jeugdverwijzing';
import { useFocusNa } from './focus-na';
import { telt } from './gebruik';
import { hoofdletter } from './Jeugdhandeling';
import { JEUGDTAAK } from './JeugdTaken';
import { nogTeBeantwoorden, Verwijzingskaart } from './JeugdVerwijzing';
import { GRONDEN } from './JeugdWoonplaats';
import { waaromNietNaVerwijzing, weigering } from './jeugdeisen';
import { tijdstip } from './opmaak';
import { Opslagbalk, Schrijfindeling } from './Schrijfscherm';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import { type JeugdzaakInDeKop, JeugdZaakkop } from './Zaakkop';

// De toets van een verwijzing (R-113 van jeugd; ADR-0058), in de plaats van de beoordeling van R-042: drie vragen, en geen vraag of de hulp nodig of
// passend is. Het systeem zet erbij wat het zelf weet, zonder oordeel. Opslaan is een knop: elke keer opslaan is een versie en een auditregel.
// Onvolledig mag. De toelichtingen zijn vrije tekst over een kind: niets in browseropslag of in een log.

type Stand =
  | { soort: 'laden' }
  | { soort: 'gevonden'; zaak: JeugdzaakInDeKop; toets: Jeugdverwijzingstoets }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

const BERICHT = 'toets-bericht';

const PRODUCT: Record<Productstand, string> = {
  'levert het gevraagde product': 'De aanbieder levert dit product.',
  'levert een ander product': 'De aanbieder levert deze hulp, maar met een andere productcode dan gevraagd.',
  'levert deze hulp niet': 'De aanbieder levert deze hulp niet voor de gemeente.',
  'nog niet ingegaan': 'Op de gevraagde ingangsdatum levert de aanbieder dit product nog niet.',
  gestopt: 'Op de gevraagde ingangsdatum levert de aanbieder dit product niet meer.',
};

type Antwoord = 'ja' | 'nee' | '';
interface Formulier {
  woonplaats: string;
  grond: string;
  woonplaatsToelichting: string;
  verwijzing: Antwoord;
  verwijzingToelichting: string;
  contract: Antwoord;
  contractToelichting: string;
}
type Veldnaam = keyof Formulier;
const TOELICHTINGEN = ['woonplaatsToelichting', 'verwijzingToelichting', 'contractToelichting'] as const;

/** Waar de focus heen gaat; bij een groep keuzes het eerste rondje. */
const VELD_ID: Record<Veldnaam, string> = {
  woonplaats: 'toets-woonplaats-keuze',
  grond: 'toets-grond-keuze',
  verwijzing: 'toets-verwijzing-keuze',
  contract: 'toets-contract-keuze',
  woonplaatsToelichting: 'toelichting-woonplaats',
  verwijzingToelichting: 'toelichting-verwijzing',
  contractToelichting: 'toelichting-contract',
};

const antwoordVan = (waarde: boolean | null): Antwoord => (waarde === null ? '' : waarde ? 'ja' : 'nee');
const alsWaarde = (antwoord: Antwoord): boolean | null => (antwoord === '' ? null : antwoord === 'ja');

const formulierVan = ({ toets, woonplaats }: Jeugdverwijzingstoets): Formulier => ({
  woonplaats: woonplaats?.uitkomst ?? '',
  grond: woonplaats?.grond ?? '',
  woonplaatsToelichting: toets.woonplaatsToelichting ?? '',
  verwijzing: antwoordVan(toets.verwijzing),
  verwijzingToelichting: toets.verwijzingToelichting ?? '',
  contract: antwoordVan(toets.contract),
  contractToelichting: toets.contractToelichting ?? '',
});

const KEUZEFOUTEN: Readonly<Record<string, { veld: Veldnaam; tekst: string }>> = {
  'uitkomst ontbreekt': { veld: 'woonplaats', tekst: 'Kies waar het kind zijn woonplaats heeft.' },
  'onbekende uitkomst': { veld: 'woonplaats', tekst: 'Kies een antwoord uit de lijst.' },
  'grond ontbreekt': { veld: 'grond', tekst: 'Kies waarop dat rust.' },
  'onbekende grond': { veld: 'grond', tekst: 'Kies een grond uit de lijst.' },
};

/** De fout van de API bij de velden waar ze over gaat; ze noemt niet welke toelichting te lang is. */
function foutenBij(reden: string, formulier: Formulier): Partial<Record<Veldnaam, string>> {
  const keuze = Object.hasOwn(KEUZEFOUTEN, reden) ? KEUZEFOUTEN[reden] : undefined;
  if (keuze) return { [keuze.veld]: keuze.tekst };
  if (reden !== 'toelichting te lang') return {};
  const teLang = TOELICHTINGEN.filter((veld) => formulier[veld].trim().length > TOETSTOELICHTING_MAX);
  return Object.fromEntries(teLang.map((veld) => [veld, `Gebruik hoogstens ${TOETSTOELICHTING_MAX} tekens.`]));
}

export function JeugdverwijzingScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });

  useEffect(() => {
    let actief = true;
    haalVerwijzingstoets(id).then(
      (t) => actief && zetStand(t ? { soort: 'gevonden', zaak: t, toets: t } : { soort: 'niet gevonden' }),
      () => actief && zetStand({ soort: 'fout' }),
    );
    return () => {
      actief = false;
    };
  }, [id]);

  return (
    <>
      <JeugdZaakkop
        id={id}
        deel="Verwijzing"
        geenToegang={stand.soort === 'niet gevonden'}
        zaak={stand.soort === 'gevonden' ? stand.zaak : undefined}
      />
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze aanvraag is niet gevonden, niet aan jou toegewezen, of niet met een verwijzing begonnen.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          De toets van de verwijzing kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && (
        <Toets toets={stand.toets} onOpgeslagen={(toets) => zetStand({ ...stand, toets })} />
      )}
    </>
  );
}

function Toets({
  toets,
  onOpgeslagen,
}: {
  toets: Jeugdverwijzingstoets;
  onOpgeslagen: (toets: Jeugdverwijzingstoets) => void;
}) {
  const { bekend, verwijzing } = toets;
  return (
    <Schrijfindeling
      ernaast={
        <>
          <Verwijzingskaart verwijzing={verwijzing} />
          <Kaart titel="Wat het systeem weet">
            <Paragraph>Dit zijn feiten, geen oordeel. Jij beantwoordt de vragen.</Paragraph>
            <dl className="uitvoeringsplatform-gegevens">
              <dt>Leeftijd op de dag van ontvangst</dt>
              <dd>{bekend.leeftijd === null ? 'onbekend' : `${bekend.leeftijd} jaar`}</dd>
              <dt>Het product in de inrichting van de gemeente</dt>
              <dd>{PRODUCT[bekend.product]}</dd>
              <dt>Loopt er al een toewijzing van dit product voor dit kind?</dt>
              <dd>{bekend.looptAl ? 'Ja, in een deel van deze periode' : 'Nee'}</dd>
            </dl>
          </Kaart>
        </>
      }
    >
      {verwijzing.buitenDezeRonde === null ? (
        <Toetsformulier toets={toets} onOpgeslagen={onOpgeslagen} />
      ) : (
        <Kaart titel={JEUGDTAAK['buiten het platform afhandelen'].naam}>
          <Paragraph>{JEUGDTAAK['buiten het platform afhandelen'].uitleg}</Paragraph>
        </Kaart>
      )}
    </Schrijfindeling>
  );
}

function Toetsformulier({
  toets,
  onOpgeslagen,
}: {
  toets: Jeugdverwijzingstoets;
  onOpgeslagen: (toets: Jeugdverwijzingstoets) => void;
}) {
  const { aanvraag, versie, opgeslagenOp, onbeantwoord } = toets;
  const [formulier, zetFormulier] = useState(() => formulierVan(toets));
  const [fouten, zetFouten] = useState<Partial<Record<Veldnaam, string>>>({});
  const [bericht, zetBericht] = useState<{ soort: 'info' | 'fout'; tekst: string }>();
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();
  const gewijzigd = JSON.stringify(formulier) !== JSON.stringify(formulierVan(toets));
  useWaarschuwBijVertrek(gewijzigd);

  const zet = (deel: Partial<Formulier>) => {
    if (!bezig) zetFormulier((f) => ({ ...f, ...deel }));
  };

  async function opslaan(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (bezig) return;
    zetBezig(true);
    zetFouten({});
    zetBericht(undefined);
    const { woonplaats, grond, verwijzing, contract, ...toelichtingen } = formulier;
    const uitkomst = await slaVerwijzingstoetsOp(aanvraag, versie, {
      ...toelichtingen,
      woonplaats: { uitkomst: woonplaats, grond },
      verwijzing: alsWaarde(verwijzing),
      contract: alsWaarde(contract),
    }).catch(() => undefined);
    zetBezig(false);
    const nietGedaan = 'De toets is niet opgeslagen';
    const meld = (soort: 'info' | 'fout', tekst: string) => {
      zetBericht({ soort, tekst });
      focusNa(BERICHT);
    };
    if (uitkomst === undefined) return meld('fout', `${nietGedaan}. Probeer het opnieuw.`);
    if (uitkomst.soort === 'gedaan') {
      zetFormulier(formulierVan(uitkomst.antwoord));
      onOpgeslagen(uitkomst.antwoord);
      return meld('info', `De toets is opgeslagen als versie ${uitkomst.antwoord.versie}.`);
    }
    if (uitkomst.soort === 'ongeldig') {
      const nieuw = foutenBij(uitkomst.reden, formulier);
      const eerste = (Object.keys(VELD_ID) as Veldnaam[]).find((veld) => nieuw[veld]);
      if (!eerste) return meld('fout', `${nietGedaan}: ${uitkomst.reden}.`);
      zetFouten(nieuw);
      zetBericht({ soort: 'fout', tekst: `${nietGedaan}. Kijk bij het veld wat er mis is.` });
      return focusNa(VELD_ID[eerste]);
    }
    if (uitkomst.soort === 'past niet' && uitkomst.reden === 'beoordeling veranderd') {
      return meld(
        'fout',
        `${nietGedaan}. De toets is intussen in een ander scherm opgeslagen. Kopieer wat je hier schreef en vernieuw de pagina.`,
      );
    }
    meld('fout', weigering(uitkomst, nietGedaan));
  }

  const toelichting = (veld: (typeof TOELICHTINGEN)[number], label: string) => (
    <Veld id={VELD_ID[veld]} label={label} fout={fouten[veld]}>
      {(koppeling) => (
        <textarea
          {...koppeling}
          rows={3}
          value={formulier[veld]}
          readOnly={bezig}
          onChange={(e) => zet({ [veld]: e.target.value })}
        />
      )}
    </Veld>
  );
  const jaNee = (veld: 'verwijzing' | 'contract', legenda: string, uitleg: string) => (
    <div id={VELD_ID[veld]} tabIndex={-1}>
      <Keuzegroep<'ja' | 'nee'>
        id={`toets-${veld}`}
        legenda={legenda}
        uitleg={uitleg}
        indeling="horizontaal"
        opties={[
          { waarde: 'ja', label: 'Ja' },
          { waarde: 'nee', label: 'Nee' },
        ]}
        gekozen={formulier[veld] || undefined}
        fout={fouten[veld]}
        onKies={(antwoord) => zet({ [veld]: antwoord })}
      />
    </div>
  );

  const nee = [
    ...(toets.woonplaats?.uitkomst === 'in een andere gemeente' ? ['woonplaats in een andere gemeente'] : []),
    ...(toets.houdtTegen === null ? [] : [toets.houdtTegen]),
  ];
  return (
    <Kaart titel="Toets van de verwijzing">
      <Paragraph>
        De gemeente accepteert de verwijzing van een arts als toegang tot jeugdhulp. Daarom staat hier geen vraag of de
        hulp nodig of passend is. Je kunt opslaan als nog niet alles is ingevuld. De ouders zien de toets niet.
      </Paragraph>
      {opgeslagenOp !== null && (
        <Paragraph>
          Versie {versie}, opgeslagen op {tijdstip(opgeslagenOp)}.
        </Paragraph>
      )}
      {onbeantwoord.length > 0 && <Paragraph>{nogTeBeantwoorden(onbeantwoord)}</Paragraph>}
      {nee.map((reden) => (
        <Mededeling key={reden} soort="neutraal">
          {waaromNietNaVerwijzing(reden)}
        </Mededeling>
      ))}
      <form
        {...telt('jeugdverwijzing')}
        noValidate
        onSubmit={(e) => void opslaan(e)}
        aria-label="Toets van de verwijzing"
      >
        <div id={VELD_ID.woonplaats} tabIndex={-1}>
          <Keuzegroep<string>
            id="toets-woonplaats"
            legenda="Waar heeft het kind zijn woonplaats?"
            uitleg="Meestal is dat het woonadres. Verblijft het kind ergens anders, dan telt het woonadres van vlak daarvoor (Jeugdwet, art. 1.1 en 2.3)."
            opties={WOONPLAATS_UITKOMSTEN.map((u) => ({ waarde: u, label: hoofdletter(u) }))}
            gekozen={formulier.woonplaats || undefined}
            fout={fouten.woonplaats}
            onKies={(woonplaats) => zet({ woonplaats })}
          />
        </div>
        <div id={VELD_ID.grond} tabIndex={-1}>
          <Keuzegroep<string>
            id="toets-grond"
            legenda="Waarop rust dat?"
            opties={WOONPLAATS_GRONDEN.map((g) => ({ waarde: g, label: GRONDEN[g] }))}
            gekozen={formulier.grond || undefined}
            fout={fouten.grond}
            onKies={(grond) => zet({ grond })}
          />
        </div>
        {toelichting('woonplaatsToelichting', 'Toelichting bij de woonplaats (optioneel)')}
        {jaNee(
          'verwijzing',
          'Is er een verwijzing van een arts die mag verwijzen?',
          'Een huisarts, een jeugdarts of een medisch specialist (Jeugdwet, art. 2.6 lid 1).',
        )}
        {toelichting('verwijzingToelichting', 'Toelichting bij de verwijzing (optioneel)')}
        {jaNee(
          'contract',
          'Past het verzoek binnen het contract en de verordening?',
          'Kijk naar het product, de periode en de omvang. Past het met een andere periode of omvang wel, antwoord dan ja en pas dat aan in het besluit.',
        )}
        {toelichting('contractToelichting', 'Toelichting bij het contract (optioneel)')}
        <Opslagbalk
          opgeslagenOp={opgeslagenOp}
          gewijzigd={gewijzigd}
          uitkomst={
            <div role="status" id={BERICHT} tabIndex={-1}>
              {bericht && <Mededeling soort={bericht.soort}>{bericht.tekst}</Mededeling>}
            </div>
          }
        >
          <Button type="submit" purpose="primary" disabled={bezig}>
            {bezig ? 'Bezig met opslaan…' : 'Toets opslaan'}
          </Button>
        </Opslagbalk>
      </form>
    </Kaart>
  );
}
