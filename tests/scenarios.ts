// Welke scenario's uit tests/specificaties/ Cucumber uitvoert, en welke bewust zijn uitgesteld
// (ADR-0016). Een uitgesteld scenario heeft altijd een reden. controleer-scenarios.ts bewaakt
// dat elk scenario in precies een van beide lijsten staat.

export const UITGEVOERD: readonly string[] = [
  'Een consulent ziet alleen de meldingen die aan haar zijn toegewezen',
  'Meldingen staan op volgorde van de onderzoekstermijn',
  'Een melding dicht bij het einde van de termijn krijgt een signaal',
  'Een consulent pakt een taak op',
  'Een consulent van een andere gemeente ziet niets',
  // waar-ligt-het-werk.feature (R-083, ADR-0053)
  'Een teamleider ziet per stap hoeveel zaken er liggen en hoelang de langst wachtende',
  'Een teamleider ziet hoelang een stap duurde bij de zaken die klaar zijn',
  'Bij minder dan vijf zaken staat er niet hoelang een stap duurde',
  'In een stap staat de langst wachtende zaak bovenaan, zonder de naam van de consulent',
  'Wie aantallen bekijkt, raadpleegt het team en geen zaak',
  'Wie een stap opent, raadpleegt elke zaak die erin ligt',
  'Een teamleider ziet niet waar het werk van een ander team ligt',
  'Een teamleider ziet niet waar het werk van een andere gemeente ligt',
  'Een consulent ziet niet waar het werk van het team ligt',
  // teamwerkvoorraad.feature (ADR-0020)
  'Een teamleider ziet de meldingen van het eigen team, ook als ze nog niet zijn toegewezen',
  'Een teamleider ziet geen meldingen van een ander team',
  'Lid zijn van een ander team maakt een teamleider niet de teamleider van dat team',
  'De teamwerkvoorraad staat op volgorde van de onderzoekstermijn',
  'Ook in de teamwerkvoorraad krijgt een melding dicht bij het einde van de termijn een signaal',
  'Elke melding die een teamleider te zien krijgt, staat in de audittrail met doel en tijdstip',
  'Een teamleider zonder team heeft een lege teamwerkvoorraad en er wordt niets geraadpleegd',
  'Een teamleider ziet in de teamwerkvoorraad niets van een andere gemeente',
  'Een teamleider van een andere gemeente kan een melding niet bekijken',
  'Een teamleider kan een melding van het eigen team niet inzien',
  'Een teamleider kan een melding niet oppakken',
  'Een teamleider die ook consulent is, kan een melding van het team niet inzien zonder toewijzing',
  'Een teamleider die ook consulent is, ziet in haar eigen werkvoorraad alleen haar eigen toewijzingen',
  'Een consulent ziet ook met teams niet de meldingen van een teamgenoot',
  'Een consulent ziet geen melding van het eigen team die aan niemand is toegewezen',
  'Een consulent kan een melding van een teamgenoot niet inzien',
  'Een teamleider blijft een melding zien nadat de toegewezen consulent het team heeft verlaten',
  'Een consulent die het team heeft verlaten, houdt de melding die aan hem is toegewezen',
  // melden-in-het-portaal.feature (herstelplan 3.3)
  'De bevestiging noemt de uiterste datums en de cliëntondersteuning',
  'Wie instemt met berichten via het portaal, vindt de bevestiging bij de berichten',
  'Wie niet instemt met berichten via het portaal, krijgt de bevestiging niet als bericht',
  'Een nieuwe melding staat bij de eigen zaken, met status en uiterste datum',
  'Een inwoner ziet alleen de eigen meldingen',
  'Het melden staat in de audittrail, met doel en tijdstip',
  'In Heuvelstad komt een melding bij de consulent met de minste openstaande meldingen',
  'Een melding komt bij het team van de wijk waar de inwoner woont',
  'Een melding uit een wijk zonder team komt bij het team dat de nieuwe meldingen krijgt',
  'Een inwoner van een andere gemeente ziet een melding niet, ook niet met het nummer',
  'Een medewerker kan zich niet melden in het portaal',
  // verslag-en-correctie.feature (herstelplan 3.3)
  'De consulent verstrekt een volledig verslag en de inwoner leest het in het portaal',
  'Een verslag met een leeg onderwerp kan niet worden verstrekt',
  'Zonder instemming met berichten via het portaal wordt het verslag niet verstrekt',
  'Alleen de cliënt leest het verslag',
  'Een correctieverzoek wordt een taak voor de consulent',
  'De consulent past het verslag aan en de inwoner ziet de nieuwe versie',
  'De consulent neemt de correctie niet over en de inwoner leest waarom',
  'Een correctieverzoek wordt maar één keer afgehandeld',
  'Een andere consulent kan een correctie op een melding van een collega niet afhandelen',
  // herverdelen.feature (herstelplan 3.3)
  'Een teamleider herverdeelt een melding met een reden',
  'Herverdelen zonder reden kan niet',
  'Met de reden "anders" is een toelichting nodig',
  'Herverdelen naar een consulent buiten het team kan niet',
  'Een teamleider kan een melding van een ander team niet herverdelen',
  'Een consulent kan een melding niet herverdelen',
  // afwezigheid.feature (R-009; AUD-069)
  'Een consulent die de teamleider afwezig meldt, krijgt geen nieuwe melding',
  'Is de consulent er weer, dan krijgt zij weer nieuwe meldingen',
  'Meldingen die al op naam staan, blijven bij een afwezige consulent',
  'Een teamleider kan in een ander team geen afwezigheid vastleggen',
  // ander-team.feature (R-010; AUD-017)
  'Een teamleider draagt een melding over aan een ander team',
  'Na het overdragen aan een ander team kan de consulent van het oude team de melding niet meer inzien',
  'Na het overdragen aan een ander team ziet de teamleider van het oude team de melding niet meer',
  'Een melding overdragen aan een ander team zonder reden kan niet',
  // documenten.feature (D2, plan-werkplek-documenten.md)
  'De consulent voegt een document toe; de inwoner ziet het pas na het vrijgeven',
  'Na het vrijgeven haalt de inwoner het document op',
  'Alleen de cliënt ziet een vrijgegeven document',
  'Een document wordt maar één keer vrijgegeven',
  'Een bestand dat geen PDF, JPEG of PNG is, wordt geweigerd',
  'Een andere consulent ziet de documenten bij een melding van een collega niet',
  'Elk document dat de consulent in de lijst ziet, staat in de audittrail',
  'Het persoonlijk plan van de inwoner staat bij de documenten van de consulent',
  // contactmoment.feature (C2, plan-werkplek-contactmoment.md)
  'Een consulent legt een anonieme vraag vast, zonder regel in de audittrail',
  'Een consulent legt een vraag vast bij een inwoner die de gemeente kent',
  'Een BSN dat de gemeente niet kent, wordt geweigerd, met een regel in de audittrail',
  'Een contactmoment wordt een melding met de meldingsdatum van het contactmoment',
  'Een consulent registreert het contactmoment van een collega als melding',
  'Een contactmoment wordt maar één keer een melding',
  'Een anoniem contactmoment kan geen melding worden',
  'Een teamleider kan geen contactmoment vastleggen',
  // inrichting.feature (R-050, R-074 t/m R-078, R-082 en R-087; AUD-014)
  'Een beheerder ziet hoe de gemeente is ingericht',
  'Een beheerder ziet de inrichting van de eigen gemeente en niet die van een andere',
  'Een beheerder legt vast wie over een maand een besluit ondertekent',
  'Een beheerder trekt een wijziging van de ondertekening in voordat ze ingaat',
  'Een andere ondertekening gaat nooit in het verleden in',
  'Een beheerder voegt een aanbieder toe',
  'Een beheerder geeft een voorziening over een maand een andere productcode',
  'Een beheerder trekt een wijziging van een product in voordat ze ingaat',
  'Een ander product gaat nooit in het verleden in',
  'Een nieuwe melding krijgt vanzelf een consulent zodra de beheerder het team laat verdelen',
  'Een beheerder legt vast dat een team over een maand op aantal zaken verdeelt',
  'Een beheerder trekt een nieuwe verdeelregel in voordat ze ingaat',
  'Een andere verdeelregel gaat nooit in het verleden in',
  'Een teamleider ziet hoe het eigen team vandaag verdeelt',
  'Een melding komt bij het team dat de beheerder aan de wijk koppelt',
  'Een wijk gaat nooit in het verleden naar een ander team',
  'Een beheerder ziet dat een consulent een formulier niet opslaat',
  'Zet een beheerder het tellen uit, dan zijn de aantallen weg',
  'Een melding staat eerder op "let op" zodra de beheerder dat kiest',
  'Een beheerder legt vast dat het onderzoek over een maand eerder op "let op" staat',
  'Een beheerder trekt een nieuwe signaalgrens in voordat ze ingaat',
  'Een andere signaalgrens gaat nooit in het verleden in',
  'Een beheerder zet de toets over een maand aan',
  'Een controle gaat nooit in het verleden aan',
  'Een inwoner meldt niet meer voor een ander zodra de beheerder die controle aanzet',
  // inrichting-goedkeuren.feature (R-079)
  'Een goedkeurder keurt goed dat de toets over een maand uitgaat',
  'Zolang niemand het voorstel goedkeurt, blijft de toets aan',
  'Een goedkeurder wijst een voorstel af, en de beheerder leest waarom',
  'Een beheerder trekt een voorstel in voordat iemand het beoordeelt',
  'Wie een voorstel doet, keurt het niet zelf goed',
  'Een goedkeurder keurt nieuw beleid voor bijzondere bijstand goed',
  'Nieuw beleid dat niemand goedkeurt, gaat niet in',
  // beheer.feature (R-023, ADR-0035; goedgekeurd door Matthijs op 2026-12-07)
  'Een beheerder ziet de teams van de eigen gemeente met de leden op naam en rol',
  'Een beheerder maakt een team',
  'Een team zonder naam wordt niet aangemaakt',
  'Een beheerder maakt een consulent lid van een team',
  'Een beheerder beëindigt een lidmaatschap zonder open werk',
  'Een beheerder ziet wie een team het laatst heeft gewijzigd',
  'Een beheerder die in geen team zit, staat met zijn naam bij een wijziging',
  'Een consulent met open werk in het team blijft lid',
  'De laatste teamleider van een team blijft lid',
  'Bij een team zonder teamleider kunnen geen nieuwe meldingen binnenkomen',
  'Een beheerder voegt een medewerker toe en wijzigt de naam',
  'Een beheerder kan een team van een andere gemeente niet wijzigen',
  'Een teamleider kan geen lid aan een team toevoegen',
  'Een beheerder ziet geen meldingen',
  // wie-zag-mijn-gegevens.feature (R-024, ADR-0036; goedgekeurd door Matthijs op 2026-12-07)
  'De inwoner ziet per dag wie zijn gegevens zag, in welke rol en waarvoor',
  'Wat de inwoner zelf in het portaal deed, staat er niet bij',
  'Een geweigerde poging staat er niet bij',
  'Bij een melding namens ziet de cliënt de raadplegingen, de melder niet',
  'Een document en het verstrekte verslag staan er ook bij',
  'Een inwoner van een andere gemeente ziet de raadplegingen van Kees niet',
  // Bijzondere bijstand in dezelfde lijst (R-072 van inkomen; ADR-0036, aanvulling 2026-12-29)
  'De inwoner ziet ook wie zijn aanvraag voor bijzondere bijstand zag',
  'Wat de inwoner zelf deed bij zijn aanvraag voor bijzondere bijstand, staat er niet bij',
  'Een inwoner van een andere gemeente ziet niets van de aanvraag bijzondere bijstand van Kees',
  // Jeugdhulp in dezelfde lijst (R-037 en R-039 van jeugd; ADR-0036, aanvulling 2026-12-30)
  'De ouder ziet ook wie de aanvraag jeugdhulp voor zijn kind zag',
  'Een ouder die geen gezag meer heeft, ziet niet meer wie de aanvraag jeugdhulp zag',
  'De andere ouder met gezag ziet niet wie de aanvraag jeugdhulp zag',
  // mijn-teams.feature (R-022, ADR-0034; goedgekeurd door Matthijs op 2026-12-08)
  'Een teamleider ziet het eigen team met de consulenten op naam',
  'Een team waarin de teamleider alleen consulent is, hoort niet bij haar teams',
  'Een consulent van een ander team staat niet bij de consulenten',
  'Elk team dat de teamleider te zien krijgt, staat in de audittrail met doel en tijdstip',
  'Een teamleider ziet alleen teams van de eigen gemeente',
  'Een consulent kan de teams niet bekijken',
  // reageren-op-het-verslag.feature (R-014, R-015, R-016; goedgekeurd door Matthijs op 2026-12-08)
  'De inwoner zegt alleen dat het verslag klopt',
  'Niet eens met de oplossing, en toch een aanvraag kunnen doen',
  'De laatste reactie telt, voor de inwoner en voor de consulent',
  'Een reactie op de vorige versie geldt niet voor de nieuwe versie',
  'Voor het verstrekken verwijst mijn zaak niet naar een verslag en is aanvragen nog niet mogelijk',
  'Na het verstrekken verwijst mijn zaak naar het verslag en is aanvragen mogelijk',
  'Een andere inwoner kan niet reageren op het verslag',
  'Zonder verstrekt verslag kan de inwoner niet reageren',
  'Reageren zonder te zeggen of het verslag klopt, kan niet',
  // verslag-versies.feature (R-014, R-017; besluit B5, #273; goedgekeurd door Matthijs op 2026-12-08)
  'De consulent ziet wat er veranderde in de nieuwe versie',
  'Bij de eerste versie is er niets te vergelijken',
  'Een andere consulent ziet niet wat er veranderde',
  'Verstrekken wat intussen elders is opgeslagen, kan niet',
  'Na opnieuw openen verstrekt de consulent het verslag zoals het nu is',
  'Een correctie verwerken terwijl het concept intussen elders is opgeslagen, kan niet', // zaak-voorbereiden.feature (R-011, R-013; goedgekeurd door Matthijs op 2026-12-08)
  'De consulent bereidt het gesprek voor met alleen de eigen melding',
  'De consulent ziet op de eigen zaak van wie die is', // R-052 (AUD-019)
  'De consulent legt vast dat een mogelijke dubbele persoon iemand anders is', // R-006 (AUD-076)
  'Een eerdere melding van dezelfde inwoner is niet zichtbaar',
  'Verstrekt op de laatste dag van de termijn is binnen de termijn',
  'Verstrekt een dag na de termijn is na de termijn',
  'Zolang het verslag niet is verstrekt, is het onderzoek niet uitgevoerd',
  'Een correctie verandert niet wanneer het onderzoek is uitgevoerd',
  // toewijzen-en-verdelen.feature (R-009, R-010; goedgekeurd door Matthijs op 2026-12-08)
  'Bij een gelijke stand krijgt de consulent die het langst geen melding kreeg de nieuwe melding',
  'Een afwezige consulent krijgt geen melding, ook niet met de minste openstaande meldingen',
  'Een consulent die nog nooit inlogde, krijgt geen melding, ook niet met de minste openstaande meldingen',
  'Is niemand in het team beschikbaar, dan blijft de melding bij het team, zonder consulent',
  'Een teamleider wijst een melding zonder consulent toe, en de termijn verandert niet',
  // herverdelen-aanvulling.feature (R-010, T3; goedgekeurd door Matthijs op 2026-12-08)
  'Herverdelen naar de consulent die de melding al heeft, kan niet',
  'Na herverdelen kan de vorige consulent de melding niet meer inzien',
  'Na herverdelen staat de melding niet meer in de werkvoorraad van de vorige consulent',
  'Na twee keer herverdelen is er één open taak, met de vorige consulent',
  // berichten-en-kennisgeving.feature (R-008, R-021; ADR-0031; goedgekeurd door Matthijs op 2026-12-08)
  'De inwoner opent de ontvangstbevestiging bij de berichten',
  'Een inwoner kan het bericht van een ander niet openen',
  'De inwoner geeft een e-mailadres op voor de kennisgeving',
  'Een e-mail willen zonder adres kan niet',
  'Staat er een nieuw bericht klaar, dan krijgt de inwoner een e-mail op het opgegeven adres',
  'Wie zich afmeldt voor de kennisgeving, krijgt geen e-mail',
  // melden-namens-een-ander.feature (R-007, R-014; goedgekeurd door Matthijs op 2026-12-08)
  'Een inwoner meldt namens een ander; de melding staat bij de zaken van de cliënt',
  'Wie namens een ander meldde, ziet de inhoud van de melding niet',
  'Wie namens een ander meldde, leest het verslag niet; de cliënt wel',
  'Instemmen bij een melding namens een ander geldt niet voor de cliënt',
  'Melden namens een ander kan niet in een gemeente die dat niet aanzette', // AUD-031
  // overdragen.feature (R-010, R-022, C-R06; goedgekeurd door Matthijs op 2026-12-08)
  'Een teamleider draagt het werk van een consulent over aan een collega in het team',
  'Een teamleider die ook consulent is in het team, draagt het werk aan zichzelf over',
  'Zonder werk dat niet is afgerond, gaat er niets over',
  'Overdragen zonder reden kan niet',
  'Met de reden "anders" is bij overdragen een toelichting nodig',
  'Overdragen aan dezelfde consulent kan niet',
  'Overdragen aan een consulent buiten het team kan niet',
  'Een teamleider kan het werk in een ander team niet overdragen',
  'Een consulent kan geen werk overdragen',
  // aanvragen-en-beschikken.feature (R-025 tot en met R-030; ADR-0037)
  'De inwoner vraagt aan na het verslag en krijgt een bevestiging met de uiterste datum',
  'Aanvragen kan niet zolang het onderzoek loopt',
  'De consulent registreert een aanvraag die op papier binnenkwam',
  'Een aanvraag met een dag van ontvangst in de toekomst wordt niet geregistreerd',
  'Een tweede aanvraag bij dezelfde melding wordt geweigerd',
  'Alleen de cliënt zelf kan aanvragen',
  'Na de aanvraag telt de beslistermijn in de werkvoorraad en de teamwerkvoorraad',
  'In Vlietdorp gaat het concept naar de toets',
  'Zonder motivering kan het concept niet worden aangeboden',
  'De toetser ziet het concept, de aanvraag en het verstrekte verslag, en niet meer',
  'De toetser stuurt het concept terug met een reden',
  'Terugsturen zonder reden kan niet',
  'Wie de beschikking voorbereidde, kan haar niet zelf toetsen',
  'In Vlietdorp kan een beschikking niet worden vastgesteld vóór de toets',
  'Vaststellen en bekendmaken: de inwoner krijgt de beschikking en de melding is afgerond',
  'Bij de beschikking krijgt de inwoner een e-mail zonder de voorziening of de uitkomst',
  'In Heuvelstad stelt de besluitvormer vast zonder toets',
  'Zonder instemming met het portaal is de beschikking vastgesteld, maar nog niet bekendgemaakt',
  'Een beschikking per post bekendmaken',
  'Alsnog kiezen voor het portaal voordat het besluit er is',
  'De inwoner trekt de aanvraag in voordat het besluit er is',
  'Een aanvraag afwijzen: de inwoner leest waarom en de aanbieder krijgt niets',
  'Zonder grond kan een afwijzing niet worden aangeboden',
  'Wijken de gegevens af, dan mag de inwoner eerst reageren',
  'Stemt de inwoner in met uitstel, dan beslist de gemeente later',
  'Ontbreekt er iets, dan staat de beslistermijn stil tot de inwoner het geeft',
  'Komt de aanvulling niet, dan kan de gemeente de aanvraag niet behandelen',
  'Zolang de inwoner kan aanvullen, blijft niet behandelen dicht',
  'Gaat een andere gemeente erover, dan stuurt de consulent de aanvraag door',
  'Ligt het besluit bij een ander, dan kan doorsturen niet',
  'Wil de inwoner niet verder, dan sluit de zaak, en een latere aanvraag opent haar weer',
  'Is de inwoner overleden, dan gaat er niets meer uit',
  'Was sluiten een vergissing, dan gaat de zaak weer open met dezelfde uiterste datum',
  'Een nieuwe versie van het verslag laat de goedkeuring vervallen',
  'Na een nieuwe versie van het verslag biedt de consulent opnieuw aan',
  'Een andere aanbieder laat de goedkeuring vervallen',
  'Zonder de rol besluitvormer kan niemand een beschikking vaststellen',
  'Alleen de cliënt leest de beschikking',
  'De inwoner ziet dat een toetser en een besluitvormer zijn gegevens zagen',
  // toewijzing-naar-aanbieder.feature (R-031 tot en met R-033; ADR-0038)
  'Na de bekendmaking gaat er één toewijzing naar de aanbieder',
  'Vóór de bekendmaking gaat er niets naar de aanbieder',
  'Het bericht bevat alleen wat de aanbieder nodig heeft',
  'Met "niet via het berichtenverkeer" gaat er geen bericht uit',
  '"Niet via het berichtenverkeer" vraagt een reden',
  'De inwoner ziet dat zijn gegevens naar de aanbieder gingen',
  'Een goedkeurend retourbericht geeft geen taak',
  'Een afkeurend retourbericht wordt een taak voor de consulent',
  'Blijft het retourbericht uit, dan komt er na de retourtermijn een taak',
  'De taak volgt de consulent van de melding',
  'Na een afkeur verstuurt de consulent de toewijzing opnieuw',
  'Na een transportfout biedt de verzender hetzelfde bericht opnieuw aan',
  'Een andere consulent kan de toewijzing niet opnieuw versturen',
  // bewaren-en-vernietigen.feature (R-034 tot en met R-036; ADR-0040, ADR-0041)
  'De consulent ziet bij de zaak hoe lang ze bewaard wordt',
  'Vastleggen schuift de vroegste dag op, bekijken niet',
  'Een melding die nog loopt, heeft geen categorie',
  'Een document neemt de categorie en de dag van zijn zaak over',
  'De inwoner ziet hoe lang de gemeente bewaart',
  'De teamleider ziet op de lijst wat aan de beurt is, zonder inhoud',
  'Een consulent krijgt de vernietigingslijst niet',
  'De teamleider geeft akkoord',
  'Uitzonderen vraagt een reden en een einddatum',
  'De teamleider ziet wat is uitgezonderd en kiest een andere einddatum',
  'Zonder akkoord wordt er niets vernietigd',
  'Een akkoord vervalt als de zaak daarna verandert',
  'Met akkoord gaat de zaak weg en blijft er een verklaring',
  'De auditregels van een vernietigde zaak blijven',
  'De persoon blijft zolang hij nog een zaak heeft',
  'Vernietigen in de ene gemeente raakt de andere niet',
  // jeugdhulp-aanvragen.feature (R-037 tot en met R-049 van jeugd; ADR-0042 tot en met ADR-0044)
  'Een ouder met gezag vraagt jeugdhulp aan',
  'Een ouder zonder gezag ziet niets',
  'Het gezag is niet te bepalen',
  'Het gezag eindigt terwijl de ouder is ingelogd',
  'Het gezag eindigt voordat de ouder een document ophaalt',
  'Zonder uitkomst over de andere ouder komt er geen besluit',
  'De andere ouder heeft bezwaar',
  'Een toekenning van jeugdhulp vaststellen en bekendmaken',
  'Een besluit over jeugdhulp terugsturen naar de consulent',
  'Een aanbieder van jeugdhulp stopt terwijl het besluit wacht',
  'De e-mail over het besluit noemt het kind en Jeugd niet',
  'Een besluit over jeugdhulp dat nog op de post moet, is niet bekendgemaakt',
  'Een besluit over jeugdhulp per post bekendmaken',
  'Een ouder kiest alsnog voor het portaal voordat het besluit er is',
  'Een kind wordt twaalf voordat het besluit over jeugdhulp er is',
  'Een aanvraag jeugdhulp afwijzen: de ouder leest waarom en de aanbieder krijgt niets',
  'Wijken de gegevens af, dan mag de ouder eerst reageren',
  'Een ouder die geen gezag meer heeft, krijgt geen vraag om te reageren',
  'Stemt de ouder in met uitstel, dan beslist de gemeente later over jeugdhulp',
  'Ontbreekt er iets bij de aanvraag jeugdhulp, dan staat de termijn stil tot de ouder het geeft',
  'Komt de aanvulling van de ouder niet, dan kan de gemeente de aanvraag jeugdhulp niet behandelen',
  'Een ouder trekt de aanvraag jeugdhulp in voordat het besluit er is',
  'Een van twee ouders met gezag kan de aanvraag jeugdhulp niet alleen intrekken',
  'Woont het kind in een andere gemeente, dan stuurt de consulent de aanvraag jeugdhulp door',
  'Zonder vastgelegde woonplaats in een andere gemeente kan de aanvraag jeugdhulp daar niet heen',
  'Een dubbele zaak over jeugdhulp sluiten, en weer openen als dat een vergissing was',
  'Is het kind overleden, dan gaat er over jeugdhulp niets meer uit',
  'De aanbieder krijgt alleen wat nodig is',
  'Een afgekeurde toewijzing van jeugdhulp herstellen',
  'Een toewijzing van jeugdhulp zelf afronden als de ouder geen gezag meer heeft',
  'Een taak over de toewijzing van jeugdhulp sluit niet zonder uitkomst',
  'Het jeugddossier sluiten',
  'Een jeugddossier met een open taak sluiten kan niet',
  'De Wmo ziet niets van Jeugd',
  'Jeugd ziet niets van de Wmo',
  'Een aanvraag jeugdhulp herverdelen terwijl iemand eraan werkt',
  'De teamleider van Jeugd ziet in welke stap een aanvraag jeugdhulp ligt',
  'Een jeugdconsulent ziet niet waar het werk van het Jeugdteam ligt',
  // bijzondere-bijstand-aanvragen.feature (R-060 tot en met R-062 en R-072 van inkomen; ADR-0047 en ADR-0050)
  'Een inwoner vraagt bijzondere bijstand aan',
  'Het besluit van de Raad voor Rechtsbijstand komt later',
  'Wie samenwoont, krijgt geen afwijzing maar een medewerker',
  'Een andere inwoner kan de aanvraag bijzondere bijstand niet openen',
  // bijzondere-bijstand-behandelen.feature (R-061, R-063 en R-072 van inkomen; ADR-0050)
  'De gemeente vraagt om stukken die ontbreken',
  'Een gevraagd stuk dat de inwoner stuurt, is er meteen voor de consulent',
  'Een consulent van de Wmo ziet niets van de aanvraag bijzondere bijstand',
  'De teamleider van Inkomen ziet dat een aanvraag op de inwoner wacht',
  'Een consulent van Inkomen ziet niet waar het werk van het team ligt',
  // bijzondere-bijstand-op-papier.feature (R-097, R-061 en R-063 van inkomen; ADR-0050)
  'Een aanvraag voor bijzondere bijstand op papier aannemen, en vragen wat erin ontbreekt',
  'Een consulent van de Wmo kan geen aanvraag voor bijzondere bijstand op papier aannemen',
  'De inwoner ziet dat een medewerker zijn brief over bijzondere bijstand overnam',
  // bijzondere-bijstand-met-partner.feature (R-098 en R-099 van inkomen; ADR-0056)
  'Bijzondere bijstand voor een stel, nadat de partner toestemming gaf',
  'De partner geeft geen toestemming voor de aanvraag bijzondere bijstand',
  'De aanvrager kan niet voor de partner toestemming geven',
  'De gegevens van de partner kloppen niet',
  'Bij een rechtszaak tussen partners krijgt de partner niets te zien van de aanvraag bijzondere bijstand',
  'In een brief over bijzondere bijstand ontbreekt de handtekening van de partner',
  // bijzondere-bijstand-besluiten.feature (R-068 van inkomen; ADR-0047)
  'Een besluit over bijzondere bijstand vaststellen en bekendmaken',
  'Een besluit over bijzondere bijstand per post',
  'Een voorstel voor bijzondere bijstand terugsturen naar de consulent',
  'Een aanvraag voor bijzondere bijstand niet behandelen omdat een stuk uitbleef',
  'De consulent stelt het eigen voorstel voor bijzondere bijstand niet vast',
  // bijzondere-bijstand-toekennen.feature (R-063 tot en met R-071 van inkomen; ADR-0047 tot en met ADR-0050)
  'Bijzondere bijstand toekennen, van de aanvraag tot de betaling',
  'Een lagere eigen bijdrage na de toekenning van bijzondere bijstand',
  'Een dossier bijzondere bijstand sluiten kan pas als er is betaald',
  // bijzondere-bijstand-vernietigen.feature (R-073 van inkomen; ADR-0041)
  'De teamleider van Inkomen geeft akkoord op het vernietigen van een dossier',
  'Geen akkoord op het vernietigen zonder na te gaan of er bezwaar loopt',
  'De teamleider van Inkomen zondert een dossier uit en kiest daarna een andere laatste dag',
  'Een consulent van Inkomen krijgt de vernietigingslijst niet',
  'Een dossier bijzondere bijstand gaat pas weg met een akkoord',
];

