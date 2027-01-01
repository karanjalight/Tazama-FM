/**
 * Which genres a song belongs to. A song filed under "business" or arriving
 * from a chart has no genre of its own, so it's read from the artist, the
 * words on the upload, and YouTube's own topics, in that order of trust.
 * Values are `lib/genres.ts` slugs. Pure.
 */
import { artistKey, leadArtist } from "./tidy";

const ARTISTS: Record<string, string> = {
  "gengetone": "Ethic Entertainment, Sailors, Mejja, Trio Mio, Ochungulo Family, Boondocks Gang, Exray Taniua, Exray, Mbuzi Gang, Fathermoh, Ssaru, Odi Wa Muranga, Ndovu Kuu, Zzero Sufuri, Maandy, VDJ Jones, Rekles",
  "arbantone": "Tipsy Gee, Lil Maina, Soundkraft, Gody Tennor, Kappy, YBW Smith, Sean MMG, Tipsygee",
  "kenyan-drill": "Wakadinali, Buruklyn Boyz, Scar Mkadinali, Domani Munga, Toxic Lyrikali, Ajay Buruklyn Boyz, Mr Right Buruklyn Boyz, Big Yasa, Sewersydaa, Boutross, Breeder LW",
  "hip-hop": "Khaligraph Jones, Octopizzo, Drake, Kendrick Lamar, J Cole, Kanye West, Eminem, 50 Cent, Jay-Z, Nas, Cardi B, Nicki Minaj, Doja Cat, Megan Thee Stallion, Nyashinski, Jua Cali",
  "trap": "Travis Scott, Future, Migos, Lil Baby, 21 Savage, Gunna, Young Thug, Playboi Carti, Moneybagg Yo",
  "uk-drill": "Central Cee, Headie One, Digga D",
  "drill": "Pop Smoke, Fivio Foreign",
  "bongo": "Diamond Platnumz, Harmonize, Zuchu, Rayvanny, Jay Melody, Marioo, Mbosso, Nandy, Alikiba, Ali Kiba, Jux, Darassa, Lava Lava, Ibraah, Abigail Chams, D Voice, Yammi, Lavalava, Phina, Whozu, Billnass",
  "afrobeats": "Burna Boy, Wizkid, Davido, Asake, Rema, Ayra Starr, Omah Lay, CKay, Tiwa Savage, Kizz Daniel, Fireboy DML, Joeboy, Ruger, Bnxn, Shallipopi, Seyi Vibez, Spyro, Chike, Oxlade, Victony, Yemi Alade, Mr Eazi, Olamide, Sauti Sol, Bien, Savara, Otile Brown, Nviiri The Storyteller, Bensoul, Njerae, Watendawili, Bahati, Arrow Bwoy, Willy Paul, Matata, Xenia Manasseh",
  "amapiano": "Kabza De Small, DJ Maphorisa, Tyler ICU, Uncle Waffles, Young Stunna, Focalistic, DBN Gogo, Mthunzi, Kelvin Momo, Vigro Deep, MFR Souls, Nkosazana Daughter, Daliwonga, Scotts Maphuma, Sir Trill, Ami Faku, TitoM, Yuppe, Kamo Mphela",
  "afro-house": "Black Coffee, Zakes Bantwini, Shimza, Caiiro, Da Capo, Enoo Napa, Prince Kaybee, Themba, Master KG",
  "kenyan-gospel": "Guardian Angel, Mercy Masika, Size 8, Christina Shusho, Eunice Njeri, Evelyn Wanjiru, Kestin Mbogo, Bella Kombo, Joel Lwaga, Paul Clement, Zabron Singers, Walter Chilambo, Israel Mbonyi, Rehema Simfukwe, Gloria Muliro, Solomon Mkubwa, Reuben Kigame",
  "gospel": "Sinach, Nathaniel Bassey, Mercy Chinwo, Kirk Franklin, Maverick City, CeCe Winans, Tasha Cobbs Leonard, Joe Mettle, Moses Bliss, Dunsin Oyekan, Hillsong Worship, Elevation Worship, Tye Tribbett",
  "rhumba": "Koffi Olomide, Fally Ipupa, Ferre Gola, Franco, Madilu System, Mbilia Bel, Papa Wemba, Awilo Longomba, Werrason, Les Wanyika, Samba Mapangala, Innoss B, Innossb",
  "benga": "DO Misiani, Daniel Owino Misiani, Prince Indah, Emma Jalamo, Musa Juma, Tony Nyadundo, Osito Kalle, John Junior, Elisha Toto, Okatch Biggy",
  "mugithi": "Samidoh, Mike Rua, Joyce Wamama, Salim Junior, Kigooco, Waithaka Wa Jane, Karangu Wa Muraya, Jose Gatutura, Ayrosh",
  "reggae": "Bob Marley, Jimmy Cliff, Lucky Dube, Burning Spear, Steel Pulse, UB40, Chronixx, Protoje, Damian Marley, Peter Tosh, Gregory Isaacs, Dennis Brown, Alpha Blondy, Culture, Israel Vibration, Morgan Heritage",
  "reggae-dancehall": "Sean Paul, Vybz Kartel, Popcaan, Shaggy, Beenie Man, Buju Banton, Konshens, Spice, Masicka, Shenseea, Alkaline, Mavado, Elephant Man",
  "rnb": "Chris Brown, SZA, Usher, Beyonce, Rihanna, Brent Faiyaz, Summer Walker, Giveon, Tems, Ne-Yo, Alicia Keys, Trey Songz, Bryson Tiller, H.E.R., Kehlani, Khalid, Daniel Caesar",
  "pop": "Taylor Swift, Sabrina Carpenter, Benson Boone, Billie Eilish, Dua Lipa, Ed Sheeran, Ariana Grande, Justin Bieber, Bruno Mars, Lady Gaga, The Weeknd, Adele, Tate McRae, Chappell Roan, Olivia Rodrigo, Miley Cyrus, Harry Styles",
  "country": "Morgan Wallen, Luke Combs, Zach Bryan, Kenny Rogers, Dolly Parton, Chris Stapleton, Don Williams, Shaboozey, Jelly Roll",
  "rock": "Eagles, Queen, Coldplay, Imagine Dragons, Linkin Park, Nirvana, AC/DC, Guns N Roses",
};

