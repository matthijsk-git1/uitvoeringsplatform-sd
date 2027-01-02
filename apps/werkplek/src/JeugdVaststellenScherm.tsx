import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Bevestiging } from '@uitvoeringsplatform/design-system/bevestiging';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';
import { Veld } from '@uitvoeringsplatform/design-system/veld';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Schermkop } from './Schermkop';
import { AanvullingLezen } from './Aanvulkaart';
import { Afwijzingsregels } from './Afwijzingvelden';
import { JEUGD_AANVULLING } from './JeugdAanvulling';
import { JEUGD_AFWIJZING, JEUGD_REACTIE } from './JeugdReactie';
import { Reactieverzoeken } from './Reactiekaart';
import { BEOORDELINGSDELEN } from './bff/jeugdbeoordeling';
import {
  haalJeugdbesluit,
  type JeugdbesluitTerVaststelling,
  type JeugdbesluitVastgesteld,
  stelJeugdbesluitVast,
  stuurJeugdbesluitTerug,
} from './bff/jeugdbesluit';
import type { Jeugdhandeling } from './bff/jeugdhandeling';
import { useFocusNa } from './focus-na';
import { Schrijfindeling } from './Schrijfscherm';
import { BEOORDELINGSVELDEN } from './JeugdbeoordelingScherm';
import { omvangInWoorden, VasteDelen } from './Jeugdbesluitdelen';
import { hoofdletter } from './Jeugdhandeling';
import { waaromNietVaststellen, weigering } from './jeugdeisen';
import { Gezagsgegevens } from './JeugdGezag';
import { Woonplaatsgegevens } from './JeugdWoonplaats';
import { Gevraagdregels, uiterlijkKop, verwijzerInWoorden } from './JeugdVerwijzing';
import { datum, uitersteBeslisdatum } from './opmaak';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';
import './verslag.css';

// Een besluit vaststellen en bekendmaken (R-043 van jeugd), voor de jeugdbesluitvormer. Hij leest het concept, de beoordeling en
// wat er over het gezag en de woonplaats is vastgelegd; geen documenten en geen reden van een blokkade. Bij het vaststellen
// vraagt de API opnieuw wie het gezag heeft (R-039): wat hier staat, is van eerder. Terugsturen kan ook als vaststellen nu niet
// kan, met een reden die de consulent leest (AUD-066); niet bij een zaak die de besluitvormer zelf voorbereidde.

type Stand =
  | { soort: 'laden' }
  | { soort: 'gevonden'; besluit: JeugdbesluitTerVaststelling }
  | { soort: 'vastgesteld'; uitkomst: JeugdbesluitVastgesteld; zaaknummer: string }
  | { soort: 'teruggestuurd'; zaaknummer: string }
  | { soort: 'weg' }
  | { soort: 'niet gevonden' }
  | { soort: 'fout' };

const BERICHT = 'vaststellen-bericht';
const KNOP = 'vaststellen';
const TERUG_KNOP = 'terugsturen';
const REDEN = 'terugsturen-reden';
const NIET_VASTGESTELD = 'Het besluit is niet vastgesteld';
const NIET_TERUGGESTUURD = 'Het besluit is niet teruggestuurd';

/** De fouten die bij het redenveld horen (`Redenfout` in de API). */
const REDENFOUTEN: Readonly<Record<string, string>> = {
  'reden ontbreekt': 'Vul een reden in: de consulent leest haar bij het besluit.',
  'reden te lang': 'De reden is te lang: hoogstens 2000 tekens.',
};

