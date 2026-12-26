import { type Aanvulling, aanvullingSchema } from '../bff/inkomen';

// Voorbeelden van een vraag om stukken (`POST /api/inkomen/aanvragen/:id/aanvulling` en `.../ontvangst`, R-061 en R-063 van inkomen), met de brief zoals de API haar
// schrijft. Elke andere export dan `schema` is een voorbeeld.

export const schema = aanvullingSchema;

/** Gevraagd via het portaal; er is nog niets binnen. */
export const aanvullingWacht: Aanvulling = {
  gevraagdOp: '2027-02-15',
  uiterlijk: '2027-03-15',
  stand: 'wacht',
  stukken: [
    { soort: 'besluit van de Raad', ontvangenOp: null },
    { soort: 'bewijs van inkomen', ontvangenOp: null },
  ],
  viaPortaal: true,
  brief: {
    regel: 'R-063',
    gevraagdOp: '2027-02-15',
    uiterlijk: '2027-03-15',
    stukken: [
      {
        soort: 'besluit van de Raad',
        uitleg:
          'Het besluit van de Raad voor Rechtsbijstand op de aanvraag van uw advocaat. Daarin staat hoe hoog uw eigen bijdrage is. De omschrijving van uw rechtszaak mag u onleesbaar maken.',
      },
      {
        soort: 'bewijs van inkomen',
        uitleg:
          'Een bewijs van uw inkomen in januari 2027, bijvoorbeeld een loonstrook of een specificatie van uw uitkering.',
      },
    ],
    uitleg: [
      'De gemeente heeft deze stukken nodig om op uw aanvraag te beslissen. U kunt ze sturen tot en met 15 maart 2027.',
      'Zolang de gemeente wacht, staat de termijn om te beslissen stil. Die dagen komen erbij (Algemene wet bestuursrecht, art. 4:15).',
      'Heeft de Raad voor Rechtsbijstand nog niet beslist? Dan blijft uw aanvraag staan. U stuurt het besluit zodra u het heeft.',
      'Krijgt de gemeente uw bewijs van inkomen niet op tijd, dan kan zij besluiten uw aanvraag niet te behandelen (Algemene wet bestuursrecht, art. 4:5).',
    ],
    bronnen: ['B-007', 'B-105'],
  },
};

/** Dezelfde vraag, voor wie geen berichten via het portaal wil. */
export const aanvullingPerPost: Aanvulling = { ...aanvullingWacht, viaPortaal: false };

/** Eén stuk is binnen, het andere niet op tijd. */
export const aanvullingVerstreken: Aanvulling = {
  ...aanvullingWacht,
  stand: 'termijn verstreken',
  stukken: [
    { soort: 'besluit van de Raad', ontvangenOp: '2027-02-22' },
    { soort: 'bewijs van inkomen', ontvangenOp: null },
  ],
};

export const aanvullingCompleet: Aanvulling = {
  ...aanvullingWacht,
  stand: 'compleet',
  stukken: [
    { soort: 'besluit van de Raad', ontvangenOp: '2027-02-22' },
    { soort: 'bewijs van inkomen', ontvangenOp: '2027-02-24' },
  ],
};
