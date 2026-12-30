import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Keuzelijst } from '@uitvoeringsplatform/design-system/keuzelijst';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld, type Veldkoppeling } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from 'react';
import { type JeugdzaakInDeKop, JeugdZaakkop } from './Zaakkop';
import type { Besluitstand } from './bff/jeugd';
import {
  biedBesluitAan,
  type Besluitinvoer,
  EENHEDEN,
  FREQUENTIES,
  haalBesluitVoorbereiden,
  type JeugdbesluitVoorbereiden,
  MOTIVERING_MAX,
  REDEN_MAX,
  slaBesluitOp,
} from './bff/jeugdbesluit';
import type { Jeugdhandeling } from './bff/jeugdhandeling';
import { Datumcontrole } from './Datumcontrole';
import { EerstNodig, type Punt } from './EerstNodig';
import { useFocusNa } from './focus-na';
import { Opslagbalk, Schrijfindeling, Veldenrij } from './Schrijfscherm';
import { BekendgemaaktJeugdbesluit, VasteDelen } from './Jeugdbesluitdelen';
import { JeugdBesluitVersturen } from './JeugdBesluitVersturen';
import { TELEFOON_FOUT, waaromNietVaststellen, watOntbreekt, weigering } from './jeugdeisen';
import { datum, tijdstip } from './opmaak';
import { telt } from './gebruik';

// Het besluit voorbereiden (R-043 van jeugd): de jeugdconsulent vult het concept in, slaat het op en biedt het aan. Een ander
// stelt het vast (`./JeugdVaststellenScherm.tsx`). Gaat het per post, dan verstuurt de consulent het (`./JeugdBesluitVersturen.tsx`). Een nieuwe versie trekt een eerdere aanbieding in. De API zegt wat ontbreekt
// en wat er in de weg staat; het scherm rekent niets uit. Vrije tekst over een kind: niets in browseropslag of in een log.

type Stand =
  | { soort: 'laden' }
  | { soort: 'gevonden'; zaak: JeugdzaakInDeKop; besluit: JeugdbesluitVoorbereiden }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

const BERICHT = 'jeugdbesluit-bericht';
const VERSTUURD = 'jeugdbesluit-verstuurd';

const STANDEN: Record<Besluitstand, string> = {
  'geen concept': 'Er is nog niets opgeslagen.',
  concept: 'Het concept is opgeslagen en nog niet aangeboden.',
  'wacht op vaststellen':
    'Het besluit is aangeboden en wacht op vaststellen. Sla je iets anders op, dan bied je het daarna opnieuw aan.',
  teruggestuurd: 'De jeugdbesluitvormer stuurde het besluit terug.',
  'vastgesteld, nog te versturen': 'Het besluit is vastgesteld, en moet nog per post naar de ouder.',
  bekendgemaakt: 'Het besluit is vastgesteld en bekendgemaakt.',
  ingetrokken: 'De ouder heeft de aanvraag ingetrokken. Er komt geen besluit.',
};

const standInWoorden = (b: JeugdbesluitVoorbereiden): string =>
  b.productBeeindigd || b.aanbodVeranderd || b.inrichtingVeranderd
    ? 'Het concept wacht niet meer op vaststellen.'
    : STANDEN[b.stand];

