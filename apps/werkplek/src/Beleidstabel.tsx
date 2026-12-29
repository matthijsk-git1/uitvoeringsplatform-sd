import { Tabel } from '@uitvoeringsplatform/design-system/tabel';
import type { Beleidsgevolgen, Beleidswens, GeldendBeleid } from './bff/voorstellen';
import { BELEIDSREGELS, GEEN_BELEID } from './beleidwoorden';

// Het beleid voor bijzondere bijstand als tabel (R-080): wat er geldt, of oud naast nieuw. Elke waarde staat er, ook wat gelijk blijft: het beleid wijzigt
// als één geheel, en de goedkeurder beoordeelt het geheel.

const bronnenVan = (b: GeldendBeleid): string => b.bronnen.join('; ');

export const Beleidstabel = ({ naam, beleid }: { naam: string; beleid: GeldendBeleid }) => (
  <Tabel
    variant="overzicht"
    bijschrift={naam}
    bijschriftVerborgen
    kolommen={[{ kop: 'Wat', smal: 'vrij' }, { kop: 'Inhoud' }]}
    rijen={[
      ...BELEIDSREGELS.map(({ wat, waarde }) => ({ sleutel: wat, cellen: [wat, waarde(beleid)] })),
      { sleutel: 'bron', cellen: [beleid.bronnen.length === 1 ? 'Bron' : 'Bronnen', bronnenVan(beleid)] },
    ]}
  />
);

/** De derde kolom zegt in woorden wat er anders wordt: kleur alleen is niet genoeg (WCAG 1.4.1). */
export function Beleidsvergelijking({
  naam,
  wens,
  nu,
}: {
  naam: string;
  wens: Beleidswens;
  nu: Beleidsgevolgen['nu'];
}) {
  const rij = (wat: string, oud: string | null, nieuw: string) => ({
    sleutel: wat,
    cellen: [wat, oud ?? GEEN_BELEID, nieuw, oud === nieuw ? 'Nee' : <strong key="anders">Ja</strong>],
  });
  return (
    <Tabel
      variant="overzicht"
      bijschrift={naam}
      bijschriftVerborgen
      kolommen={[{ kop: 'Wat', smal: 'vrij' }, { kop: 'Zonder dit voorstel' }, { kop: 'Voorstel' }, { kop: 'Anders' }]}
      rijen={[
        ...BELEIDSREGELS.map(({ wat, waarde }) => rij(wat, nu && waarde(nu), waarde(wens))),
        rij('Bron', nu && bronnenVan(nu), wens.bron),
      ]}
    />
  );
}