export const UITGESTELD: Readonly<Record<string, string>> = {};

/**
 * Uitgevoerde scenario's die de browserrun (DRIVER=browser) overslaat, elk met een reden. Ze
 * draaien wel via de API-driver. Aanvulling op ADR-0006: een kernhandeling zonder scherm in de
 * werkplek kan nog niet via de browser.
 */
// Sinds T2 herverdeelt de teamleider op de teamwerkvoorraad. Wat dat scherm niet aanbiedt, toetst alleen de API-run
// (plan-werkplek-herverdelen-en-overdragen.md, "De scenario's naar de browser"); die reden keurt Matthijs goed.
const HERVERDELEN_NIET_AANGEBODEN =
  'het scherm biedt deze poging niet aan; de weigering van de API toetst alleen de API-run (T2)';
const OVERDRAGEN_NIET_AANGEBODEN =
  'Werk overdragen biedt deze poging niet aan; de weigering van de API toetst alleen de API-run (T3, T6)';
const AFWEZIGHEID_NIET_AANGEBODEN =
  'het scherm Afwezigheid biedt alleen de eigen teams aan; de weigering van de API toetst alleen de API-run (AUD-069)';
const WAAR_LIGT_HET_WERK_NIET_AANGEBODEN =
  'een consulent zonder de rol teamleider ziet dit tabblad niet; de weigering van de API toetst alleen de API-run (R-083)';