/** Wat er eerst moet gebeuren voordat het besluit verder kan (R-043), met de weg erheen. */
function watEerstMoet(b: JeugdbesluitVoorbereiden, ga: (veld: Veldnaam) => void): Punt[] {
  const houdtTegen = { soort: 'houdt tegen', houdt: 'het besluit' } as const;
  const naar = (veld: Veldnaam, tekst: string) => (
    <Button purpose="secondary" onClick={() => ga(veld)}>
      {tekst}
    </Button>
  );
  const zaak = `/jeugd/aanvragen/${encodeURIComponent(b.aanvraag)}`;
  const punten: Punt[] = [];
  if (b.teruggestuurd) {
    punten.push({
      sleutel: 'teruggestuurd',
      ...houdtTegen,
      naam: `teruggestuurd op ${tijdstip(b.teruggestuurd.tijdstip)}`,
      tekst: (
        <>
          <span className="uitvoeringsplatform-vrije-tekst">{b.teruggestuurd.reden}</span> Pas het concept aan en bied
          het opnieuw aan.
        </>
      ),
      actie: naar('motivering', 'Naar de motivering'),
    });
  }
  if (b.productBeeindigd) {
    // Aangeboden, en daarna legde de gemeente een laatste dag vast voor het product of de aanbieder.
    punten.push({
      sleutel: 'product',
      ...houdtTegen,
      naam: 'aanbieding vervallen',
      tekst:
        'De aanbieder of het product stopt vóór de ingangsdatum. Kies een eerdere ingangsdatum of een andere aanbieder, sla het concept op en bied het opnieuw aan.',
      actie: naar('aanbieder', 'Naar de aanbieder'),
    });
  } else if (b.aanbodVeranderd) {
    // Aangeboden, en daarna wijzigde de gemeente de productcode van de gekozen aanbieder.
    punten.push({
      sleutel: 'aanbod',
      ...houdtTegen,
      naam: 'aanbieding vervallen',
      tekst:
        'De gemeente wijzigde na het aanbieden het product van deze aanbieder. Controleer het concept en bied het opnieuw aan.',
    });
  } else if (b.inrichtingVeranderd) {
    // Aangeboden, en daarna wijzigde de gemeente wie er ondertekent.
    punten.push({
      sleutel: 'inrichting',
      ...houdtTegen,
      naam: 'aanbieding vervallen',
      tekst:
        'De gemeente wijzigde na het aanbieden wie het besluit ondertekent. Controleer het concept en bied het opnieuw aan.',
    });
  }
  if (b.beoordelingOntbreekt.length > 0) {
    punten.push({
      sleutel: 'beoordeling',
      ...houdtTegen,
      naam: 'beoordeling niet volledig',
      tekst: 'Vul eerst de beoordeling aan. Zo kan het besluit niet worden aangeboden.',
      actie: <Link href={`${zaak}/beoordeling`}>Naar de beoordeling</Link>,
    });
  }
  if (b.woonplaatsHoudtTegen !== null) {
    punten.push({
      sleutel: 'woonplaats',
      ...houdtTegen,
      naam: 'woonplaats van het kind',
      tekst: `${waaromNietVaststellen(b.woonplaatsHoudtTegen)} Zo kan het besluit niet worden aangeboden.`,
      actie: <Link href={zaak}>Naar het overzicht</Link>,
    });
  }
  if (b.vast.namens === null || b.vast.mandaatbesluit === null) {
    punten.push({
      sleutel: 'ondertekening',
      ...houdtTegen,
      naam: 'ondertekening niet ingesteld',
      tekst: `${waaromNietVaststellen('gemeente niet ingesteld')} Zo kan het besluit niet worden aangeboden.`,
    });
  }
  return punten;
}

type Formulier = Omit<Besluitinvoer, 'omvang'> & { volume: string; eenheid: string; frequentie: string };
type Veldnaam = keyof Formulier;

const formulierVan = (b: JeugdbesluitVoorbereiden): Formulier => ({
  aanbieder: b.aanbieder ?? '',
  ingangsdatum: b.ingangsdatum ?? '',
  einddatum: b.einddatum ?? '',
  volume: b.omvang.volume === null ? '' : String(b.omvang.volume),
  eenheid: b.omvang.eenheid ?? '',
  frequentie: b.omvang.frequentie ?? '',
  motivering: b.motivering ?? '',
  telefoonOuder: b.telefoonOuder ?? '',
  redenNietViaBerichtenverkeer: b.redenNietViaBerichtenverkeer ?? '',
});

const VOOR_2015 = 'Deze dag ligt vóór 2015, en toen gold de Jeugdwet nog niet. Controleer het jaartal.';

