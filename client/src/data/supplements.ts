// A static, hand-written reference of common vitamins/minerals/supplements
// — purely informational ("just out of interest"), shipped with the app
// bundle. No runtime AI calls or external lookups: this is fixed content,
// not personalized advice, and not a substitute for medical guidance.
export interface SupplementInfo {
  name: string;
  aliases: string[]; // lowercase alternate names used to match a logged entry
  category: 'vitamin' | 'mineral' | 'other';
  summary: string;
}

export const SUPPLEMENT_REFERENCE: SupplementInfo[] = [
  {
    name: 'D-vitamiini',
    aliases: ['d-vitamiini', 'vitamin d', 'd3', 'cholecalciferol'],
    category: 'vitamin',
    summary:
      'Tukee kalsiumin imeytymistä ja luuston terveyttä sekä osallistuu immuunijärjestelmän toimintaan. Suomessa auringonvalon vähäisyys talvisin on tyypillisin syy matalille tasoille.',
  },
  {
    name: 'C-vitamiini',
    aliases: ['c-vitamiini', 'vitamin c', 'askorbiinihappo'],
    category: 'vitamin',
    summary:
      'Antioksidantti, joka osallistuu kollageenin muodostukseen (iho, jänteet, verisuonet) ja parantaa kasviperäisen raudan imeytymistä samalla aterialla nautittuna.',
  },
  {
    name: 'B12-vitamiini',
    aliases: ['b12', 'b12-vitamiini', 'kobalamiini', 'cobalamin'],
    category: 'vitamin',
    summary:
      'Tarvitaan punasolujen muodostukseen ja hermoston toimintaan. Esiintyy luonnostaan vain eläinperäisissä tuotteissa, joten kasvissyöjien ja vegaanien kannattaa seurata saantia erikseen.',
  },
  {
    name: 'B6-vitamiini',
    aliases: ['b6', 'b6-vitamiini', 'pyridoksiini'],
    category: 'vitamin',
    summary: 'Osallistuu aminohappoaineenvaihduntaan ja hermoston välittäjäaineiden (mm. serotoniinin) muodostukseen.',
  },
  {
    name: 'Folaatti (B9)',
    aliases: ['folaatti', 'b9', 'foolihappo', 'folic acid', 'folate'],
    category: 'vitamin',
    summary:
      'Tarvitaan solujen jakautumiseen ja DNA:n muodostukseen. Erityisen tärkeä raskauden alkuvaiheessa hermostoputken kehitykselle.',
  },
  {
    name: 'A-vitamiini',
    aliases: ['a-vitamiini', 'vitamin a', 'retinoli'],
    category: 'vitamin',
    summary: 'Tärkeä näkökyvylle (erityisesti hämäränäkö), ihon uusiutumiselle ja immuunipuolustukselle.',
  },
  {
    name: 'E-vitamiini',
    aliases: ['e-vitamiini', 'vitamin e', 'tokoferoli'],
    category: 'vitamin',
    summary: 'Rasvaliukoinen antioksidantti, joka suojaa solukalvoja hapettumiselta.',
  },
  {
    name: 'K-vitamiini',
    aliases: ['k-vitamiini', 'vitamin k', 'k2', 'k1'],
    category: 'vitamin',
    summary:
      'Tarvitaan veren hyytymiseen ja osallistuu luuston aineenvaihduntaan. K2-muoto ohjaa kalsiumia luustoon verisuonten sijaan.',
  },
  {
    name: 'Rauta',
    aliases: ['rauta', 'iron', 'ferrosulfaatti'],
    category: 'mineral',
    summary:
      'Osa hemoglobiinia, joka kuljettaa happea veressä. Puute on yleinen erityisesti kuukautisia saavilla ja voi aiheuttaa väsymystä. Imeytyy parhaiten C-vitamiinin kanssa, huonommin kahvin/teen kanssa.',
  },
  {
    name: 'Magnesium',
    aliases: ['magnesium', 'magnesium citrate', 'magnesiumsitraatti'],
    category: 'mineral',
    summary:
      'Osallistuu yli 300 entsyymireaktioon, mukaan lukien lihasten ja hermoston toimintaan sekä energia-aineenvaihduntaan. Usein käytetty unen ja lihaskrampit-yhteyden vuoksi.',
  },
  {
    name: 'Sinkki',
    aliases: ['sinkki', 'zinc'],
    category: 'mineral',
    summary: 'Tärkeä immuunipuolustukselle, haavojen paranemiselle ja proteiinisynteesille.',
  },
  {
    name: 'Kalsium',
    aliases: ['kalsium', 'calcium'],
    category: 'mineral',
    summary:
      'Rakentaa luustoa ja hampaita, osallistuu myös lihassupistuksiin ja hermoimpulssien välitykseen. Kilpailee raudan kanssa imeytymisestä, jos otetaan samaan aikaan.',
  },
  {
    name: 'Kalium',
    aliases: ['kalium', 'potassium'],
    category: 'mineral',
    summary: 'Säätelee nestetasapainoa ja on tärkeä hermoimpulssien ja lihassupistusten (mukaan lukien sydän) kannalta.',
  },
  {
    name: 'Jodi',
    aliases: ['jodi', 'iodine'],
    category: 'mineral',
    summary: 'Välttämätön kilpirauhashormonien tuotannolle, jotka säätelevät aineenvaihduntaa.',
  },
  {
    name: 'Seleeni',
    aliases: ['seleeni', 'selenium'],
    category: 'mineral',
    summary: 'Antioksidanttientsyymien osa, tukee myös kilpirauhasen toimintaa ja immuunipuolustusta.',
  },
  {
    name: 'Kreatiini',
    aliases: ['kreatiini', 'creatine', 'creatine monohydrate', 'kreatiinimonohydraatti'],
    category: 'other',
    summary:
      'Yksi tutkituimmista urheilulisistä. Lisää lihasten fosfokreatiinivarastoja, mikä voi parantaa suorituskykyä lyhyissä, maksimaalisissa ponnistuksissa (esim. voimaharjoittelu) ja tukea lihasmassan kasvua pidemmällä aikavälillä.',
  },
  {
    name: 'Omega-3 (kalaöljy)',
    aliases: ['omega-3', 'omega 3', 'kalaöljy', 'fish oil', 'epa', 'dha'],
    category: 'other',
    summary:
      'Monityydyttymättömät rasvahapot (EPA ja DHA), joita saadaan erityisesti rasvaisesta kalasta. Tukevat sydän- ja verisuoniterveyttä sekä aivojen toimintaa.',
  },
  {
    name: 'Proteiinijauhe',
    aliases: ['proteiinijauhe', 'protein powder', 'whey', 'hera', 'kasviproteiini'],
    category: 'other',
    summary:
      'Kätevä tapa täydentää päivän proteiinin saantia, erityisesti treenin jälkeen lihasten palautumisen ja kasvun tueksi — toimii ravitsemuksellisesti kuten muukin ruoan proteiini.',
  },
  {
    name: 'Kofeiini',
    aliases: ['kofeiini', 'caffeine'],
    category: 'other',
    summary:
      'Piristää keskushermostoa ja voi parantaa koettua vireyttä sekä fyysistä suorituskykyä lyhytkestoisesti. Vaikutus ja sietokyky vaihtelevat paljon yksilöittäin.',
  },
  {
    name: 'Probiootit',
    aliases: ['probiootit', 'probiotics', 'maitohappobakteerit'],
    category: 'other',
    summary: 'Eläviä mikrobeja, joiden tavoite on tukea suoliston bakteerikannan tasapainoa ja ruoansulatusta.',
  },
  {
    name: 'Melatoniini',
    aliases: ['melatoniini', 'melatonin'],
    category: 'other',
    summary:
      'Kehon oma "pimeän hormoni", joka säätelee vuorokausirytmiä. Lisänä käytetään usein nukahtamisen helpottamiseen, esim. aikaerorasituksessa tai epäsäännöllisen unirytmin yhteydessä.',
  },
  {
    name: 'Multivitamiini',
    aliases: ['multivitamiini', 'multivitamin'],
    category: 'other',
    summary:
      'Useamman vitamiinin ja/tai kivennäisaineen yhdistelmävalmiste, tarkoitettu täydentämään ruokavaliota laaja-alaisesti yhden yksittäisen puutteen kohdentamisen sijaan.',
  },
];

export function findSupplementInfo(name: string): SupplementInfo | undefined {
  const needle = name.trim().toLowerCase();
  if (!needle) return undefined;
  return SUPPLEMENT_REFERENCE.find(
    (s) => s.name.toLowerCase() === needle || s.aliases.some((a) => a === needle || needle.includes(a))
  );
}