const NA_HET_STARTSCHERM_AL_GERAADPLEEGD =
  'in de browser opent de teamleider eerst de teamwerkvoorraad, en die raadpleegt elke melding al; de API-run toetst wat dit tabblad zelf schrijft (R-083)';
const TEAMLEIDER_ZONDER_OPPAKKEN =
  'de teamwerkvoorraad biedt de teamleider geen oppakken; de weigering van de API toetst alleen de API-run (T1)';
// Daan komt in de werkplek niet bij een knop om af te handelen: het verslagscherm geeft hem "niet gevonden", en dat
// schrijft `raadplegen geweigerd`, niet de `corrigeren geweigerd` die de stap eist. Besluit 3 in
// plan-werkplek-zaak-en-verslag.md; de reden keurt Matthijs goed.
const CORRECTIE_VAN_EEN_COLLEGA =
  'het scherm biedt een collega geen knop om af te handelen; de weigering van de API zelf toetst alleen de API-run (besluit 3)';

// Na het vrijgeven staat er bij het document geen knop meer: de werkplek biedt geen tweede vrijgave aan (D2). Reden
// goedgekeurd door Matthijs, 2026-11-25.
const TWEEDE_VRIJGAVE_NIET_AANGEBODEN =
  'het scherm biedt bij een vrijgegeven document geen knop; de weigering van de API toetst alleen de API-run (D2)';