export function JeugdVaststellenScherm({ id }: { id: string }) {
  const [stand, zetStand] = useState<Stand>({ soort: 'laden' });
  const [fout, zetFout] = useState('');
  const focusNa = useFocusNa();

  const laad = useCallback(async () => {
    const gevonden = await haalJeugdbesluit(id).catch(() => 'fout' as const);
    if (gevonden === 'fout' || gevonden === 'weg') return zetStand({ soort: gevonden });
    zetStand(gevonden ? { soort: 'gevonden', besluit: gevonden } : { soort: 'niet gevonden' });
  }, [id]);

  useEffect(() => {
    void laad();
  }, [laad]);

  async function vaststellen(gezien: JeugdbesluitTerVaststelling) {
    zetFout('');
    const uitkomst = await stelJeugdbesluitVast(id, gezien).catch(() => undefined);
    if (uitkomst?.soort === 'gedaan') {
      zetStand({ soort: 'vastgesteld', uitkomst: uitkomst.antwoord, zaaknummer: gezien.zaaknummer });
    } else {
      zetFout(waaromNiet(uitkomst, NIET_VASTGESTELD, 'vaststelt'));
      // Wat in de weg staat, kan intussen veranderd zijn; na "bezet" of een storing niet, en dat geeft geen auditregel extra.
      if (uitkomst && uitkomst.soort !== 'bezet') await laad();
    }
    focusNa(BERICHT);
  }

  /** Geeft de fout voor het redenveld, als die er een is. */
  async function terugsturen(gezien: JeugdbesluitTerVaststelling, reden: string): Promise<string | undefined> {
    zetFout('');
    const uitkomst = await stuurJeugdbesluitTerug(id, gezien, reden).catch(() => undefined);
    if (uitkomst?.soort === 'gedaan') {
      zetStand({ soort: 'teruggestuurd', zaaknummer: gezien.zaaknummer });
      focusNa(BERICHT);
      return undefined;
    }
    const bijVeld = uitkomst?.soort === 'ongeldig' ? REDENFOUTEN[uitkomst.reden] : undefined;
    if (bijVeld !== undefined) return bijVeld;
    zetFout(waaromNiet(uitkomst, NIET_TERUGGESTUURD, 'terugstuurt'));
    focusNa(BERICHT);
    // Wacht het hier niet meer, dan blijft het scherm staan: anders is de getypte reden weg voordat iemand haar kon overnemen.
    if (uitkomst && uitkomst.soort !== 'bezet') {
      const nu = await haalJeugdbesluit(id).catch(() => undefined);
      if (typeof nu === 'object') zetStand({ soort: 'gevonden', besluit: nu });
    }
    return undefined;
  }

  function waaromNiet(
    uitkomst: Exclude<Jeugdhandeling<unknown>, { soort: 'gedaan' }> | undefined,
    nietGedaan: string,
    voordatJe: string,
  ) {
    if (uitkomst === undefined) return `${nietGedaan}. Probeer het opnieuw.`;
    if (uitkomst.soort === 'niet gevonden') return `${nietGedaan}: het wacht niet (meer) op vaststellen.`;
    if (uitkomst.soort === 'past niet' && uitkomst.reden === 'teruggestuurd') {
      return `${nietGedaan}: het is intussen teruggestuurd naar de consulent. Biedt die het opnieuw aan, dan staat het weer bij de besluiten.`;
    }
    if (uitkomst.soort === 'past niet' && uitkomst.reden === 'concept veranderd') {
      return `${nietGedaan}: de consulent heeft het concept intussen veranderd. Lees de laatste versie als die is aangeboden.`;
    }
    if (uitkomst.soort === 'past niet' && uitkomst.reden === 'inrichting veranderd') {
      return `${nietGedaan}: de gemeente heeft intussen gewijzigd wie het besluit ondertekent, of het artikel uit haar verordening. De consulent biedt het opnieuw aan; daarna staat het weer bij de besluiten.`;
    }
    if (uitkomst.soort === 'past niet' && uitkomst.reden === 'aanbod veranderd') {
      return `${nietGedaan}: de gemeente heeft intussen het product van de aanbieder gewijzigd. De consulent biedt het opnieuw aan; daarna staat het weer bij de besluiten.`;
    }
    if (uitkomst.soort === 'past niet' && uitkomst.reden === 'product beëindigd') {
      return `${nietGedaan}: de aanbieder of het product stopt vóór de ingangsdatum. De consulent past het concept aan en biedt het opnieuw aan; daarna staat het weer bij de besluiten.`;
    }
    if (uitkomst.soort === 'past niet' && uitkomst.reden === 'beoordeling veranderd') {
      return `${nietGedaan}: de consulent heeft de beoordeling intussen veranderd. Lees haar opnieuw voordat je ${voordatJe}.`;
    }
    if (uitkomst.soort === 'ongeldig') return `${nietGedaan}. ${waaromNietVaststellen(uitkomst.reden)}`;
    return weigering(uitkomst, nietGedaan);
  }

  // Ook na het vaststellen of terugsturen: het scherm gaat nog over dezelfde aanvraag.
  const zaaknummer =
    stand.soort === 'gevonden' ? stand.besluit.zaaknummer : 'zaaknummer' in stand ? stand.zaaknummer : undefined;

  return (
    <>
      <Paragraph>
        <Link href="/jeugd/besluiten">Terug naar de besluiten</Link>
      </Paragraph>
      <Schermkop titel="Besluit" bij="bij aanvraag" zaaknummer={zaaknummer} />
      <div id={BERICHT} tabIndex={-1}>
        <div role="status">
          {stand.soort === 'vastgesteld' && <Mededeling soort="info">{watErNuIs(stand.uitkomst)}</Mededeling>}
          {stand.soort === 'teruggestuurd' && (
            <Mededeling soort="info">
              Het besluit is teruggestuurd naar de consulent. Die leest de reden en biedt het daarna opnieuw aan. De
              beslistermijn loopt door.
            </Mededeling>
          )}
        </div>
        {fout && (
          <Mededeling soort="fout" rol="alert">
            {fout}
          </Mededeling>
        )}
      </div>
      {stand.soort === 'laden' && <Paragraph>Bezig met laden…</Paragraph>}
      {stand.soort === 'weg' && (
        <Mededeling soort="info">
          Dit besluit wacht niet meer op vaststellen: het is al vastgesteld, de consulent werkt er weer aan, of er komt
          geen besluit meer.
        </Mededeling>
      )}
      {stand.soort === 'niet gevonden' && (
        <Mededeling soort="fout" rol="alert">
          Dit besluit is niet gevonden, of het wacht niet op vaststellen door jou.
        </Mededeling>
      )}
      {stand.soort === 'fout' && (
        <Mededeling soort="fout" rol="alert">
          Het besluit kon niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.
        </Mededeling>
      )}
      {stand.soort === 'gevonden' && (
        <TerVaststelling besluit={stand.besluit} onVaststellen={vaststellen} onTerugsturen={terugsturen} />
      )}
    </>
  );
}

