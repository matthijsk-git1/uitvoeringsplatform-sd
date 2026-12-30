import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useEffect, useState } from 'react';
import { type JeugdzaakInDeKop, JeugdZaakkop } from './Zaakkop';
import {
  BEOORDELINGSDELEN,
  type Beoordelingsdeel,
  type Beoordelingsdelen,
  haalBeoordeling,
  type Jeugdbeoordeling,
  MAX_ONDERDEEL,
  MAX_VERANTWOORDELIJKE,
  slaBeoordelingOp,
} from './bff/jeugdbeoordeling';
import { useFocusNa } from './focus-na';
import { Opslagbalk, Schrijfindeling } from './Schrijfscherm';
import { weigering } from './jeugdeisen';
import { tijdstip } from './opmaak';
import { telt } from './gebruik';

// De beoordeling van een aanvraag voor jeugdhulp (R-042 van jeugd): zes onderdelen en onder wiens verantwoordelijkheid.
// Opslaan is een knop: elke keer opslaan is een versie en een auditregel. Onvolledig mag; wat er nog ontbreekt, zegt de API.
// Heeft een ander scherm intussen opgeslagen (409), dan blijft staan wat hier is ingevuld. De ouder ziet dit niet. Niets in
// browseropslag of in een log.

type Stand =
  | { soort: 'laden' }
  | { soort: 'gevonden'; zaak: JeugdzaakInDeKop; beoordeling: Jeugdbeoordeling }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

/** De naam en de uitleg per onderdeel; de jeugdbesluitvormer leest dezelfde namen. */
export const BEOORDELINGSVELDEN: Record<Beoordelingsdeel, { label: string; uitleg?: string }> = {
  hulpvraag: { label: 'Hulpvraag', uitleg: 'Wat vraagt de ouder, en wat vraagt het kind?' },
  problemen: { label: 'Problemen', uitleg: 'Welke problemen of stoornissen zijn er?' },
  nodigeHulp: { label: 'Nodige hulp', uitleg: 'Welke hulp is nodig, naar aard en omvang?' },
  eigenMogelijkheden: {
    label: 'Eigen mogelijkheden',
    uitleg: 'Wat kunnen het gezin en het netwerk zelf?',
  },
  andereWet: { label: 'Andere wet', uitleg: 'Is er recht op zorg uit een andere wet?' },
  betrokkenheidKind: { label: 'Betrokkenheid van het kind', uitleg: 'Hoe is het kind betrokken, of waarom niet?' },
  verantwoordelijke: {
    label: 'Verantwoordelijke',
    uitleg: `De functie van de geregistreerde professional onder wiens verantwoordelijkheid dit is gemaakt, zonder naam of registratienummer. Hoogstens ${MAX_VERANTWOORDELIJKE} tekens.`,
  },
};

const BERICHT = 'beoordeling-bericht';

const delenVan = (b: Jeugdbeoordeling): Beoordelingsdelen =>
  Object.fromEntries(BEOORDELINGSDELEN.map((d) => [d, b[d]])) as Beoordelingsdelen;

export function JeugdbeoordelingScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });

  useEffect(() => {
    let actief = true;
    haalBeoordeling(id).then(
      (b) => actief && zetStand(b ? { soort: 'gevonden', zaak: b, beoordeling: b } : { soort: 'niet gevonden' }),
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
        deel="Beoordeling"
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
          De beoordeling kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && (
        <Formulier
          beoordeling={stand.beoordeling}
          onOpgeslagen={(beoordeling) => zetStand({ ...stand, beoordeling })}
        />
      )}
    </>
  );
}