// Het contactmoment leeft alleen in het scherm waarin het is vastgelegd: er is geen route die een contactmoment
// teruggeeft (CM2, CM12). Besloten door Matthijs op 2026-11-14: scenario 5 tot en met 7 van contactmoment.feature
// alleen via de API (plan-werkplek-contactmoment.md, aanvulling). De redenen hieronder volgen de kop van de
// specificatie; goedgekeurd door Matthijs, 2026-12-01.
const CONTACTMOMENT_VAN_EEN_COLLEGA =
  'het contactmoment van een collega is in de werkplek niet te vinden; dat een collega het mag registreren, toetst alleen de API-run (C2)';
const TWEEDE_REGISTRATIE_NIET_AANGEBODEN =
  'na het registreren staat er geen knop meer, en het contactmoment van een collega is in de werkplek niet te vinden; de weigering van de API toetst alleen de API-run (C2)';
const ANONIEM_ZONDER_KNOP =
  'het scherm biedt bij een anoniem contactmoment geen knop; de weigering van de API toetst alleen de API-run (C2)';

// beheer.feature: de redenen uit de kop van de specificatie, goedgekeurd met het bestand door Matthijs, 2026-12-07.
const TEAM_VAN_EEN_ANDERE_GEMEENTE_NIET_AANGEBODEN =
  'het scherm biedt een team van een andere gemeente niet aan; de weigering van de API toetst alleen de API-run (R-023)';
const BEHEER_ZONDER_DE_ROL_NIET_AANGEBODEN =
  'zonder de rol beheerder staat Teams en medewerkers niet in de kop; de weigering van de API toetst alleen de API-run (R-023)';
const MELDING_NIET_AANGEBODEN_AAN_DE_BEHEERDER =
  'de werkplek biedt een beheerder geen melding aan; de weigering van de API toetst alleen de API-run (BH2)';

// wie-zag-mijn-gegevens.feature: de reden uit de kop bij het scenario, goedgekeurd met het bestand door Matthijs, 2026-12-07.
const MELDING_VAN_EEN_ANDERE_GEMEENTE_NIET_TE_KIEZEN =
  'in de browser logt Anita in bij haar eigen gemeente en kan zij de melding van Kees niet kiezen; alleen de API-run (R-024)';

// Het portaal biedt melden namens een ander niet aan. Via de API in de browserrun kan niet overal: in het cluster is de
// API van buiten niet bereikbaar en is er geen testclient (dreigingsmodel M2). Besloten door Matthijs, 2026-12-08.
// reageren-op-het-verslag.feature: het portaal biedt deze pogingen niet aan (de kop van de specificatie).
const REAGEREN_OP_EEN_VERSLAG_VAN_EEN_ANDER_NIET_AANGEBODEN =
  'het portaal toont een ander het verslag niet, dus ook geen formulier; alleen de API-run (R-015)';
const REAGEREN_ZONDER_VERSTREKT_VERSLAG_NIET_AANGEBODEN =
  'zonder verstrekte versie toont het portaal geen verslag om op te reageren; alleen de API-run (R-014, R-015)';
const REAGEREN_ZONDER_ANTWOORD_NIET_AANGEBODEN =
  'het formulier stuurt niets zonder antwoord over het verslag; de weigering van de API toetst alleen de API-run (R-015)';
// verslag-versies.feature: de redenen uit de kop van de specificatie.
const GEEN_VERSCHILLEN_BIJ_VERSIE_1 =
  'het verslagscherm heeft bij versie 1 geen uitklapblok; de weigering van de API toetst alleen de API-run (R-017, #273)';
const VERSCHILLEN_VAN_EEN_COLLEGA =
  'een andere consulent krijgt het verslagscherm niet te zien; alleen de API-run (R-017, ADR-0020)';
const CONCEPT_ELDERS_OPGESLAGEN =
  'het concept elders opgeslagen vraagt een tweede scherm naast het eerste, dat de browserdriver niet heeft (B5)';
// berichten-en-kennisgeving.feature: de kennisgever draait alleen naast de API-run van de omgevingstest
// (scripts/ci/test-omgeving.sh), en alleen die leest Mailpit. Besluit van Matthijs, 2026-12-09.
const KENNISGEVER_ALLEEN_NAAST_DE_API_RUN =
  'de kennisgever draait en de driver leest Mailpit alleen in de API-run van de omgevingstest (R-021, ADR-0031)';
// mijn-teams.feature: zonder de rol teamleider staat Werk overdragen niet in de kop (de kop van mijn-teams.feature).
const TEAMS_NIET_AANGEBODEN_AAN_DE_CONSULENT =
  'zonder de rol teamleider biedt de werkplek Werk overdragen niet aan; de weigering van de API toetst alleen de API-run (T6)';
const EIGEN_VOORSTEL_NIET_AANGEBODEN =
  'het scherm toont bij een eigen voorstel geen knoppen; de weigering van de API toetst alleen de API-run (R-079)';
const MELDEN_NAMENS_NIET_AANGEBODEN =
  'het portaal biedt melden namens een ander niet aan; alleen de API-run (R-007, R-024)';
// aanvragen-en-beschikken.feature: de redenen uit de kop van de specificatie.
const AANVRAGEN_NIET_AANGEBODEN =
  'het portaal biedt het formulier voor de aanvraag dan niet aan; de weigering van de API toetst alleen de API-run (R-025)';
const VASTSTELLEN_NIET_AANGEBODEN =
  'Besluiten toont de knop Vaststellen en bekendmaken dan niet; de weigering van de API toetst alleen de API-run (R-030)';
const OPNIEUW_AANBIEDEN_IN_DE_COMPONENTTEST =
  'opnieuw aanbieden na een nieuwe versie van het verslag toetst de componenttest van Besluit voorbereiden; de weigering loopt via de browser in "Een nieuwe versie van het verslag laat de goedkeuring vervallen", en een tweede scenario met dezelfde voorgeschiedenis kost de job omgeving-browser een minuut (R-028, ADR-0021)';
