/**
 * Stały katalog grup odbiorców („Kto?”). Jest w każdej bazie od pierwszego uruchomienia; nazw i kodów się nie zmienia,
 * bo wskazują je działania. Każda grupa ma z góry określony wiersz w sprawozdaniu GIS i podział dorośli/dzieci.
 *
 * Nazwa trafia do opisu odbiorców („Uczniowie klas I-III - 25, Opiekunowie - 2”), więc nie może zawierać przecinka,
 * średnika, dwukropka, nawiasu ani liczb. Skróty i synonimy do wyszukiwania są w opisie.
 * Moduł bez zależności od magazynu danych – używa go też start bazy.
 */
export type GisAudience = "dzieci" | "młodzież" | "dorośli" | "seniorzy" | "kadra medyczna" | "ogół społeczeństwa";

export interface CatalogRecipientGroup {
  code: string;
  label: string;
  description?: string;
  category: string;
  gis: GisAudience;
  adult: boolean;
}

type Entry = [code: string, label: string, description?: string, overrides?: Partial<Pick<CatalogRecipientGroup, "gis" | "adult">>];
const section = (category: string, gis: GisAudience, adult: boolean, entries: Entry[]): CatalogRecipientGroup[] =>
  entries.map(([code, label, description, overrides]) => ({ code, label, description: description || undefined, category, gis, adult, ...overrides }));

