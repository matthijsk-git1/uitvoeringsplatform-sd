# GC-060: De consulent past het verslag niet aan en legt uit waarom

- Regel: D-R05 (correctie), voorlopig; R-005
- Bron: aanpassen of uitleggen waarom niet: flows stap 5, eigen productregel [P]. B-025
  beveelt aan corrigeren eenvoudiger te maken [F]. Auditregel met doel: R-005, ADR-0024
  [F]. Auditvorm: K2, K3 en Q2 in `besluiten-golden-cases-personen.md` [P].
- Peildatum: 2026-11-16 (maandag)
- Gegeven: [A] gemeente Vlietdorp. Melding `M-1` van persoon `P-1` heeft status
  `in behandeling` en is toegewezen aan `C-15`. Verslag `V-1` versie 1 is op 2026-10-26
  (maandag) verstrekt. In onderwerp `e` staat de conclusie van `C-15` dat een algemene
  voorziening kan helpen. Correctieverzoek `CV-1` staat `open`, met tekst "Die algemene
  voorziening past niet bij mij", met een taak van type `correctieverzoek`, status
  `open`, eigenaar `C-15`. Op 2026-10-30 (vrijdag) handelt `C-15` `CV-1` af zonder het
  verslag aan te passen, met uitleg: "Dit is een professionele afweging, geen feitelijke
  fout. Uw bezwaar staat in dit verzoek en hoort bij het verslag."
- Verwacht:
  - `V-1` versie 1 is inhoudelijk ongewijzigd en heeft nog status `verstrekt`;
  - `CV-1` heeft status `niet overgenomen` en bevat de uitleg van `C-15`;
  - de taak voor `CV-1` heeft status `afgehandeld`;
  - in de audittrail van Vlietdorp komt precies één regel bij: handeling
    `correctie afhandelen`, objecttype `correctieverzoek`, object `CV-1`, actor `C-15`,
    doel `onderzoek`.
- Toelichting:
  - [P] Niet aanpassen kan alleen met uitleg. Zonder uitleg wordt het afhandelen
    geweigerd (vervolgcase).
  - Deze case gaat bewust over een oordeel, niet over een feit. Een feitelijke fout
    (zoals de woonvorm in GC-058) hoort de consulent te corrigeren. Wanneer weigeren van
    een correctie juridisch mag, heb ik niet kunnen vaststellen; zie
    `twijfels-briefing-d.md`.
  - [P] Het verzoek blijft bij het verslag horen. Zo blijft ook de mening van de inwoner
    bij het dossier, ook als het verslag niet verandert.
  - Wat de inwoner ziet, staat in GC-061.
- Opgesteld door / datum: Matthijs / 2026-10-23