const AFWIJZEN_LOOPT_AL =
  'afwijzen loopt via de browser in "Wijken de gegevens af, dan mag de inwoner eerst reageren"; wat het scherm bij een ontbrekende grond zegt, toetst de componenttest, en dezelfde voorgeschiedenis kost de job omgeving-browser een minuut (R-088, ADR-0021)';
const NIET_BEHANDELEN_BIJ_JEUGD =
  'niet behandelen loopt via de browser in "Komt de aanvulling van de ouder niet, dan kan de gemeente de aanvraag jeugdhulp niet behandelen"; wat bij de Wmo anders is, toetsen de API-run, de componenttest en het schermenboek (R-090, ADR-0021)';
const ZAAKEINDE_LOOPT_AL =
  'doorsturen en sluiten lopen via de browser in "Gaat een andere gemeente erover, dan stuurt de consulent de aanvraag door" en "Wil de inwoner niet verder, dan sluit de zaak, en een latere aanvraag opent haar weer"; de weigering, de andere redenen en weer openen toetsen de componenttests (R-091 en R-092, ADR-0021)';
const ANDERE_AANBIEDER_IN_DE_COMPONENTTEST =
  'de weigering, de reden en de aanbieder op het scherm toetsen de componenttests van Besluit voorbereiden en Besluiten; dezelfde voorgeschiedenis kost de job omgeving-browser een minuut (R-028, ADR-0021)';

// toewijzing-naar-aanbieder.feature: de redenen uit de kop van de specificatie.
const WACHTRIJ_ZONDER_SCHERM =
  'de uitgaande wachtrij, het bericht en de audittrail hebben geen scherm; alleen de API-run, met de ketenverzender ernaast (R-031, ADR-0038)';
const NIET_VIA_ALLEEN_MET_REDEN_OP_HET_SCHERM =
  'het scherm kent "niet via het berichtenverkeer" alleen met een reden; de keuze en de weigering toetst alleen de API-run (R-031)';
const TAAK_OP_HET_SCHERM_IN_OPNIEUW_VERSTUREN =
  'Mijn taken met de taak retourbericht loopt via de browser in "Na een afkeur verstuurt de consulent de toewijzing opnieuw"; een tweede scenario met dezelfde voorgeschiedenis kost de job omgeving een minuut (R-032, ADR-0021)';
const OPNIEUW_VERSTUREN_NIET_AANGEBODEN =
  'wie de melding niet heeft, ziet de taak en de knop niet; de weigering van de API toetst alleen de API-run (R-033)';

// bewaren-en-vernietigen.feature: de redenen uit de kop van de specificatie.
const KAART_BEWAREN_IN_GEEN_CATEGORIE =
  'de kaart Bewaren en vernietigen op de zaak loopt via de browser in "Een melding die nog loopt, heeft geen categorie"; de kaart met een categorie toetsen de componenttest en het schermenboek, en een scenario met de hele voorgeschiedenis kost de job omgeving een minuut (R-034, ADR-0021)';
const BEWARING_BIJ_EEN_DOCUMENT =
  'de bewaring bij een document leest alleen de API-driver; de regel onder de documententabel toetsen de componenttest en het schermenboek (R-034)';
const LIJST_IN_AKKOORD =
  'de vernietigingslijst loopt via de browser in "De teamleider geeft akkoord"; de audittrail heeft geen scherm (R-035)';
const LIJST_NIET_AANGEBODEN =
  'zonder de rol teamleider toont de werkplek de link naar de vernietigingslijst niet; de weigering van de API toetst alleen de API-run (R-035)';
const UITZONDEREN_ZONDER_REDEN =
  'het scherm houdt een uitzondering zonder reden zelf tegen; de weigering van de API toetst alleen de API-run (R-035)';
const VERNIETIGEN_IS_EEN_COMMANDO =
  'vernietigen is een beheercommando zonder scherm: de stap start het gebouwde commando naast de API-run; in het cluster vernietigt pnpm cluster:oefen-herstel (R-036, ADR-0041)';

// jeugdhulp-aanvragen.feature: de redenen uit de kop van de specificatie.
const JEUGD_NIET_AANGEBODEN =
  'het scherm biedt dit niet aan; de weigering van de API toetst alleen de API-run (R-039, R-041 en R-046 van jeugd)';
/** Elke handeling met een scherm loopt minstens één keer via de browser (ADR-0006, aanvulling 2026-12-30); een tweede keer hoeft niet. */
const jeugdLooptAl = (handeling: string, scenario: string, regels: string): string =>
  `${handeling} loopt via de browser in "${scenario}"; wat hier anders is, toetsen de API-run, de componenttest en het schermenboek (${regels} van jeugd)`;
const JEUGD_ZONDER_SCHERM =
  'de e-mail en het bericht voor de aanbieder hebben geen scherm in werkplek of portaal (R-043 en R-044 van jeugd)';
/** Waar ligt het werk (ADR-0053) is in elk domein hetzelfde scherm. */
const STAPPEN_VIA_DE_WMO =
  'hetzelfde scherm loopt al via de browser in waar-ligt-het-werk.feature; wat er bij dit domein anders is, toetsen de componenttest, axe en het schermenboek (R-084 van jeugd, R-085 van inkomen, ADR-0021)';

/** Een partner opgeven en zelf antwoorden (ADR-0056): eerst de API, daarna de schermen. */
const PARTNER_NOG_ZONDER_SCHERM =
  'er is nog geen scherm om een partner op te geven of te antwoorden; dat toetst nu alleen de API-run (R-098 van inkomen, ADR-0056)';