function watErNuIs({ dagtekening, bezwaarTot }: JeugdbesluitVastgesteld): string {
  if (bezwaarTot === null) {
    return `Het besluit is vastgesteld, met als dagtekening ${datum(dagtekening)}. De consulent verstuurt het per post; pas dan gaat de termijn voor bezwaar lopen.`;
  }
  return `Het besluit is vastgesteld en bekendgemaakt, met als dagtekening ${datum(dagtekening)}. De ouder leest het in het portaal. Bezwaar kan tot en met ${datum(bezwaarTot)}.`;
}

/** Wat de consulent voorstelt, in één zin. */
const VOORSTEL: Record<JeugdbesluitTerVaststelling['concept']['uitkomst'], string> = {
  toekenning: 'Toekennen, in natura.',
  afwijzing: 'Afwijzen.',
  'niet behandelen': 'De aanvraag niet behandelen.',
};

function TerVaststelling({
  besluit: b,
  onVaststellen,
  onTerugsturen,
}: {
  besluit: JeugdbesluitTerVaststelling;
  onVaststellen: (gezien: JeugdbesluitTerVaststelling) => Promise<void>;
  onTerugsturen: (gezien: JeugdbesluitTerVaststelling, reden: string) => Promise<string | undefined>;
}) {
  const [stap, zetStap] = useState<'geen' | 'vaststellen' | 'terugsturen'>('geen');
  const [bezig, zetBezig] = useState(false);
  const [reden, zetReden] = useState('');
  const [redenFout, zetRedenFout] = useState<string | undefined>();
  const focusNa = useFocusNa();
  useWaarschuwBijVertrek(reden !== '');

  async function ja() {
    if (bezig) return;
    zetBezig(true);
    await onVaststellen(b);
    zetBezig(false);
    zetStap('geen');
  }

  async function stuurTerug(gebeurtenis: FormEvent) {
    gebeurtenis.preventDefault();
    if (bezig) return;
    zetRedenFout(undefined);
    zetBezig(true);
    const bijVeld = reden.trim() === '' ? REDENFOUTEN['reden ontbreekt'] : await onTerugsturen(b, reden);
    zetBezig(false);
    if (bijVeld === undefined) return;
    zetRedenFout(bijVeld);
    focusNa(REDEN);
  }

  /** Annuleren wist de getypte reden bewust, met de fout die erbij hoorde. */
  function annuleerTerugsturen() {
    if (bezig) return;
    zetReden('');
    zetRedenFout(undefined);
    zetStap('geen');
    focusNa(TERUG_KNOP);
  }

  const terugsturenKnop = (
    <Button
      id={TERUG_KNOP}
      purpose="secondary"
      onClick={() => {
        zetStap('terugsturen');
        focusNa(REDEN);
      }}
    >
      Terugsturen
    </Button>
  );

  const { concept } = b;
  const perPost = b.kanaal === 'post';
  const { afwijzing } = concept;
  const toekenning = concept.uitkomst === 'toekenning';
  const metBericht = toekenning && concept.redenNietViaBerichtenverkeer === null;
  const dag = (waarde: string | null) => (waarde === null ? 'niet ingevuld' : datum(waarde));
  return (
    <>
      {/* Links wat je beoordeelt, rechts wat vastligt; pas daaronder beslis je. */}
      <Schrijfindeling
        ernaast={
          <>
            <Kaart titel="Aanvraag">
              <dl className="uitvoeringsplatform-gegevens">
                <dt>Kind</dt>
                <dd>
                  {b.kind.naam}, {b.kind.leeftijd === null ? 'leeftijd onbekend' : `${b.kind.leeftijd} jaar`}
                </dd>
                <dt>{b.aanvrager === null ? 'Begonnen met' : 'Aangevraagd door'}</dt>
                <dd>{b.aanvrager === null ? 'een verwijzing' : b.aanvrager.naam}</dd>
                <dt>Voorziening</dt>
                <dd>{b.voorziening}</dd>
                <dt>Ontvangen op</dt>
                <dd>{datum(b.datumVanOntvangst)}</dd>
                <dt>{uiterlijkKop(b.verwijzing !== null)}</dt>
                <dd>{uitersteBeslisdatum(b.beslissing)}</dd>
              </dl>
              <p className="uitvoeringsplatform-uitleg">{b.beslissing.uitleg}</p>
            </Kaart>
            <VasteDelen vast={b.vast} />
          </>
        }
      >
        <Kaart titel="Wat de consulent voorstelt">
          <Paragraph>
            {VOORSTEL[concept.uitkomst]} Versie {b.versie} van het concept.
          </Paragraph>
          <dl className="uitvoeringsplatform-gegevens">
            {afwijzing !== null && <Afwijzingsregels taal={JEUGD_AFWIJZING} afwijzing={afwijzing} />}
            {toekenning && (
              <>
                {' '}
                <dt>Aanbieder</dt>
                <dd>{concept.aanbieder}</dd>
                <dt>Ingangsdatum</dt>
                <dd>{dag(concept.ingangsdatum)}</dd>
                <dt>Einddatum</dt>
                <dd>{dag(concept.einddatum)}</dd>
                <dt>Omvang</dt>
                <dd>{omvangInWoorden(concept.omvang)}</dd>
              </>
            )}
            <dt>Motivering</dt>
            <dd className="uitvoeringsplatform-vrije-tekst">{concept.motivering ?? 'niet ingevuld'}</dd>
            {toekenning && (
              <>
                {' '}
                <dt>Toewijzing aan de aanbieder</dt>
                {metBericht ? (
                  <dd>Na het {perPost ? 'versturen van het besluit' : 'vaststellen'} als bericht naar de aanbieder.</dd>
                ) : (
                  <dd className="uitvoeringsplatform-vrije-tekst">
                    Zonder bericht. Reden van de consulent: {concept.redenNietViaBerichtenverkeer}
                  </dd>
                )}
              </>
            )}
          </dl>
        </Kaart>
        {b.aanvulling !== null && (
          <AanvullingLezen
            taal={JEUGD_AANVULLING}
            aanvulling={b.aanvulling}
            nietBehandelen={concept.uitkomst === 'niet behandelen'}
          />
        )}
        {b.reactieverzoeken.length > 0 && (
          <Kaart titel="Reactie van de ouder">
            <Reactieverzoeken taal={JEUGD_REACTIE} verzoeken={b.reactieverzoeken} />
          </Kaart>
        )}
        {b.verwijzing && <Verwijzingsregels verwijzing={b.verwijzing} />}
        {b.verwijzing === null && (
          <Kaart titel="Beoordeling">
            <dl className="uitvoeringsplatform-gegevens">
              {BEOORDELINGSDELEN.flatMap((deel) => [
                <dt key={`${deel}-naam`}>{BEOORDELINGSVELDEN[deel].label}</dt>,
                <dd key={deel} className="uitvoeringsplatform-vrije-tekst">
                  {b.beoordeling[deel]}
                </dd>,
              ])}
            </dl>
          </Kaart>
        )}
        {b.verwijzing === null && (
          <Kaart titel="Gezag">
            <Gezagsgegevens zaak={b} />
          </Kaart>
        )}
        <Kaart titel="Woonplaats van het kind">
          <Woonplaatsgegevens woonplaats={b.woonplaats} />
        </Kaart>
      </Schrijfindeling>
      <Kaart titel={stap === 'terugsturen' ? 'Terugsturen' : perPost ? 'Vaststellen' : 'Vaststellen en bekendmaken'}>
        {stap === 'terugsturen' ? (
          <form noValidate onSubmit={(e) => void stuurTerug(e)}>
            <Veld
              id={REDEN}
              label="Reden van het terugsturen"
              uitleg="De consulent leest de reden bij het besluit. Hoogstens 2000 tekens."
              fout={redenFout}
            >
              {(koppeling) => (
                <textarea
                  {...koppeling}
                  rows={4}
                  value={reden}
                  readOnly={bezig}
                  onChange={(e) => zetReden(e.target.value)}
                />
              )}
            </Veld>
            <div className="uitvoeringsplatform-verslag__knoppen">
              <Button type="submit" purpose="primary" disabled={bezig}>
                Terugsturen naar de consulent
              </Button>
              <Button type="button" purpose="secondary" disabled={bezig} onClick={annuleerTerugsturen}>
                Annuleren
              </Button>
            </div>
          </form>
        ) : b.houdtTegen !== null ? (
          <>
            <Paragraph>Vaststellen kan nu niet. {waaromNietVaststellen(b.houdtTegen)}</Paragraph>
            {b.houdtTegen !== 'eigen zaak' && terugsturenKnop}
          </>
        ) : stap === 'vaststellen' ? (
          <Bevestiging
            kop={perPost ? 'Het besluit vaststellen?' : 'Het besluit vaststellen en bekendmaken?'}
            niveau={3}
            ja={perPost ? 'Ja, vaststellen' : 'Ja, vaststellen en bekendmaken'}
            bezig={bezig}
            onJa={() => void ja()}
            onAnnuleren={() => {
              zetStap('geen');
              focusNa(KNOP);
            }}
          >
            {perPost
              ? 'De consulent verstuurt het besluit daarna per post, met de dag van vandaag als dagtekening. '
              : 'De ouder krijgt het besluit als bericht in het portaal, met de dag van vandaag als dagtekening. '}
            {metBericht && 'De toewijzing gaat daarna naar de aanbieder. '}
            Dit kan niet worden teruggedraaid.
          </Bevestiging>
        ) : (
          <>
            <Paragraph>
              Bij het vaststellen vraagt het systeem de gezagsbron opnieuw{' '}
              {b.verwijzing ? 'wie nu het gezag heeft' : 'of de ouder nu het gezag heeft'}.
            </Paragraph>
            {perPost && (
              <Paragraph>
                {b.verwijzing
                  ? 'Na een verwijzing krijgt elke ouder met gezag een brief.'
                  : (b.kind.leeftijd ?? 0) >= 12
                    ? 'Het kind is twaalf of ouder. De ouder kan de aanvraag dan niet meer in het portaal bekijken.'
                    : 'De ouder stemde niet in met berichten via het portaal.'}{' '}
                Na het vaststellen verstuurt de consulent het besluit per post; pas dan is het bekendgemaakt.
              </Paragraph>
            )}
            <Paragraph>
              Klopt er iets niet, stuur het dan terug naar de consulent. De beslistermijn loopt dan door.
            </Paragraph>
            <div className="uitvoeringsplatform-verslag__knoppen">
              <Button id={KNOP} purpose="primary" onClick={() => zetStap('vaststellen')}>
                {perPost ? 'Vaststellen' : 'Vaststellen en bekendmaken'}
              </Button>
              {terugsturenKnop}
            </div>
          </>
        )}
      </Kaart>
    </>
  );
}