export const RECIPIENT_GROUP_CATALOG: readonly CatalogRecipientGroup[] = [
  ...section("Dzieci", "dzieci", false, [
    ["dzieci", "Dzieci"],
    ["dzieci_mlodziez", "Dzieci i młodzież"],
    ["dzieci_mlodziez_szkolna", "Dzieci i młodzież szkolna"],
    ["dzieci_zlobki", "Dzieci w żłobkach i klubach dziecięcych", "maluchy, do 3 lat"],
    ["przedszkolaki", "Dzieci w wieku przedszkolnym", "przedszkolaki, 3-6 lat"],
    ["przedszkolaki_mlodsze", "Przedszkolaki z grup młodszych", "3-4 lata"],
    ["przedszkolaki_starsze", "Przedszkolaki z grup starszych", "5-6 lat"],
    ["dzieci_swietlica_szkolna", "Dzieci ze świetlic szkolnych"],
    ["dzieci_swietlica_srodowiskowa", "Dzieci ze świetlic środowiskowych", "placówki wsparcia dziennego"],
    ["wychowankowie_domow_dziecka", "Wychowankowie domów dziecka i pieczy zastępczej", "placówka opiekuńczo-wychowawcza"],
  ]),
  ...section("Szkoła podstawowa", "dzieci", false, [
    ["uczniowie", "Uczniowie", "szkoła, ogólnie"],
    ["uczniowie_sp", "Uczniowie szkół podstawowych", "SP, klasy 1-8"],
    ["uczniowie_klas_0", "Uczniowie klas zerowych", "kl. 0, zerówka, oddział przedszkolny"],
    ["uczniowie_klas_1_3", "Uczniowie klas I-III", "kl. 1-3, edukacja wczesnoszkolna, SP"],
    ["uczniowie_klas_4_6", "Uczniowie klas IV-VI", "kl. 4-6, SP"],
    ["uczniowie_klas_7_8", "Uczniowie klas VII-VIII", "kl. 7-8, SP"],
    ["uczniowie_klasy_1", "Uczniowie klasy I szkoły podstawowej", "kl. 1, SP"],
    ["uczniowie_klasy_2", "Uczniowie klasy II szkoły podstawowej", "kl. 2, SP"],
    ["uczniowie_klasy_3", "Uczniowie klasy III szkoły podstawowej", "kl. 3, SP"],
    ["uczniowie_klasy_4", "Uczniowie klasy IV szkoły podstawowej", "kl. 4, SP"],
    ["uczniowie_klasy_5", "Uczniowie klasy V szkoły podstawowej", "kl. 5, SP"],
    ["uczniowie_klasy_6", "Uczniowie klasy VI szkoły podstawowej", "kl. 6, SP"],
    ["uczniowie_klasy_7", "Uczniowie klasy VII szkoły podstawowej", "kl. 7, SP"],
    ["uczniowie_klasy_8", "Uczniowie klasy VIII szkoły podstawowej", "kl. 8, SP"],
    ["uczniowie_szkol_specjalnych", "Uczniowie szkół specjalnych i ośrodków szkolno-wychowawczych", "SOSW, ośrodek"],
    ["uczniowie_spe", "Uczniowie ze specjalnymi potrzebami edukacyjnymi", "SPE, integracja"],
    ["samorzad_uczniowski", "Członkowie samorządów uczniowskich"],
  ]),
  ...section("Młodzież i studenci", "młodzież", false, [
    ["mlodziez", "Młodzież"],
    ["uczniowie_ponadpodstawowe", "Uczniowie szkół ponadpodstawowych", "szkoła średnia"],
    ["uczniowie_liceum", "Uczniowie liceów ogólnokształcących", "LO, szkoła średnia"],
    ["uczniowie_technikum", "Uczniowie techników", "szkoła średnia"],
    ["uczniowie_branzowe", "Uczniowie szkół branżowych", "BS, zawodowa"],
    ["maturzysci", "Maturzyści", "klasy maturalne"],
    ["wychowankowie_internatow", "Wychowankowie internatów i burs"],
    ["wychowankowie_mow_mos", "Wychowankowie ośrodków wychowawczych i socjoterapii", "MOW, MOS"],
    ["uczestnicy_ohp", "Uczestnicy Ochotniczych Hufców Pracy", "OHP"],
    ["wolontariusze_szkolni", "Młodzi wolontariusze i liderzy młodzieżowi", "szkolne koła wolontariatu"],
    ["studenci", "Studenci", "szkoła wyższa", { adult: true }],
  ]),
  ...section("Wypoczynek i zajęcia pozaszkolne", "dzieci", false, [
    ["uczestnicy_polkolonii", "Uczestnicy półkolonii", "wakacje, ferie"],
    ["uczestnicy_kolonii", "Uczestnicy kolonii", "wakacje"],
    ["uczestnicy_obozow", "Uczestnicy obozów", "wakacje, obóz sportowy, harcerski"],
    ["uczestnicy_zimowisk", "Uczestnicy zimowisk i ferii", "ferie zimowe"],
    ["harcerze", "Harcerze i zuchy", "ZHP, ZHR"],
    ["kluby_sportowe", "Dzieci i młodzież z klubów sportowych", "sport"],
    ["zajecia_kultura", "Dzieci i młodzież z domów kultury i bibliotek", "zajęcia pozalekcyjne"],
  ]),
  ...section("Rodzice i opiekunowie", "dorośli", true, [
    ["opiekunowie", "Opiekunowie", "opiekun grupy, osoba towarzysząca"],
    ["rodzice_ogolnie", "Rodzice"],
    ["rodzice", "Rodzice i opiekunowie prawni", "wywiadówka"],
    ["rodzice_malych_dzieci", "Rodzice niemowląt i małych dzieci", "szczepienia, żłobek"],
    ["rodzice_nastolatkow", "Rodzice nastolatków", "HPV, uzależnienia"],
    ["kobiety_w_ciazy", "Kobiety w ciąży", "ciężarne, szkoła rodzenia"],
    ["rodziny_zastepcze", "Rodziny zastępcze i adopcyjne"],
    ["dziadkowie", "Dziadkowie", "babcia, dziadek", { gis: "seniorzy" }],
  ]),
  ...section("Kadra oświaty i wypoczynku", "dorośli", true, [
    ["nauczyciele", "Nauczyciele"],
    ["kadra_pedagogiczna", "Kadra pedagogiczna"],
    ["nauczyciele_przedszkoli", "Nauczyciele przedszkoli"],
    ["wychowawcy_klas", "Wychowawcy klas"],
    ["dyrektorzy", "Dyrektorzy szkół i placówek oświatowych"],
    ["dyrektorzy_przedszkoli", "Dyrektorzy przedszkoli i żłobków"],
    ["dyrektorzy_sp", "Dyrektorzy szkół podstawowych"],
    ["dyrektorzy_ponadpodstawowe", "Dyrektorzy szkół ponadpodstawowych"],
    ["koordynatorzy_szkolni", "Szkolni koordynatorzy programów edukacyjnych", "koordynator"],
    ["pedagodzy_psycholodzy", "Pedagodzy i psycholodzy szkolni"],
    ["personel_zlobkow", "Personel żłobków i klubów dziecięcych"],
    ["wychowawcy_wypoczynku", "Wychowawcy i kierownicy wypoczynku", "kolonie, półkolonie, obozy"],
    ["personel_kuchni", "Pracownicy kuchni i stołówek szkolnych", "intendent, kucharka"],
    ["personel_obslugi_szkol", "Pracownicy administracji i obsługi szkół"],
  ]),
  ...section("Ochrona zdrowia", "kadra medyczna", true, [
    ["kadra_medyczna", "Pracownicy ochrony zdrowia", "personel medyczny"],
    ["lekarze", "Lekarze", "POZ, szpital"],
    ["pielegniarki_polozne", "Pielęgniarki i położne"],
    ["pielegniarki_szkolne", "Pielęgniarki i higienistki szkolne", "medycyna szkolna"],
    ["ratownicy", "Ratownicy medyczni"],
    ["farmaceuci", "Farmaceuci", "apteka"],
    ["fizjoterapeuci", "Fizjoterapeuci i rehabilitanci"],
    ["studenci_medyczni", "Studenci i uczniowie kierunków medycznych"],
  ]),
  ...section("Pacjenci i osoby ze szczególnymi potrzebami", "dorośli", true, [
    ["pacjenci", "Pacjenci"],
    ["pacjenci_przychodni", "Pacjenci przychodni", "POZ"],
    ["pacjenci_szpitali", "Pacjenci szpitali"],
    ["osoby_z_cukrzyca", "Osoby z cukrzycą", "diabetycy, koło diabetyków"],
    ["osoby_przewlekle_chore", "Osoby przewlekle chore"],
    ["osoby_z_nadwaga", "Osoby z nadwagą i otyłością"],
    ["osoby_z_niepelnosprawnosciami", "Osoby z niepełnosprawnościami", "warsztat terapii zajęciowej, WTZ, ŚDS"],
    ["osoby_palace", "Osoby palące tytoń", "papierosy, e-papierosy"],
    ["osoby_uzaleznione", "Osoby uzależnione i ich bliscy", "terapia, AA"],
    ["krwiodawcy", "Honorowi dawcy krwi", "krwiodawcy, HDK"],
    ["osoby_bezdomne", "Osoby w kryzysie bezdomności", "schronisko, noclegownia"],
    ["klienci_pomocy_spolecznej", "Klienci pomocy społecznej", "OPS, CUS, PCPR"],
    ["osadzeni", "Osoby pozbawione wolności", "zakład karny, areszt"],
    ["cudzoziemcy", "Cudzoziemcy i uchodźcy", "migranci, Ukraina"],
  ]),
  ...section("Dorośli", "dorośli", true, [
    ["dorosli", "Dorośli"],
    ["kobiety", "Kobiety", "profilaktyka raka piersi, szyjki macicy"],
    ["mezczyzni", "Mężczyźni", "profilaktyka raka prostaty"],
    ["sluchacze_szkol_dla_doroslych", "Słuchacze szkół policealnych i dla dorosłych"],
    ["osoby_bezrobotne", "Osoby bezrobotne", "PUP, urząd pracy"],
    ["rolnicy", "Rolnicy", "KRUS"],
    ["kola_gospodyn", "Członkinie kół gospodyń wiejskich", "KGW"],
    ["grzybiarze", "Grzybiarze", "grzybobranie"],
    ["dzialkowcy", "Działkowcy i ogrodnicy", "ROD, kleszcze"],
    ["wlasciciele_zwierzat", "Właściciele zwierząt", "wścieklizna"],
  ]),
  ...section("Seniorzy", "seniorzy", true, [
    ["seniorzy", "Seniorzy", "osoby starsze"],
    ["sluchacze_utw", "Słuchacze uniwersytetów trzeciego wieku", "UTW"],
    ["kluby_seniora", "Członkowie klubów seniora", "Senior+"],
    ["mieszkancy_dps", "Mieszkańcy domów pomocy społecznej", "DPS"],
    ["uczestnicy_dziennych_domow", "Uczestnicy dziennych domów seniora", "Senior+"],
    ["emeryci", "Członkowie związków emerytów i rencistów"],
  ]),
  ...section("Zakłady pracy, służby i instytucje", "dorośli", true, [
    ["pracownicy_zakladow", "Pracownicy zakładów pracy"],
    ["pracodawcy", "Pracodawcy i przedsiębiorcy"],
    ["pracownicy_gastronomii", "Pracownicy gastronomii", "restauracje, catering"],
    ["pracownicy_handlu", "Pracownicy handlu i sklepów spożywczych"],
    ["pracownicy_produkcji_zywnosci", "Pracownicy produkcji żywności"],
    ["pracownicy_salonow", "Pracownicy salonów fryzjerskich i kosmetycznych", "tatuaż"],
    ["pracownicy_hoteli", "Pracownicy hoteli i bazy noclegowej", "agroturystyka"],
    ["przedstawiciele_instytucji", "Przedstawiciele instytucji i samorządów", "JST"],
    ["pracownicy_urzedow", "Pracownicy urzędów", "gmina, starostwo"],
    ["radni_soltysi", "Radni i sołtysi"],
    ["pracownicy_pomocy_spolecznej", "Pracownicy pomocy społecznej", "OPS, PCPR, DPS"],
    ["policjanci", "Policjanci i strażnicy miejscy"],
    ["strazacy", "Strażacy", "PSP, OSP"],
    ["zolnierze", "Żołnierze", "wojsko, WOT"],
    ["sluzba_wiezienna", "Funkcjonariusze służby więziennej"],
    ["organizacje_pozarzadowe", "Przedstawiciele organizacji pozarządowych", "NGO, stowarzyszenia, fundacje"],
    ["pracownicy_kultury", "Pracownicy bibliotek i domów kultury"],
    ["parafie", "Duchowni i wspólnoty parafialne", "kościół"],
    ["media", "Przedstawiciele mediów lokalnych", "dziennikarze"],
    ["pracownicy_inspekcji", "Pracownicy Inspekcji Sanitarnej", "PSSE, WSSE"],
  ]),
  ...section("Ogół społeczeństwa", "ogół społeczeństwa", true, [
    ["ogolnospoleczna", "Ogół społeczeństwa"],
    ["mieszkancy_powiatu", "Mieszkańcy powiatu"],
    ["mieszkancy_gminy", "Mieszkańcy gminy", "miasto, wieś"],
    ["spolecznosc_lokalna", "Społeczność lokalna"],
    ["rodziny_z_dziecmi", "Rodziny z dziećmi", "piknik rodzinny"],
    ["uczestnicy_imprez", "Uczestnicy festynów i imprez plenerowych", "stoisko, piknik"],
    ["uczestnicy_targow", "Uczestnicy targów i dni otwartych"],
    ["uczestnicy_wydarzen_sportowych", "Uczestnicy wydarzeń sportowych", "bieg, zawody"],
    ["turysci", "Turyści i wczasowicze", "kąpielisko"],
    ["podrozni", "Kierowcy i podróżni", "dworzec"],
    ["internauci", "Internauci", "social media, strona www"],
    ["odbiorcy_mediow", "Odbiorcy mediów", "prasa, radio, telewizja"],
  ]),
];