export const ALLEEN_VIA_DE_API: Readonly<Record<string, string>> = {
  // jeugdhulp-aanvragen.feature. Elk scenario dat hier niet staat, loopt ook via de browser: in het portaal aanvragen, zien of juist niet zien, en
  // alsnog instemmen; in de werkplek de andere ouder, vaststellen, terugsturen, per post versturen, intrekken, doorsturen, de zaak sluiten en weer
  // openen, de toewijzing opnieuw versturen of zelf afronden, herverdelen en het dossier sluiten.
  'Het gezag is niet te bepalen': JEUGD_NIET_AANGEBODEN,
  'Het gezag eindigt voordat de ouder een document ophaalt': JEUGD_NIET_AANGEBODEN,
  'Zonder uitkomst over de andere ouder komt er geen besluit': jeugdLooptAl(
    'vaststellen als de andere ouder het tegenhoudt',
    'De andere ouder heeft bezwaar',
    'R-040',
  ),
  'Een aanbieder van jeugdhulp stopt terwijl het besluit wacht': jeugdLooptAl(
    'een besluit dat terugkomt bij de consulent',
    'Een besluit over jeugdhulp terugsturen naar de consulent',
    'R-043',
  ),
  'De e-mail over het besluit noemt het kind en Jeugd niet': JEUGD_ZONDER_SCHERM,
  'Een besluit over jeugdhulp dat nog op de post moet, is niet bekendgemaakt': jeugdLooptAl(
    'vaststellen en per post versturen',
    'Een besluit over jeugdhulp per post bekendmaken',
    'R-043',
  ),
  'Een kind wordt twaalf voordat het besluit over jeugdhulp er is': jeugdLooptAl(
    'vaststellen en per post versturen',
    'Een besluit over jeugdhulp per post bekendmaken',
    'R-039 en R-043',
  ),
  'Een aanvraag jeugdhulp afwijzen: de ouder leest waarom en de aanbieder krijgt niets': jeugdLooptAl(
    'afwijzen',
    'Wijken de gegevens af, dan mag de ouder eerst reageren',
    'R-093',
  ),
  'Een ouder die geen gezag meer heeft, krijgt geen vraag om te reageren': jeugdLooptAl(
    'om een reactie vragen',
    'Wijken de gegevens af, dan mag de ouder eerst reageren',
    'R-094',
  ),
  'Stemt de ouder in met uitstel, dan beslist de gemeente later over jeugdhulp': jeugdLooptAl(
    'uitstel vastleggen, met hetzelfde formulier,',
    'Stemt de inwoner in met uitstel, dan beslist de gemeente later',
    'R-094',
  ),
  'Ontbreekt er iets bij de aanvraag jeugdhulp, dan staat de termijn stil tot de ouder het geeft': jeugdLooptAl(
    'een aanvulling vastleggen, met hetzelfde formulier,',
    'Ontbreekt er iets, dan staat de beslistermijn stil tot de inwoner het geeft',
    'R-094',
  ),
  'Een van twee ouders met gezag kan de aanvraag jeugdhulp niet alleen intrekken': jeugdLooptAl(
    'intrekken',
    'Een ouder trekt de aanvraag jeugdhulp in voordat het besluit er is',
    'R-049',
  ),
  'Zonder vastgelegde woonplaats in een andere gemeente kan de aanvraag jeugdhulp daar niet heen': jeugdLooptAl(
    'doorsturen',
    'Woont het kind in een andere gemeente, dan stuurt de consulent de aanvraag jeugdhulp door',
    'R-095',
  ),
  'Is het kind overleden, dan gaat er over jeugdhulp niets meer uit': jeugdLooptAl(
    'een zaak sluiten',
    'Een dubbele zaak over jeugdhulp sluiten, en weer openen als dat een vergissing was',
    'R-096',
  ),
  'De aanbieder krijgt alleen wat nodig is': JEUGD_ZONDER_SCHERM,
  'Een taak over de toewijzing van jeugdhulp sluit niet zonder uitkomst': jeugdLooptAl(
    'het formulier met de uitkomst',
    'Een toewijzing van jeugdhulp zelf afronden als de ouder geen gezag meer heeft',
    'R-045',
  ),
  'Een jeugddossier met een open taak sluiten kan niet': JEUGD_NIET_AANGEBODEN,
  'De Wmo ziet niets van Jeugd': JEUGD_NIET_AANGEBODEN,
  'Jeugd ziet niets van de Wmo': JEUGD_NIET_AANGEBODEN,
  'De teamleider van Jeugd ziet in welke stap een aanvraag jeugdhulp ligt': STAPPEN_VIA_DE_WMO,
  'Een jeugdconsulent ziet niet waar het werk van het Jeugdteam ligt': JEUGD_NIET_AANGEBODEN,
  // bijzondere-bijstand-aanvragen.feature. Via de browser lopen "Een inwoner vraagt bijzondere bijstand aan" en "Het besluit van de Raad voor
  // Rechtsbijstand komt later" (portaal).
  'Wie samenwoont, krijgt geen afwijzing maar een medewerker':
    'het scherm is hetzelfde op een zin na; de componenttest en het schermenboek toetsen die (R-062 van inkomen, ADR-0021)',
  'Een andere inwoner kan de aanvraag bijzondere bijstand niet openen':
    'het scherm biedt een aanvraag van een ander niet aan; de weigering van de API en de auditregel toetst alleen de API-run (R-072 van inkomen)',
  // bijzondere-bijstand-behandelen.feature. Via de browser loopt "De gemeente vraagt om stukken die ontbreken" (werkplek en portaal).
  'Een gevraagd stuk dat de inwoner stuurt, is er meteen voor de consulent':
    'een stuk toevoegen loopt al via de browser; hoe het bij de consulent staat, toetsen de componenttest en het schermenboek (R-063 van inkomen)',
  'Een consulent van de Wmo ziet niets van de aanvraag bijzondere bijstand':
    'de werkplek biedt hem het scherm niet aan; dat toetst de componenttest, en de weigering van de API alleen de API-run (R-072 van inkomen)',
  'De teamleider van Inkomen ziet dat een aanvraag op de inwoner wacht': STAPPEN_VIA_DE_WMO,
  'Een consulent van Inkomen ziet niet waar het werk van het team ligt':
    'de werkplek biedt een consulent dat scherm niet aan; de weigering van de API toetst alleen de API-run (R-085 van inkomen)',
  // bijzondere-bijstand-op-papier.feature. Via de browser loopt "Een aanvraag voor bijzondere bijstand op papier aannemen, en vragen wat erin ontbreekt"
  // (werkplek en portaal).
  'Een consulent van de Wmo kan geen aanvraag voor bijzondere bijstand op papier aannemen':
    'de werkplek biedt hem het scherm niet aan; dat toetst de componenttest, en de weigering van de API alleen de API-run (R-097 van inkomen)',
  'De inwoner ziet dat een medewerker zijn brief over bijzondere bijstand overnam':
    'dezelfde lijst loopt al via de browser in wie-zag-mijn-gegevens.feature; de tekst van dit doel toetst de componenttest (R-072 van inkomen, ADR-0021)',
  // bijzondere-bijstand-met-partner.feature. Nog geen enkele via de browser: het portaal en het formulier voor een brief vragen nog niet naar een partner. De volgende
  // stap van ADR-0056 maakt die schermen en haalt de scenario's met een scherm hier weg.
  'Bijzondere bijstand voor een stel, nadat de partner toestemming gaf': PARTNER_NOG_ZONDER_SCHERM,
  'De partner geeft geen toestemming voor de aanvraag bijzondere bijstand': PARTNER_NOG_ZONDER_SCHERM,
  'De aanvrager kan niet voor de partner toestemming geven': PARTNER_NOG_ZONDER_SCHERM,
  'De gegevens van de partner kloppen niet': PARTNER_NOG_ZONDER_SCHERM,
  'Bij een rechtszaak tussen partners krijgt de partner niets te zien van de aanvraag bijzondere bijstand':
    PARTNER_NOG_ZONDER_SCHERM,
  'In een brief over bijzondere bijstand ontbreekt de handtekening van de partner': PARTNER_NOG_ZONDER_SCHERM,
  // bijzondere-bijstand-besluiten.feature. Via de browser loopt "Een besluit over bijzondere bijstand vaststellen en bekendmaken" (werkplek en portaal).
  'Een besluit over bijzondere bijstand per post':
    'de verzending vastleggen loopt via de browser in "Een dossier bijzondere bijstand sluiten kan pas als er is betaald" (R-068 van inkomen)',
  'Een voorstel voor bijzondere bijstand terugsturen naar de consulent':
    'terugsturen en de reden lezen toetsen de componenttesten en het schermenboek (R-068 van inkomen, ADR-0021)',
  'Een aanvraag voor bijzondere bijstand niet behandelen omdat een stuk uitbleef':
    'de keuze en de brief toetsen de componenttesten, axe en het schermenboek (R-063 en R-068 van inkomen, ADR-0021)',
  'De consulent stelt het eigen voorstel voor bijzondere bijstand niet vast':
    'de werkplek biedt een consulent dat scherm niet aan; de weigering van de API toetst alleen de API-run (R-068 van inkomen)',
  // bijzondere-bijstand-vernietigen.feature. Via de browser lopen "De teamleider van Inkomen geeft akkoord op het vernietigen van een dossier"
  // en "De teamleider van Inkomen zondert een dossier uit en kiest daarna een andere laatste dag" (werkplek).
  'Geen akkoord op het vernietigen zonder na te gaan of er bezwaar loopt':
    'het scherm houdt het akkoord zelf al tegen, wat de componenttest, axe en het schermenboek toetsen; de weigering van de API toetst alleen de API-run (R-073 van inkomen)',
  'Een consulent van Inkomen krijgt de vernietigingslijst niet':
    'de werkplek biedt een consulent dat scherm niet aan; de weigering van de API toetst alleen de API-run (R-073 van inkomen)',
  'Een dossier bijzondere bijstand gaat pas weg met een akkoord':
    'vernietigen is een beheercommando zonder scherm; het akkoord loopt al via de browser (R-073 van inkomen, ADR-0041)',
  // bewaren-en-vernietigen.feature. Via de browser lopen "Een melding die nog loopt, heeft geen categorie" (werkplek),
  // "De inwoner ziet hoe lang de gemeente bewaart" (portaal), "De teamleider geeft akkoord" en "De teamleider ziet wat is
  // uitgezonderd en kiest een andere einddatum" (werkplek).
  'De consulent ziet bij de zaak hoe lang ze bewaard wordt': KAART_BEWAREN_IN_GEEN_CATEGORIE,
  'Vastleggen schuift de vroegste dag op, bekijken niet': KAART_BEWAREN_IN_GEEN_CATEGORIE,
  'Een document neemt de categorie en de dag van zijn zaak over': BEWARING_BIJ_EEN_DOCUMENT,
  'De teamleider ziet op de lijst wat aan de beurt is, zonder inhoud': LIJST_IN_AKKOORD,
  'Een consulent krijgt de vernietigingslijst niet': LIJST_NIET_AANGEBODEN,
  'Uitzonderen vraagt een reden en een einddatum': UITZONDEREN_ZONDER_REDEN,
  'Zonder akkoord wordt er niets vernietigd': VERNIETIGEN_IS_EEN_COMMANDO,
  'Een akkoord vervalt als de zaak daarna verandert': VERNIETIGEN_IS_EEN_COMMANDO,
  'Met akkoord gaat de zaak weg en blijft er een verklaring': VERNIETIGEN_IS_EEN_COMMANDO,
  'De auditregels van een vernietigde zaak blijven': VERNIETIGEN_IS_EEN_COMMANDO,
  'De persoon blijft zolang hij nog een zaak heeft': VERNIETIGEN_IS_EEN_COMMANDO,
  'Vernietigen in de ene gemeente raakt de andere niet': VERNIETIGEN_IS_EEN_COMMANDO,
  // toewijzing-naar-aanbieder.feature. Via de browser lopen "De inwoner ziet dat zijn gegevens naar de aanbieder gingen"
  // (portaal) en "Na een afkeur verstuurt de consulent de toewijzing opnieuw" (werkplek, Mijn taken).
  'Na de bekendmaking gaat er één toewijzing naar de aanbieder': WACHTRIJ_ZONDER_SCHERM,
  'Vóór de bekendmaking gaat er niets naar de aanbieder': WACHTRIJ_ZONDER_SCHERM,
  'Het bericht bevat alleen wat de aanbieder nodig heeft': WACHTRIJ_ZONDER_SCHERM,
  'Met "niet via het berichtenverkeer" gaat er geen bericht uit': NIET_VIA_ALLEEN_MET_REDEN_OP_HET_SCHERM,
  '"Niet via het berichtenverkeer" vraagt een reden': NIET_VIA_ALLEEN_MET_REDEN_OP_HET_SCHERM,
  'Een goedkeurend retourbericht geeft geen taak': WACHTRIJ_ZONDER_SCHERM,
  'Een afkeurend retourbericht wordt een taak voor de consulent': TAAK_OP_HET_SCHERM_IN_OPNIEUW_VERSTUREN,
  'Blijft het retourbericht uit, dan komt er na de retourtermijn een taak': TAAK_OP_HET_SCHERM_IN_OPNIEUW_VERSTUREN,
  'De taak volgt de consulent van de melding': TAAK_OP_HET_SCHERM_IN_OPNIEUW_VERSTUREN,
  'Na een transportfout biedt de verzender hetzelfde bericht opnieuw aan': WACHTRIJ_ZONDER_SCHERM,
  'Een andere consulent kan de toewijzing niet opnieuw versturen': OPNIEUW_VERSTUREN_NIET_AANGEBODEN,
  // aanvragen-en-beschikken.feature. De andere zeventien lopen ook via de browser: aanvragen en de beschikking lezen in het
  // portaal, registreren, voorbereiden, toetsen en vaststellen in de werkplek.
  'Aanvragen kan niet zolang het onderzoek loopt': AANVRAGEN_NIET_AANGEBODEN,
  'Een tweede aanvraag bij dezelfde melding wordt geweigerd': AANVRAGEN_NIET_AANGEBODEN,
  'Alleen de cliënt zelf kan aanvragen': AANVRAGEN_NIET_AANGEBODEN,
  'In Vlietdorp kan een beschikking niet worden vastgesteld vóór de toets': VASTSTELLEN_NIET_AANGEBODEN,
  'Zonder de rol besluitvormer kan niemand een beschikking vaststellen': VASTSTELLEN_NIET_AANGEBODEN,
  'Na een nieuwe versie van het verslag biedt de consulent opnieuw aan': OPNIEUW_AANBIEDEN_IN_DE_COMPONENTTEST,
  'Een aanvraag afwijzen: de inwoner leest waarom en de aanbieder krijgt niets': AFWIJZEN_LOOPT_AL,
  'Zonder grond kan een afwijzing niet worden aangeboden': AFWIJZEN_LOOPT_AL,
  'Komt de aanvulling niet, dan kan de gemeente de aanvraag niet behandelen': NIET_BEHANDELEN_BIJ_JEUGD,
  'Zolang de inwoner kan aanvullen, blijft niet behandelen dicht': NIET_BEHANDELEN_BIJ_JEUGD,
  'Ligt het besluit bij een ander, dan kan doorsturen niet': ZAAKEINDE_LOOPT_AL,
  'Is de inwoner overleden, dan gaat er niets meer uit': ZAAKEINDE_LOOPT_AL,
  'Was sluiten een vergissing, dan gaat de zaak weer open met dezelfde uiterste datum': ZAAKEINDE_LOOPT_AL,
  'Een andere aanbieder laat de goedkeuring vervallen': ANDERE_AANBIEDER_IN_DE_COMPONENTTEST,
  'Bij de beschikking krijgt de inwoner een e-mail zonder de voorziening of de uitkomst':
    KENNISGEVER_ALLEEN_NAAST_DE_API_RUN,
  // waar-ligt-het-werk.feature. De andere zes lopen ook via de browser.
  'Wie aantallen bekijkt, raadpleegt het team en geen zaak': NA_HET_STARTSCHERM_AL_GERAADPLEEGD,
  'Wie een stap opent, raadpleegt elke zaak die erin ligt': NA_HET_STARTSCHERM_AL_GERAADPLEEGD,
  'Een consulent ziet niet waar het werk van het team ligt': WAAR_LIGT_HET_WERK_NIET_AANGEBODEN,
  // teamwerkvoorraad.feature. De andere elf, en het scenario over Vlietdorp in melden-in-het-portaal.feature, lopen
  // ook via de browser: het scherm teamwerkvoorraad en het adres van de zaak (T1; plan van aanpak, keuze 6).
  'Een teamleider kan een melding niet oppakken': TEAMLEIDER_ZONDER_OPPAKKEN,
  // verslag-en-correctie.feature. De andere acht lopen ook via de browser: verstrekken en lezen sinds V3, een correctie
  // vragen, de taak en het afhandelen sinds V4 (plan-werkplek-zaak-en-verslag.md, stap 3 en 4).
  'Een andere consulent kan een correctie op een melding van een collega niet afhandelen': CORRECTIE_VAN_EEN_COLLEGA,
  // herverdelen.feature. "Een teamleider herverdeelt een melding met een reden", "Herverdelen zonder reden kan niet" en
  // 'Met de reden "anders" is een toelichting nodig' lopen ook via de browser: het scherm toetst de reden niet zelf (T2,
  // beslispunt D), en de taak van de overdracht leest de nieuwe consulent op de zaak, met "van jou" (V4).
  // De keuzelijst biedt alleen de consulenten van het team van de melding.
  'Herverdelen naar een consulent buiten het team kan niet': HERVERDELEN_NIET_AANGEBODEN,
  // De teamwerkvoorraad toont geen melding van een ander team.
  'Een teamleider kan een melding van een ander team niet herverdelen': HERVERDELEN_NIET_AANGEBODEN,
  // De werkplek biedt een consulent geen herverdelen.
  'Een consulent kan een melding niet herverdelen': HERVERDELEN_NIET_AANGEBODEN,
  // documenten.feature. De andere zeven lopen ook via de browser: toevoegen, de lijst en vrijgeven in de werkplek (W5),
  // de gedeelde documenten en het persoonlijk plan in het portaal (D2).
  'Een document wordt maar één keer vrijgegeven': TWEEDE_VRIJGAVE_NIET_AANGEBODEN,
  // contactmoment.feature. De andere vijf lopen ook via de browser: vastleggen (anoniem, bij een inwoner en met een BSN
  // dat de gemeente niet kent) en registreren in het scherm `/contactmoment` (W8), en de teamleider, voor wie dat scherm
  // er niet is.
  'Een consulent registreert het contactmoment van een collega als melding': CONTACTMOMENT_VAN_EEN_COLLEGA,
  'Een contactmoment wordt maar één keer een melding': TWEEDE_REGISTRATIE_NIET_AANGEBODEN,
  'Een anoniem contactmoment kan geen melding worden': ANONIEM_ZONDER_KNOP,
  // beheer.feature. De andere acht lopen ook via de browser: het scherm Teams en medewerkers (`/beheer`), en voor de
  // teamleider de eigen teams op Werk overdragen.
  'Een beheerder kan een team van een andere gemeente niet wijzigen': TEAM_VAN_EEN_ANDERE_GEMEENTE_NIET_AANGEBODEN,
  'Een teamleider kan geen lid aan een team toevoegen': BEHEER_ZONDER_DE_ROL_NIET_AANGEBODEN,
  'Een beheerder ziet geen meldingen': MELDING_NIET_AANGEBODEN_AAN_DE_BEHEERDER,
  // wie-zag-mijn-gegevens.feature. De andere acht lopen ook via de browser: "Wie zag mijn gegevens" in het portaal.
  'Bij een melding namens ziet de cliënt de raadplegingen, de melder niet': MELDEN_NAMENS_NIET_AANGEBODEN,
  'Een inwoner van een andere gemeente ziet de raadplegingen van Kees niet':
    MELDING_VAN_EEN_ANDERE_GEMEENTE_NIET_TE_KIEZEN,
  'Een inwoner van een andere gemeente ziet niets van de aanvraag bijzondere bijstand van Kees':
    'in de browser logt Anita in bij haar eigen gemeente en kan zij de aanvraag van Kees niet kiezen; alleen de API-run (R-072 van inkomen)',
  'De andere ouder met gezag ziet niet wie de aanvraag jeugdhulp zag':
    'wie wat ziet, beslist de API; het portaal toont dezelfde lijst als bij de ouder die geen gezag meer heeft, en dat scenario loopt via de browser (R-039 van jeugd, ADR-0021)',
  // mijn-teams.feature. De andere vijf lopen ook via de browser: de eigen teams op Werk overdragen (ADR-0034).
  'Een consulent kan de teams niet bekijken': TEAMS_NIET_AANGEBODEN_AAN_DE_CONSULENT,
  // reageren-op-het-verslag.feature. De andere zes lopen ook via de browser: het blok "Uw reactie" op het verslag en
  // "Verslag" en "Aanvraag" in mijn zaak in het portaal, en de reactie bij de versie in de werkplek.
  'Een andere inwoner kan niet reageren op het verslag': REAGEREN_OP_EEN_VERSLAG_VAN_EEN_ANDER_NIET_AANGEBODEN,
  'Zonder verstrekt verslag kan de inwoner niet reageren': REAGEREN_ZONDER_VERSTREKT_VERSLAG_NIET_AANGEBODEN,
  'Reageren zonder te zeggen of het verslag klopt, kan niet': REAGEREN_ZONDER_ANTWOORD_NIET_AANGEBODEN,
  // verslag-versies.feature. "De consulent ziet wat er veranderde in de nieuwe versie" loopt ook via de browser: het
  // uitklapblok bij versie 2 in de werkplek.
  'Bij de eerste versie is er niets te vergelijken': GEEN_VERSCHILLEN_BIJ_VERSIE_1,
  'Een andere consulent ziet niet wat er veranderde': VERSCHILLEN_VAN_EEN_COLLEGA,
  'Verstrekken wat intussen elders is opgeslagen, kan niet': CONCEPT_ELDERS_OPGESLAGEN,
  'Na opnieuw openen verstrekt de consulent het verslag zoals het nu is': CONCEPT_ELDERS_OPGESLAGEN,
  'Een correctie verwerken terwijl het concept intussen elders is opgeslagen, kan niet': CONCEPT_ELDERS_OPGESLAGEN,
  // berichten-en-kennisgeving.feature. De andere vier lopen ook via de browser: de berichten en de keuze voor de e-mail
  // op /berichten in het portaal.
  'Staat er een nieuw bericht klaar, dan krijgt de inwoner een e-mail op het opgegeven adres':
    KENNISGEVER_ALLEEN_NAAST_DE_API_RUN,
  'Wie zich afmeldt voor de kennisgeving, krijgt geen e-mail': KENNISGEVER_ALLEEN_NAAST_DE_API_RUN,
  // melden-namens-een-ander.feature: alle vijf, met de reden uit de kop van het bestand. Elk scenario begint met een
  // melding namens een ander, en die biedt het portaal niet aan (ADR-0026).
  'Een inwoner meldt namens een ander; de melding staat bij de zaken van de cliënt': MELDEN_NAMENS_NIET_AANGEBODEN,
  'Wie namens een ander meldde, ziet de inhoud van de melding niet': MELDEN_NAMENS_NIET_AANGEBODEN,
  'Wie namens een ander meldde, leest het verslag niet; de cliënt wel': MELDEN_NAMENS_NIET_AANGEBODEN,
  'Instemmen bij een melding namens een ander geldt niet voor de cliënt': MELDEN_NAMENS_NIET_AANGEBODEN,
  'Melden namens een ander kan niet in een gemeente die dat niet aanzette': MELDEN_NAMENS_NIET_AANGEBODEN,
  // inrichting.feature. De andere scenario's van de controles lopen ook via de browser.
  'Een inwoner meldt niet meer voor een ander zodra de beheerder die controle aanzet': MELDEN_NAMENS_NIET_AANGEBODEN,
  // inrichting-goedkeuren.feature. De andere lopen ook via de browser.
  'Wie een voorstel doet, keurt het niet zelf goed': EIGEN_VOORSTEL_NIET_AANGEBODEN,
  // overdragen.feature: de drie uit de kop van het bestand. Naar consulent biedt alleen de consulenten van het gekozen
  // team, de keuze van het team alleen de eigen teams, en zonder de rol teamleider staat Werk overdragen niet in de kop.
  'Overdragen aan een consulent buiten het team kan niet': OVERDRAGEN_NIET_AANGEBODEN,
  'Een teamleider kan het werk in een ander team niet overdragen': OVERDRAGEN_NIET_AANGEBODEN,
  'Een consulent kan geen werk overdragen': OVERDRAGEN_NIET_AANGEBODEN,
  // afwezigheid.feature. De andere drie lopen ook via de browser, op het scherm Afwezigheid.
  'Een teamleider kan in een ander team geen afwezigheid vastleggen': AFWEZIGHEID_NIET_AANGEBODEN,
};

