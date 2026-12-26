import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import { metPeildatum } from './adres';
import { correctieverzoekAnker, taakAnker } from './anker';
import type { Melding, Taak } from './bff/melding';
import { EerstNodig, type Soort } from './EerstNodig';
import {
  aanleiding,
  aanleidingOverdracht,
  aanleidingRetourtaak,
  heeftAfkeur,
  isBesluittaak,
  taaksoort,
} from './opmaak';

/** Het ID uit /api/ik, of onbekend als dat verzoek mislukte. Het ID zelf blijft buiten beeld. */
export type Ik = { id: string } | 'onbekend' | undefined;

const KOLOMMEN = [
  { kop: 'Taak', smal: 'vrij' },
  { kop: 'Status', smal: 'accent' },
  { kop: 'Van wie', smal: 'vrij' },
  { kop: 'Actie', smal: 'acties' },
] as const;

/** Wat een open taak tegenhoudt [P]; staat ze er niet, dan is ze om op te letten. */
function gewichtVan(t: Taak): Soort {
  if (t.soort === 'besluit teruggestuurd' || t.soort === 'besluit opnieuw aanbieden')
    return { soort: 'houdt tegen', houdt: 'het besluit' };
  if (t.soort === 'besluit versturen') return { soort: 'houdt tegen', houdt: 'de bekendmaking' };
  // Een antwoord dat uitblijft, houdt niets tegen: de aanbieder kan de toewijzing gewoon hebben (R-032 van wmo-aanvraag).
  if (t.soort === 'retourbericht' && (t.retourbericht?.aanleiding !== 'uitgebleven' || heeftAfkeur(t.retourbericht)))
    return { soort: 'houdt tegen', houdt: 'de toewijzing' };
  return { soort: 'aandacht' };
}

/** De open taken in het blok "Eerst nodig" (AUD-060). Zolang niet bekend is van wie ze zijn, staat er dat het laadt. */
export function OpenTaken({ melding, ik, peildatum }: { melding: Melding; ik: Ik; peildatum: string | undefined }) {
  const open = melding.taken.filter((t) => t.status === 'open');
  if (open.length === 0) return null;
  if (ik === undefined) return <Paragraph>Bezig met laden…</Paragraph>;
  return (
    <EerstNodig
      punten={open.map((t) => {
        const vanMij = ik !== 'onbekend' && t.eigenaar === ik.id;
        return {
          sleutel: t.id,
          ...gewichtVan(t),
          naam: taaksoort[t.soort].toLowerCase(),
          tekst: (
            <>
              {waarom(t, melding, vanMij)}
              {ik === 'onbekend' && ' Van wie deze taak is, is nu niet bekend.'}
              {ik !== 'onbekend' && !vanMij && ` Deze taak is ${vanWie(t.eigenaar, ik)}.`}
            </>
          ),
          actie: actieBij(t, melding, peildatum, vanMij),
        };
      })}
    />
  );
}

const waarom = (t: Taak, melding: Melding, vanMij: boolean): string => {
  if (t.soort === 'overdracht')
    return vanMij ? aanleidingOverdracht(melding.vorigeConsulent) : 'De teamleider heeft deze melding toegewezen.';
  if (t.soort === 'retourbericht' && t.retourbericht) return aanleidingRetourtaak(t.retourbericht);
  return aanleiding[t.soort];
};

/** Wat er al is gedaan, dichtgeklapt. */
export function AfgehandeldeTaken({
  melding,
  ik,
  peildatum,
}: {
  melding: Melding;
  ik: Ik;
  peildatum: string | undefined;
}) {
  const taken = melding.taken.filter((t) => t.status === 'afgehandeld');
  if (taken.length === 0 || ik === undefined) return null;
  return (
    <Kaart variant="overzicht" titel="Taken">
      <details className="zaak__taken">
        <summary>Afgehandelde taken ({taken.length})</summary>
        <Tabel
          variant="overzicht"
          bijschrift={`Afgehandelde taken bij melding ${melding.zaaknummer}`}
          bijschriftVerborgen
          kolommen={KOLOMMEN}
          rijen={taken.map((t) => ({
            sleutel: t.id,
            cellen: [
              <strong key="taak">{taaksoort[t.soort]}</strong>,
              t.status,
              vanWie(t.eigenaar, ik),
              <div key="actie" className="zaak__actie">
                {actieBij(t, melding, peildatum, false)}
              </div>,
            ],
          }))}
        />
      </details>
    </Kaart>
  );
}

// V4: ook een afgehandeld correctieverzoek blijft te lezen op het verslag.
// De consulent handelt een eigen overdracht, retourtaak of mogelijke dubbele persoon af in de actuele lijst van Mijn taken.
function actieBij(t: Taak, { id: melding, zaaknummer }: Melding, peildatum: string | undefined, vanMij: boolean) {
  if (isBesluittaak(t.soort))
    return (
      <Link href={metPeildatum(`/meldingen/${encodeURIComponent(melding)}/besluit`, peildatum)}>Bekijk besluit</Link>
    );
  if (t.soort === 'correctieverzoek' && t.correctieverzoek !== null) {
    const adres = metPeildatum(`/meldingen/${encodeURIComponent(melding)}/verslag`, peildatum);
    return <Link href={`${adres}#${correctieverzoekAnker(t.correctieverzoek)}`}>Bekijk correctieverzoek</Link>;
  }
  if (t.status === 'afgehandeld') return null;
  if (vanMij) {
    return (
      <Link
        href={`${metPeildatum('/taken', peildatum)}#${encodeURIComponent(taakAnker(t.id))}`}
        aria-label={`Open in Mijn taken, ${taaksoort[t.soort]} bij melding ${zaaknummer}`}
      >
        Open in Mijn taken
      </Link>
    );
  }
  return null;
}

function vanWie(eigenaar: string | null, ik: Exclude<Ik, undefined>): string {
  if (eigenaar === null) return 'van niemand';
  if (ik === 'onbekend') return 'onbekend';
  return eigenaar === ik.id ? 'van jou' : 'van een collega';
}