/** De fouten van de API (`Besluitfout`), bij het veld waar ze over gaan. */
const VELDFOUTEN: Readonly<Record<string, { veld: Veldnaam; tekst: string }>> = {
  'onbekende aanbieder': { veld: 'aanbieder', tekst: 'Kies een aanbieder uit de lijst.' },
  'motivering te lang': { veld: 'motivering', tekst: `De motivering is langer dan ${MOTIVERING_MAX} tekens.` },
  'ingangsdatum is geen datum': { veld: 'ingangsdatum', tekst: 'Vul een bestaande dag in.' },
  'einddatum is geen datum': { veld: 'einddatum', tekst: 'Vul een bestaande dag in.' },
  'ingangsdatum voor 2015': { veld: 'ingangsdatum', tekst: VOOR_2015 },
  'einddatum voor 2015': { veld: 'einddatum', tekst: VOOR_2015 },
  'product beëindigd': {
    veld: 'ingangsdatum',
    tekst: 'De aanbieder of het product stopt vóór deze dag. Kies een eerdere ingangsdatum of een andere aanbieder.',
  },
  'product nog niet ingegaan': {
    veld: 'ingangsdatum',
    tekst: 'Het product van deze aanbieder gaat pas later in. Kies een latere ingangsdatum of een andere aanbieder.',
  },
  'einddatum voor de ingangsdatum': { veld: 'einddatum', tekst: 'De einddatum ligt voor de ingangsdatum.' },
  'volume is geen positief geheel getal': { veld: 'volume', tekst: 'Vul een heel getal in van 1 tot en met 9999.' },
  'eenheid staat niet in de lijst': { veld: 'eenheid', tekst: 'Kies een eenheid uit de lijst.' },
  'frequentie staat niet in de lijst': { veld: 'frequentie', tekst: 'Kies een frequentie uit de lijst.' },
  'geen Nederlands telefoonnummer': { veld: 'telefoonOuder', tekst: TELEFOON_FOUT },
  'reden te lang': {
    veld: 'redenNietViaBerichtenverkeer',
    tekst: `De reden is langer dan ${REDEN_MAX} tekens.`,
  },
};
const veldfoutVan = (reden: string) => (Object.hasOwn(VELDFOUTEN, reden) ? VELDFOUTEN[reden] : undefined);
const VOLUME_FOUT = 'volume is geen positief geheel getal';

export function JeugdbesluitScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [verstuurd, zetVerstuurd] = useState<{ soort: 'info' | 'fout'; tekst: string }>();
  const focusNa = useFocusNa();

  const laad = useCallback(
    (nogActief: () => boolean = () => true) =>
      haalBesluitVoorbereiden(id).then(
        (b) => nogActief() && zetStand(b ? { soort: 'gevonden', zaak: b, besluit: b } : { soort: 'niet gevonden' }),
        () => nogActief() && zetStand({ soort: 'fout' }),
      ),
    [id],
  );

  useEffect(() => {
    let actief = true;
    void laad(() => actief);
    return () => {
      actief = false;
    };
  }, [laad]);

  async function naVersturen(bericht: { soort: 'info' | 'fout'; tekst: string }) {
    await laad();
    zetVerstuurd(bericht);
    focusNa(VERSTUURD);
  }

  return (
    <>
      <JeugdZaakkop
        id={id}
        deel="Besluit"
        geenToegang={stand.soort === 'niet gevonden'}
        zaak={stand.soort === 'gevonden' ? stand.zaak : undefined}
      />
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Deze aanvraag is niet gevonden of niet aan jou toegewezen.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Het besluit kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      <div role="status" id={VERSTUURD} tabIndex={-1}>
        {verstuurd && <Mededeling soort={verstuurd.soort}>{verstuurd.tekst}</Mededeling>}
      </div>
      {stand.soort === 'gevonden' && (
        <Besluit
          besluit={stand.besluit}
          onVeranderd={(besluit) => zetStand({ ...stand, besluit })}
          onVerstuurd={(bericht) => void naVersturen(bericht)}
        />
      )}
    </>
  );
}