const JA_NEE = { true: 'Ja', false: 'Nee', null: 'nog niet beantwoord' } as const;

/** Na een verwijzing (R-113, R-114): wat de aanbieder vroeg en wat de consulent toetste, in de plaats van de beoordeling. */
function Verwijzingsregels({
  verwijzing: { verwijzer, gevraagd, afwijking, toets, gezagsdragers },
}: {
  verwijzing: NonNullable<JeugdbesluitTerVaststelling['verwijzing']>;
}) {
  const antwoord = (waarde: boolean | null, toelichting: string | null) => (
    <>
      <dd>{JA_NEE[`${waarde}`]}</dd>
      {toelichting !== null && <dd className="uitvoeringsplatform-vrije-tekst">{toelichting}</dd>}
    </>
  );
  return (
    <>
      <Kaart titel="Verwijzing">
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Verwezen door</dt>
          <dd>{hoofdletter(verwijzerInWoorden(verwijzer))}</dd>
          <Gevraagdregels gevraagd={gevraagd} />
        </dl>
        {afwijking !== null && (
          <Paragraph>Het voorstel wijkt af van wat is gevraagd. In het besluit komt te staan: {afwijking}</Paragraph>
        )}
      </Kaart>
      <Kaart titel="Toets van de verwijzing">
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Is er een verwijzing van een arts die mag verwijzen?</dt>
          {antwoord(toets.verwijzing, toets.verwijzingToelichting)}
          <dt>Past het verzoek binnen het contract en de verordening?</dt>
          {antwoord(toets.contract, toets.contractToelichting)}
          {toets.woonplaatsToelichting !== null && (
            <>
              <dt>Toelichting bij de woonplaats</dt>
              <dd className="uitvoeringsplatform-vrije-tekst">{toets.woonplaatsToelichting}</dd>
            </>
          )}
        </dl>
      </Kaart>
      <Kaart titel="Gezag">
        <dl className="uitvoeringsplatform-gegevens">
          <dt>Krijgt een brief met het besluit</dt>
          {gezagsdragers.length === 0 ? (
            <dd>nog niet bekend</dd>
          ) : (
            gezagsdragers.map((naam, i) => <dd key={`${i} ${naam}`}>{naam}</dd>)
          )}
        </dl>
      </Kaart>
    </>
  );
}
