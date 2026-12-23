/** Kody tematyki ze starszych importów – w rejestrach i na wydrukach pokazujemy ich znaczenie, nie kod. */
const LEGACY_TOPIC_LABELS: Record<string, string> = {
  inne: "",
  alkohol: "Profilaktyka uzależnień – alkohol",
  czerniak_uv: "Profilaktyka czerniaka i ochrona przed UV",
  higiena: "Higiena osobista i profilaktyka zakażeń",
  narkotyki: "Profilaktyka uzależnień – narkotyki i NSP",
  szczepienia_zakazne: "Szczepienia ochronne i choroby zakaźne",
  tyton: "Profilaktyka uzależnień – tytoń",
  wzw: "Profilaktyka WZW",
  zdrowe_zeby: "Higiena jamy ustnej i zdrowe żywienie",
  zywienie_i_aktywnosc: "Zdrowe żywienie i aktywność fizyczna",
};

/** Tematyka do pokazania użytkownikowi; „inne” nic nie mówi, więc daje pusty tekst. */
export function topicText(topic: string | null | undefined): string {
  const text = (topic ?? "").trim();
  return LEGACY_TOPIC_LABELS[text] ?? (/^[a-z0-9]+(_[a-z0-9]+)+$/.test(text) ? text.replace(/_/g, " ") : text);
}