const nameKey = (value: string) => value.replace(/[–—]/g, "-").replace(/\s+/g, " ").trim().toLocaleLowerCase("pl");
const byName = new Map(RECIPIENT_GROUP_CATALOG.map((group) => [nameKey(group.label), group]));
const byCode = new Map(RECIPIENT_GROUP_CATALOG.map((group) => [group.code, group]));

export const catalogGroupByName = (name: string | null | undefined): CatalogRecipientGroup | undefined => byName.get(nameKey(name ?? ""));
export const catalogGroupByCode = (code: string | null | undefined): CatalogRecipientGroup | undefined => byCode.get((code ?? "").trim());

const ID_PREFIX = "rg_";
export const catalogGroupId = (group: Pick<CatalogRecipientGroup, "code">): string => `${ID_PREFIX}${group.code}`;
/** Pozycja słownika pochodząca z katalogu: nazwy, kodu ani istnienia nie da się zmienić. */
export const isCatalogGroupId = (id: string | undefined): boolean => Boolean(id?.startsWith(ID_PREFIX) && byCode.has(id.slice(ID_PREFIX.length)));

/** Pozycje katalogu, których brakuje w słowniku. Grupa o tej samej nazwie albo kodzie już jest – zostaje dotychczasowa. */
export function missingCatalogGroups(existing: ReadonlyArray<{ id: string; dictType: string; code: string; label: string }>): CatalogRecipientGroup[] {
  const groups = existing.filter((item) => item.dictType === "recipientGroup");
  const codes = new Set(groups.map((item) => nameKey(item.code)));
  const labels = new Set(groups.map((item) => nameKey(item.label)));
  return RECIPIENT_GROUP_CATALOG.filter((group) => !codes.has(group.code) && !labels.has(nameKey(group.label)));
}

/** Dorosły odbiorca (podział dorośli/dzieci w zestawieniach wakacyjnych); nazwy spoza katalogu po słowach kluczowych. */
export function isAdultRecipient(name: string | null | undefined): boolean {
  const known = catalogGroupByName(name);
  if (known) return known.adult;
  return /rodzic|opiekun|kadra|nauczyciel|dorosli|senior|media|przedstawiciel|pracownik|instytucj/.test(
    String(name ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  );
}
