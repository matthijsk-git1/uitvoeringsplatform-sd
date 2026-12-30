import { type Beleidsvoorstel, beleidsvoorstelSchema } from '../bff/voorstellen';

// Voorbeeld van een voorstel voor nieuw beleid (R-080, ADR-0052), zoals het bij de beheerder en bij de goedkeurder staat. Alleen synthetische namen en
// verzonnen beleid.

export const schema = beleidsvoorstelSchema;

/** Ruimere draagkrachtregels, een eigen drempelbedrag en geen aanvraagtermijn meer. */
export const beleidsvoorstel: Beleidsvoorstel = {
  nummer: 9,
  soort: 'beleid',
  beleid: {
    vrijgesteldPercentage: 11_000,
    draagkrachtpercentage: 2550,
    draagkrachtperiode: 12,
    drempelbedragToepassen: true,
    eigenDrempelbedrag: 10_000,
    aanvraagtermijn: null,
    bron: 'Beleidsregels bijzondere bijstand maart 2027 (synthetisch)',
    ingangsdag: '2027-03-01',
    laatsteDag: '2027-12-31',
  },
  ingangsdag: '2027-03-01',
  waarom: 'Het college stelde de nieuwe beleidsregels vast.',
  door: { id: '1a2b3c4d-0000-4000-8000-000000000024', naam: 'Bram Synthetisch' },
  tijdstip: '2027-02-15T13:20:00Z',
  status: 'open',
  afgehandeld: null,
};