const BY_ARTIST = new Map<string, string>();
for (const [genre, names] of Object.entries(ARTISTS)) {
  for (const n of names.split(", ")) BY_ARTIST.set(artistKey(n), genre);
}

/** True for a name on the list above. */
export function isKnownArtist(key: string): boolean {
  return BY_ARTIST.has(key);
}

const WORDS: [RegExp, string][] = [
  [/\bama ?piano|amapiano\b/i, "amapiano"],
  [/gengetone/i, "gengetone"],
  [/\barbantone\b/i, "arbantone"],
  [/bongo ?fl(a|e)va|\bbongo\b|tanzania/i, "bongo"],
  [/kenyan? drill|nairobi drill/i, "kenyan-drill"],
  [/uk drill/i, "uk-drill"],
  [/\bdrill\b/i, "drill"],
  [/kenyan? gospel|swahili (gospel|worship)|nyimbo za (injili|kristo)/i, "kenyan-gospel"],
  [/gospel|worship|praise|hymn/i, "gospel"],
  [/rh?umba|lingala|soukous|ndombolo/i, "rhumba"],
  [/\bbenga\b|ohangla/i, "benga"],
  [/mugithi|kikuyu/i, "mugithi"],
  [/afro ?house/i, "afro-house"],
  [/\bgqom\b/i, "gqom"],
  [/afro ?beats?|afro ?pop|naija/i, "afrobeats"],
  [/dancehall|ragga/i, "reggae-dancehall"],
  [/\breggae\b|\broots\b/i, "reggae"],
  [/reggaeton/i, "reggaeton"],
  [/r ?& ?b|\brnb\b/i, "rnb"],
  [/\btrap\b/i, "trap"],
  [/hip ?-?hop|\brap\b/i, "hip-hop"],
  [/lo-?fi/i, "lofi"],
  [/\bjazz\b/i, "jazz"],
  [/\bcountry\b/i, "country"],
  [/\bphonk\b/i, "phonk"],
  [/deep house|house music/i, "house"],
  [/\btechno\b/i, "techno"],
];

const TOPICS: Record<string, string> = {
  Hip_hop_music: "hip-hop",
  Rhythm_and_blues: "rnb",
  Soul_music: "rnb",
  Christian_music: "gospel",
  Reggae: "reggae",
  Pop_music: "pop",
  Rock_music: "rock",
  Country_music: "country",
  Jazz: "jazz",
  Electronic_music: "electronic",
  Classical_music: "classical",
};

/** Labels for where a song came from, not how it sounds. */
const NOT_A_GENRE = new Set(["business", "charts", "community", "recent", ""]);
export const isRealGenre = (g: string) => !NOT_A_GENRE.has(g);

export interface TagInput {
  title: string;
  artist: string | null;
  channel?: string | null;
  genre?: string;
  /** The uploader's own keywords. */
  keywords?: string[];
  /** YouTube topic links, e.g. https://en.wikipedia.org/wiki/Hip_hop_music */
  topics?: string[];
}

/** Up to three genres, most trusted first. */
export function inferTags(input: TagInput): string[] {
  const out: string[] = [];
  const add = (g?: string) => {
    if (g && !out.includes(g)) out.push(g);
  };
  add(BY_ARTIST.get(artistKey(leadArtist(input.artist ?? ""))));
  add(BY_ARTIST.get(artistKey(input.channel ?? null)));
  for (const [re, g] of WORDS) if (re.test(input.title)) add(g);
  if (input.genre && isRealGenre(input.genre)) add(input.genre);
  // Keywords are spammy ("afrobeats, amapiano, drake, 2026"): only when unsure.
  if (out.length === 0) {
    const words = (input.keywords ?? []).join(" ");
    for (const [re, g] of WORDS) if (re.test(words)) add(g);
  }
  for (const t of input.topics ?? []) add(TOPICS[t.split("/").pop() ?? ""]);
  return out.slice(0, 3);
}