function Formulier({
  beoordeling,
  onOpgeslagen,
}: {
  beoordeling: Jeugdbeoordeling;
  onOpgeslagen: (beoordeling: Jeugdbeoordeling) => void;
}) {
  const { aanvraag, versie, opgeslagenOp, ontbreekt } = beoordeling;
  const [delen, zetDelen] = useState(() => delenVan(beoordeling));
  const [fouten, zetFouten] = useState<Partial<Record<Beoordelingsdeel, string>>>({});
  const [bericht, zetBericht] = useState<{ soort: 'info' | 'fout'; tekst: string }>();
  const [bezig, zetBezig] = useState(false);
  const focusNa = useFocusNa();
  const gewijzigd = BEOORDELINGSDELEN.some((d) => delen[d] !== beoordeling[d]);

  // Wie wegklikt met wijzigingen op het scherm, krijgt eerst de vraag van de browser, zoals bij het verslag (#272).
  useEffect(() => {
    if (!gewijzigd) return undefined;
    const waarschuw = (gebeurtenis: BeforeUnloadEvent) => {
      gebeurtenis.preventDefault();
      gebeurtenis.returnValue = true;
    };
    window.addEventListener('beforeunload', waarschuw);
    return () => window.removeEventListener('beforeunload', waarschuw);
  }, [gewijzigd]);

  /** De fout van de API bij de velden waar ze over gaat; ze noemt niet welk onderdeel te lang is. */
  function foutenBij(reden: string): Partial<Record<Beoordelingsdeel, string>> {
    if (reden === 'verantwoordelijke te lang') {
      return { verantwoordelijke: `De functie is langer dan ${MAX_VERANTWOORDELIJKE} tekens.` };
    }
    if (reden === 'verantwoordelijke met een nummer') {
      return { verantwoordelijke: 'Schrijf alleen de functie op, zonder cijfers.' };
    }
    if (reden !== 'tekst te lang') return {};
    const teLang = BEOORDELINGSDELEN.filter((d) => delen[d].trim().length > MAX_ONDERDEEL);
    return Object.fromEntries(teLang.map((d) => [d, `Deze tekst is langer dan ${MAX_ONDERDEEL} tekens.`]));
  }

  async function opslaan(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (bezig) return;
    zetBezig(true);
    zetFouten({});
    zetBericht(undefined);
    const uitkomst = await slaBeoordelingOp(aanvraag, versie, delen).catch(() => undefined);
    zetBezig(false);
    const nietGedaan = 'De beoordeling is niet opgeslagen';
    if (uitkomst?.soort === 'gedaan') {
      zetDelen(delenVan(uitkomst.antwoord));
      onOpgeslagen(uitkomst.antwoord);
      zetBericht({ soort: 'info', tekst: `De beoordeling is opgeslagen als versie ${uitkomst.antwoord.versie}.` });
      focusNa(BERICHT);
      return;
    }
    if (uitkomst?.soort === 'ongeldig') {
      const nieuw = foutenBij(uitkomst.reden);
      const eerste = BEOORDELINGSDELEN.find((d) => nieuw[d]);
      zetFouten(nieuw);
      zetBericht({
        soort: 'fout',
        tekst: eerste ? `${nietGedaan}. Kijk bij het veld wat er mis is.` : `${nietGedaan}: ${uitkomst.reden}.`,
      });
      focusNa(eerste ? `beoordeling-${eerste}` : BERICHT);
      return;
    }
    zetBericht({
      soort: 'fout',
      tekst: uitkomst ? weigering(uitkomst, nietGedaan) : `${nietGedaan}. Probeer het opnieuw.`,
    });
    focusNa(BERICHT);
  }

  return (
    <>
      <Schrijfindeling
        ernaast={
          <Kaart titel="Stand">
            <Paragraph>
              {opgeslagenOp === null
                ? 'Er is nog niets opgeslagen.'
                : `Versie ${versie}, opgeslagen op ${tijdstip(opgeslagenOp)}.`}
            </Paragraph>
            {ontbreekt.length > 0 && <Paragraph>Nog niet ingevuld: {ontbreekt.join(', ')}.</Paragraph>}
            <Paragraph>
              Je kunt opslaan als nog niet alles is ingevuld. De ouder ziet de beoordeling niet in het portaal.
            </Paragraph>
          </Kaart>
        }
      >
        <Kaart titel="Beoordeling">
          <form {...telt('jeugdbeoordeling')} noValidate onSubmit={(e) => void opslaan(e)} aria-label="Beoordeling">
            {BEOORDELINGSDELEN.map((deel) => (
              <Veld
                key={deel}
                id={`beoordeling-${deel}`}
                label={BEOORDELINGSVELDEN[deel].label}
                uitleg={BEOORDELINGSVELDEN[deel].uitleg}
                fout={fouten[deel]}
              >
                {(koppeling) => {
                  const invoer = {
                    ...koppeling,
                    value: delen[deel],
                    readOnly: bezig,
                    onChange: (e: { target: { value: string } }) => zetDelen({ ...delen, [deel]: e.target.value }),
                  };
                  return deel === 'verantwoordelijke' ? (
                    <input type="text" autoComplete="off" {...invoer} />
                  ) : (
                    <textarea rows={5} {...invoer} />
                  );
                }}
              </Veld>
            ))}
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
                {bezig ? 'Bezig met opslaan…' : 'Beoordeling opslaan'}
              </Button>
            </Opslagbalk>
          </form>
        </Kaart>
      </Schrijfindeling>
    </>
  );
}