// De scenario's die de job cluster op een pull request en op main via de browser draait (ADR-0006 en ADR-0021,
// aanvullingen 2026-12-12). De omgevingstest draait elk scenario via de browser; tegen het cluster kost dat nog eens
// ruim zeven minuten. Het cluster draait alle scenario's in de wekelijkse run, handmatig, met het label `cluster` en
// als de pull request de uitrol zelf raakt (`infra/`, `scripts/cluster/` zonder herstel en oefeningen; ADR-0021,
// aanvulling 2026-12-25); cucumber.mjs kiest met SCENARIOS=cluster.
// De keuze: per specificatie het scenario dat door de meeste lagen schrijft die alleen het cluster echt heeft (nginx
// met zijn grens op de body, de BFF achter de proxy, TLS naar postgres, https naar de objectopslag), liefst door
// werkplek en portaal allebei. Een tweede alleen voor een duidelijk ander pad. controleer-scenarios.ts bewaakt: elk
// scenario hier loopt via de browser, en elke specificatie met zo'n scenario heeft er minstens een en hoogstens twee.
export const IN_HET_CLUSTER: readonly string[] = [
  // aanvragen-en-beschikken.feature: de hele keten met de toets (Vlietdorp), en vaststellen zonder toets (Heuvelstad).
  'Vaststellen en bekendmaken: de inwoner krijgt de beschikking en de melding is afgerond',
  'In Heuvelstad stelt de besluitvormer vast zonder toets',
  // toewijzing-naar-aanbieder.feature: de ketenverzender in het cluster, tot de taak en het nieuwe bericht, en de
  // verstrekking in het portaal.
  'Na een afkeur verstuurt de consulent de toewijzing opnieuw',
  'De inwoner ziet dat zijn gegevens naar de aanbieder gingen',
  // bewaren-en-vernietigen.feature: de kaart op de zaak, en de vernietigingslijst met een akkoord als de app-rol.
  'Een melding die nog loopt, heeft geen categorie',
  'De teamleider geeft akkoord',
  // jeugdhulp-aanvragen.feature: van de aanvraag in het portaal tot het besluit, het bericht en de toewijzing.
  'Een toekenning van jeugdhulp vaststellen en bekendmaken',
  // bijzondere-bijstand-aanvragen.feature: aanvragen als de databaserol van Inkomen, en het besluit van de Raad in de eigen opslag.
  'Het besluit van de Raad voor Rechtsbijstand komt later',
  // bijzondere-bijstand-behandelen.feature: verdelen, oppakken en om stukken vragen als de databaserol van Inkomen, met het bericht in het portaal.
  'De gemeente vraagt om stukken die ontbreken',
  // bijzondere-bijstand-op-papier.feature: de brief met een scan door nginx en de BFF, en een aanvraag van een medewerker als de databaserol van Inkomen.
  'Een aanvraag voor bijzondere bijstand op papier aannemen, en vragen wat erin ontbreekt',
  // bijzondere-bijstand-besluiten.feature: vaststellen en bekendmaken als de databaserol van Inkomen, met het besluit in het portaal.
  'Een besluit over bijzondere bijstand vaststellen en bekendmaken',
  // bijzondere-bijstand-toekennen.feature: rekenen en vrijgeven als de databaserol van Inkomen, en het betaalproces tot de betaling is uitgevoerd.
  'Bijzondere bijstand toekennen, van de aanvraag tot de betaling',
  // bijzondere-bijstand-vernietigen.feature: de vernietigingslijst met een akkoord als de databaserol van Inkomen.
  'De teamleider van Inkomen geeft akkoord op het vernietigen van een dossier',
  // afwezigheid.feature: de app-rol schrijft in een tabel waar ze tot migratie 0076 alleen in las.
  'Een consulent die de teamleider afwezig meldt, krijgt geen nieuwe melding',
  // ander-team.feature: de toewijzing gaat eraf en het team verandert, als de app-rol.
  'Een teamleider draagt een melding over aan een ander team',
  // beheer.feature: een wijziging als de rol teambeheer.
  'Een beheerder maakt een consulent lid van een team',
  // inrichting.feature: het beheer leest tabellen waar het tot migratie 0078 geen recht op had.
  'Een beheerder ziet hoe de gemeente is ingericht',
  // inrichting.feature: vastleggen en intrekken als de rol teambeheer, met de rechten van migratie 0117.
  'Een beheerder trekt een wijziging van de ondertekening in voordat ze ingaat',
  // inrichting-goedkeuren.feature: twee personen na elkaar als de rol teambeheer, met de tabellen van migratie 0123.
  'Een goedkeurder keurt goed dat de toets over een maand uitgaat',
  // berichten-en-kennisgeving.feature: een bericht lezen en de voorkeur voor de kennisgeving schrijven.
  'De inwoner opent de ontvangstbevestiging bij de berichten',
  'De inwoner geeft een e-mailadres op voor de kennisgeving',
  // contactmoment.feature: vastleggen en registreren als melding.
  'Een contactmoment wordt een melding met de meldingsdatum van het contactmoment',
  // documenten.feature: de grootste body door nginx naar de objectopslag, en de inhoud terug als bijlage.
  'De consulent voegt een document toe; de inwoner ziet het pas na het vrijgeven',
  'Na het vrijgeven haalt de inwoner het document op',
  // herverdelen-aanvulling.feature
  'Na herverdelen kan de vorige consulent de melding niet meer inzien',
  // herverdelen.feature
  'Een teamleider herverdeelt een melding met een reden',
  // melden-in-het-portaal.feature: melden met het bericht, en de verdeling in de andere gemeente.
  'Wie instemt met berichten via het portaal, vindt de bevestiging bij de berichten',
  'In Heuvelstad komt een melding bij de consulent met de minste openstaande meldingen',
  // mijn-teams.feature
  'Een teamleider ziet het eigen team met de consulenten op naam',
  // overdragen.feature
  'Een teamleider draagt het werk van een consulent over aan een collega in het team',
  // reageren-op-het-verslag.feature: portaal schrijft, werkplek leest.
  'De laatste reactie telt, voor de inwoner en voor de consulent',
  // teamwerkvoorraad.feature: de lijst, en de scheiding tussen de gemeenten.
  'Een teamleider ziet de meldingen van het eigen team, ook als ze nog niet zijn toegewezen',
  'Een teamleider ziet in de teamwerkvoorraad niets van een andere gemeente',
  // toewijzen-en-verdelen.feature
  'Een teamleider wijst een melding zonder consulent toe, en de termijn verandert niet',
  // verslag-en-correctie.feature: verstrekken en lezen, en een correctie die een nieuwe versie wordt.
  'De consulent verstrekt een volledig verslag en de inwoner leest het in het portaal',
  'De consulent past het verslag aan en de inwoner ziet de nieuwe versie',
  // verslag-versies.feature
  'De consulent ziet wat er veranderde in de nieuwe versie',
  // waar-ligt-het-werk.feature
  'Een teamleider ziet per stap hoeveel zaken er liggen en hoelang de langst wachtende',
  // werkvoorraad.feature
  'Een consulent pakt een taak op',
  // wie-zag-mijn-gegevens.feature: leest de audit van werkplek, documenten en verslag.
  'Een document en het verstrekte verslag staan er ook bij',
  // zaak-voorbereiden.feature
  'De consulent bereidt het gesprek voor met alleen de eigen melding',
];