function Besluit({
  besluit,
  onVeranderd,
  onVerstuurd,
}: {
  besluit: JeugdbesluitVoorbereiden;
  onVeranderd: (besluit: JeugdbesluitVoorbereiden) => void;
  onVerstuurd: (bericht: { soort: 'info' | 'fout'; tekst: string }) => void;
}) {
  if (besluit.besluit) {
    return (
      <>
        <Paragraph>{STANDEN.bekendgemaakt}</Paragraph>
        <BekendgemaaktJeugdbesluit besluit={besluit.besluit} verzondenOp={besluit.verzondenOp} />
      </>
    );
  }
  if (besluit.stand === 'vastgesteld, nog te versturen') {
    return (
      <>
        <Paragraph>{STANDEN[besluit.stand]}</Paragraph>
        <JeugdBesluitVersturen aanvraag={besluit.aanvraag} onAfloop={onVerstuurd} />
      </>
    );
  }
  if (besluit.stand === 'ingetrokken') return <Paragraph>{STANDEN.ingetrokken}</Paragraph>;
  return <Voorbereiden besluit={besluit} onVeranderd={onVeranderd} />;
}

function Voorbereiden({
  besluit,
  onVeranderd,
}: {
  besluit: JeugdbesluitVoorbereiden;
  onVeranderd: (besluit: JeugdbesluitVoorbereiden) => void;
}) {
  const { aanvraag, versie } = besluit;
  const [formulier, zetFormulier] = useState(() => formulierVan(besluit));
  const [fout, zetFout] = useState<{ veld: Veldnaam; tekst: string }>();
  const [bericht, zetBericht] = useState<{ soort: 'info' | 'fout'; tekst: string }>();
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();
  const opgeslagen = formulierVan(besluit);
  const gewijzigd = (Object.keys(opgeslagen) as Veldnaam[]).some((v) => formulier[v] !== opgeslagen[v]);
  const nogTeDoen = [...besluit.beoordelingOntbreekt, ...besluit.ontbreekt];

  // Wie wegklikt met wijzigingen op het scherm, krijgt eerst de vraag van de browser, zoals bij de beoordeling.
  useEffect(() => {
    if (!gewijzigd) return undefined;
    const waarschuw = (gebeurtenis: BeforeUnloadEvent) => {
      gebeurtenis.preventDefault();
      gebeurtenis.returnValue = true;
    };
    window.addEventListener('beforeunload', waarschuw);
    return () => window.removeEventListener('beforeunload', waarschuw);
  }, [gewijzigd]);

  function meld(soort: 'info' | 'fout', tekst: string) {
    zetBericht({ soort, tekst });
    focusNa(BERICHT);
  }

  function weiger(uitkomst: Exclude<Jeugdhandeling<unknown>, { soort: 'gedaan' }>, nietGedaan: string) {
    if (uitkomst.soort !== 'ongeldig') return meld('fout', weigering(uitkomst, nietGedaan));
    const bijVeld = veldfoutVan(uitkomst.reden);
    if (bijVeld) {
      zetFout(bijVeld);
      zetBericht({ soort: 'fout', tekst: `${nietGedaan}. Kijk bij het veld wat er mis is.` });
      return focusNa(`jeugdbesluit-${bijVeld.veld}`);
    }
    if (uitkomst.reden === 'onvolledig') {
      return meld('fout', `${nietGedaan}. ${watOntbreekt(uitkomst.ontbreekt)}`);
    }
    return meld('fout', `${nietGedaan}. ${waaromNietVaststellen(uitkomst.reden)}`);
  }

  /** Eén verzoek tegelijk; de knop blijft bij aria-disabled te gebruiken. */
  async function doe(
    werk: () => Promise<Jeugdhandeling<JeugdbesluitVoorbereiden>>,
    gedaan: (nieuw: JeugdbesluitVoorbereiden) => string,
    nietGedaan: string,
  ) {
    if (bezig) return;
    zetBezig(true);
    zetFout(undefined);
    zetBericht(undefined);
    const uitkomst = await werk().catch(() => undefined);
    zetBezig(false);
    if (uitkomst === undefined) return meld('fout', `${nietGedaan}. Probeer het opnieuw.`);
    if (uitkomst.soort !== 'gedaan') return weiger(uitkomst, nietGedaan);
    zetFormulier(formulierVan(uitkomst.antwoord));
    onVeranderd(uitkomst.antwoord);
    meld('info', gedaan(uitkomst.antwoord));
  }

  function opslaan(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    const { volume, eenheid, frequentie, ...rest } = formulier;
    const getal = volume.trim() === '' ? null : Number(volume.trim());
    const nietGedaan = 'Het concept is niet opgeslagen';
    // Een getal dat geen getal is, kan niet eens naar de API; de rest toetst zij.
    if (getal !== null && !Number.isFinite(getal)) {
      return weiger({ soort: 'ongeldig', reden: VOLUME_FOUT, ontbreekt: [] }, nietGedaan);
    }
    void doe(
      () => slaBesluitOp(aanvraag, versie, { ...rest, omvang: { volume: getal, eenheid, frequentie } }),
      (nieuw) => `Het concept is opgeslagen als versie ${nieuw.versie}.`,
      nietGedaan,
    );
  }

  function aanbieden() {
    const nietGedaan = 'Het besluit is niet aangeboden';
    if (gewijzigd) return meld('fout', `${nietGedaan}: je hebt iets veranderd. Sla het concept eerst op.`);
    void doe(
      () => biedBesluitAan(aanvraag, versie),
      () => 'Het besluit is aangeboden. Een ander stelt het vast en maakt het bekend.',
      nietGedaan,
    );
  }

  const zet = (veld: Veldnaam) => (waarde: string) => {
    if (!bezig) zetFormulier((f) => ({ ...f, [veld]: waarde }));
  };
  const veld = (
    naam: Veldnaam,
    label: string,
    invoer: (koppeling: Veldkoppeling) => ReactNode,
    uitleg?: string,
  ): ReactNode => (
    <Veld
      id={`jeugdbesluit-${naam}`}
      label={label}
      {...(uitleg === undefined ? {} : { uitleg })}
      fout={fout?.veld === naam ? fout.tekst : undefined}
    >
      {invoer}
    </Veld>
  );
  const kort = (naam: Veldnaam, type: 'date' | 'text' | 'tel') => (koppeling: Veldkoppeling) => (
    <input
      type={type}
      {...(type === 'text' ? { inputMode: 'numeric' } : {})}
      {...(type === 'date' ? {} : { autoComplete: 'off' })}
      className="uitvoeringsplatform-veld__kort"
      {...koppeling}
      value={formulier[naam]}
      readOnly={bezig}
      onChange={(e) => zet(naam)(e.target.value)}
    />
  );
  const tekstvak = (naam: Veldnaam, regels: number) => (koppeling: Veldkoppeling) => (
    <textarea
      {...koppeling}
      rows={regels}
      value={formulier[naam]}
      readOnly={bezig}
      onChange={(e) => zet(naam)(e.target.value)}
    />
  );
  const lijst =
    (naam: Veldnaam, leeg: string, opties: readonly { waarde: string; label: string }[]) =>
    (koppeling: Veldkoppeling) => (
      <Keuzelijst koppeling={koppeling} leeg={leeg} opties={opties} gekozen={formulier[naam]} onKies={zet(naam)} />
    );
  const alsOpties = (waarden: readonly string[]) => waarden.map((w) => ({ waarde: w, label: w }));

  return (
    <>
      <EerstNodig punten={watEerstMoet(besluit, (naam) => focusNa(`jeugdbesluit-${naam}`))} />
      <Schrijfindeling
        ernaast={
          <>
            <Kaart titel="Stand">
              <Paragraph>
                {standInWoorden(besluit)}
                {besluit.opgeslagenOp !== null && ` Versie ${versie}, opgeslagen op ${tijdstip(besluit.opgeslagenOp)}.`}
              </Paragraph>
              {nogTeDoen.length > 0 && <Paragraph>{watOntbreekt(nogTeDoen)}</Paragraph>}
            </Kaart>
            <VasteDelen kort vast={besluit.vast} />
          </>
        }
      >
        <Kaart titel="Wat je invult">
          <Paragraph>
            Deze proof of concept kent alleen toekennen, in natura. Je kunt opslaan als nog niet alles is ingevuld.
          </Paragraph>
          <form {...telt('jeugdbesluit')} noValidate onSubmit={opslaan} aria-label="Besluit">
            {veld(
              'aanbieder',
              'Aanbieder',
              lijst(
                'aanbieder',
                'Kies een aanbieder',
                besluit.aanbieders.map((a) => ({
                  waarde: a.id,
                  label: [
                    a.naam,
                    a.eersteDag && `vanaf ${datum(a.eersteDag)}`,
                    a.laatsteDag && `tot en met ${datum(a.laatsteDag)}`,
                  ]
                    .filter(Boolean)
                    .join(', '),
                })),
              ),
            )}
            <Veldenrij>
              {veld('ingangsdatum', 'Ingangsdatum', kort('ingangsdatum', 'date'))}
              {veld('einddatum', 'Einddatum', kort('einddatum', 'date'))}
            </Veldenrij>
            <Datumcontrole
              ingangsdatum={formulier.ingangsdatum}
              einddatum={formulier.einddatum}
              aanvraagdatum={besluit.datumVanOntvangst}
            />
            <Veldenrij>
              {veld('volume', 'Omvang: volume', kort('volume', 'text'), 'Een heel getal, zoals 2.')}
              {veld('eenheid', 'Omvang: eenheid', lijst('eenheid', 'Kies een eenheid', alsOpties(EENHEDEN)))}
              {veld(
                'frequentie',
                'Omvang: frequentie',
                lijst('frequentie', 'Kies een frequentie', alsOpties(FREQUENTIES)),
              )}
            </Veldenrij>
            {veld(
              'motivering',
              'Motivering',
              tekstvak('motivering', 8),
              'Waarom de gemeente dit besluit neemt. De ouder leest dit in het besluit. Schrijf niets op over de andere ouder.',
            )}
            {veld(
              'telefoonOuder',
              'Telefoonnummer van de ouder voor de aanbieder (optioneel)',
              kort('telefoonOuder', 'tel'),
              'Na het besluit krijgt de aanbieder een bericht met de ouder als gezagsdrager. Deelt de ouder een adres met het kind, dan gaat dat adres mee en is een nummer niet nodig. Vul alleen een nummer in dat nodig en veilig is om te delen.',
            )}
            {veld(
              'redenNietViaBerichtenverkeer',
              'Reden om geen bericht naar de aanbieder te sturen (optioneel)',
              tekstvak('redenNietViaBerichtenverkeer', 3),
              'Alleen als een bericht de veiligheid ernstig in gevaar brengt. Vul je een reden in, dan gaat er na het besluit geen bericht en laat je de aanbieder zelf weten welke hulp is toegekend. De ouder leest de reden niet in het besluit.',
            )}
            <Opslagbalk
              opgeslagenOp={besluit.opgeslagenOp}
              gewijzigd={gewijzigd}
              uitkomst={
                <div role="status" id={BERICHT} tabIndex={-1}>
                  {bericht && <Mededeling soort={bericht.soort}>{bericht.tekst}</Mededeling>}
                </div>
              }
            >
              <Button type="submit" purpose="secondary" disabled={bezig}>
                Concept opslaan
              </Button>
              {(besluit.stand === 'concept' || besluit.stand === 'teruggestuurd') && (
                <Button type="button" purpose="primary" disabled={bezig} onClick={aanbieden}>
                  Aanbieden om vast te stellen
                </Button>
              )}
            </Opslagbalk>
          </form>
        </Kaart>
      </Schrijfindeling>
    </>
  );
}
