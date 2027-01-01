/**
 * A real photo for every genre: its own where we have one, otherwise its
 * family's. Files are in public/genres. Photos are CC BY 2.0 (via Google's Open
 * Images), so the credits below must stay published at /photo-credits.
 */
import { genreFamily, resolveGenre } from "@/lib/genres";

export interface PhotoCredit {
  title: string;
  author: string;
  url: string;
}

export const PHOTO_CREDITS = {
  "afrobeats": {
    "title": "2010 US Open of Surfing - Weezer Concert",
    "author": "YoTuT",
    "url": "https://www.flickr.com/photos/yotut/4871873161"
  },
  "amapiano": {
    "title": "dj",
    "author": "Jenelle",
    "url": "https://www.flickr.com/photos/thrivingink/3576635407"
  },
  "house": {
    "title": "DJ-4",
    "author": "Naveen Kadam",
    "url": "https://www.flickr.com/photos/naveenkadamphotography/8360195051"
  },
  "afrohouse": {
    "title": "Starin at the Sun",
    "author": "Kellie",
    "url": "https://www.flickr.com/photos/kellieallen/8374056891"
  },
  "techno": {
    "title": "Neon Shangai",
    "author": "Franco Dal Molin",
    "url": "https://www.flickr.com/photos/orsorama/527367372"
  },
  "edm": {
    "title": "#DJ #EDM #music",
    "author": "Mano Ranjan M",
    "url": "https://www.flickr.com/photos/ranjanmano/16715410821"
  },
  "electronic": {
    "title": "Green Neon 1",
    "author": "flattop341",
    "url": "https://www.flickr.com/photos/flattop341/237658930"
  },
  "hiphop": {
    "title": "DSC07694",
    "author": "Jeremiah Owyang",
    "url": "https://www.flickr.com/photos/jeremiah_owyang/194339256"
  },
  "trap": {
    "title": "Emerging Sound Designers Learn Their Craft on Cutting-Edge Equipment",
    "author": "Vancouver Film School",
    "url": "https://www.flickr.com/photos/vancouverfilmschool/4285838467"
  },
  "drill": {
    "title": "Fels",
    "author": "SWARE.",
    "url": "https://www.flickr.com/photos/corsitt/3147636107"
  },
  "gengetone": {
    "title": "DLOW ASHE",
    "author": "Stuart Webster",
    "url": "https://www.flickr.com/photos/stuartwebster/4484684077"
  },
  "arbantone": {
    "title": "Graffiti Street",
    "author": "Ella Mullins",
    "url": "https://www.flickr.com/photos/stincodiporco/5832473984"
  },
  "phonk": {
    "title": "Neon fun with my car",
    "author": "bluesbby",
    "url": "https://www.flickr.com/photos/17367470@N05/21134631950"
  },
  "kenyandrill": {
    "title": "DJ EZ",
    "author": "Gareth Morton",
    "url": "https://www.flickr.com/photos/mrstigphotos/8134801509"
  },
  "rnb": {
    "title": "mu26Hmomoy",
    "author": "hmomoy",
    "url": "https://www.flickr.com/photos/53807034@N05/5511172613"
  },
  "soul": {
    "title": "For The Record",
    "author": "Schjelderup",
    "url": "https://www.flickr.com/photos/schjelderup/6972607615"
  },
  "pop": {
    "title": "Nine Inch Nails & Gary Numan, live at O2 Arena, London 15/07/2009",
    "author": "Luca De Santis",
    "url": "https://www.flickr.com/photos/lucadex/3727536975"
  },
  "rock": {
    "title": "Guitar",
    "author": "Heath Alseike",
    "url": "https://www.flickr.com/photos/99624358@N00/4327958655"
  },
  "metal": {
    "title": "Racionais MC's - Carioca Club - São Paulo",
    "author": "Carlos Varela",
    "url": "https://www.flickr.com/photos/c32/21257498149"
  },
  "jazz": {
    "title": "Dad on sax",
    "author": "Linus Larsson",
    "url": "https://www.flickr.com/photos/nossral/7774894262"
  },
  "blues": {
    "title": "Mini Harmonica Hohner",
    "author": "Luisa",
    "url": "https://www.flickr.com/photos/104100374@N07/15368006304"
  },
  "funk": {
    "title": "My modded Jazz Bass",
    "author": "Monsieur Gordon",
    "url": "https://www.flickr.com/photos/monsieurgordon/2403140972"
  },
  "disco": {
    "title": "CES 09: Beats by Dr. Dre & Monster Party - Turntable",
    "author": "Brian Solis",
    "url": "https://www.flickr.com/photos/briansolis/3179721385"
  },
  "highlife": {
    "title": "Encontro de Bonecos Gigantes de Silvio Botelho",
    "author": "Prefeitura de Olinda",
    "url": "https://www.flickr.com/photos/prefeituradeolinda/16536578076"
  },
  "kwaito": {
    "title": "CES 2010 - Boom Box!",
    "author": "Julie Jenson Bennett",
    "url": "https://www.flickr.com/photos/precipice-design/5223339012"
  },
  "country": {
    "title": "willie-guitar",
    "author": "thetripwirenyc",
    "url": "https://www.flickr.com/photos/8073591@N04/481416739"
  },
  "folk": {
    "title": "GH&S 'Melody-Uke' Resonator Banjolele",
    "author": "Lardy Fatboy",
    "url": "https://www.flickr.com/photos/125063549@N08/16419820906"
  },
  "gospel": {
    "title": "Worship at Morningview",
    "author": "Jason Wohlford",
    "url": "https://www.flickr.com/photos/wohlford/3474771251"
  },
  "choir": {
    "title": "MGS Choir at Kampong Kapor Methodist Church",
    "author": "Adrian Lim",
    "url": "https://www.flickr.com/photos/houseoflim/903685227"
  },
  "benga": {
    "title": "Lonely Guitar",
    "author": "J B",
    "url": "https://www.flickr.com/photos/lobsterstew/2262351718"
  },
  "mugithi": {
    "title": "Acoustic Guitar",
    "author": "François  Philipp",
    "url": "https://www.flickr.com/photos/frans16611/1242975480"
  },
  "rhumba": {
    "title": "My Drums!",
    "author": "Joshua Davis",
    "url": "https://www.flickr.com/photos/18092593@N03/2620170206"
  },
  "bongo": {
    "title": "African Drummer",
    "author": "Andrew Freeman",
    "url": "https://www.flickr.com/photos/ya4la/4192460073"
  },
  "reggae": {
    "title": "Paradise",
    "author": "Lyniel Sy",
    "url": "https://www.flickr.com/photos/lynielavasy/11748633343"
  },
  "dancehall": {
    "title": "More Breakdancing",
    "author": "Robert Swier",
    "url": "https://www.flickr.com/photos/swier/3905561491"
  },
  "reggaeton": {
    "title": "Tango",
    "author": "Calil Souza",
    "url": "https://www.flickr.com/photos/calilsouza/4075351138"
  },
  "lofi": {
    "title": "GRADOSR60+i pod  享受",
    "author": "lovesx-70",
    "url": "https://www.flickr.com/photos/yu_chuan/3196011358"
  },
  "ambient": {
    "title": "150411_0779",
    "author": "Guy Leech",
    "url": "https://www.flickr.com/photos/guyleech/5647907519"
  },
  "classical": {
    "title": "Musicality - 8",
    "author": "LiteWriting aka Loreen72",
    "url": "https://www.flickr.com/photos/flickrchickr/7852723570"
  },
  "piano": {
    "title": "Mother's Day Feelings",
    "author": "Ines Hegedus-Garcia",
    "url": "http://www.flickr.com/photos/23245739@N02/7191993948/"
  },
  "roots": {
    "title": "djembe",
    "author": "Kevin Walsh",
    "url": "https://www.flickr.com/photos/86624586@N00/10177151"
  },
  "taarab": {
    "title": "sanfona",
    "author": "Jean Marconi",
    "url": "https://www.flickr.com/photos/jmarconi/3414483730"
  }
} satisfies Record<string, PhotoCredit>;

type Photo = keyof typeof PHOTO_CREDITS;

const OWN: Record<string, Photo> = {
  "afro-house": "afrohouse", "hip-hop": "hiphop", "kenyan-drill": "kenyandrill", "kenyan-gospel": "choir",
  "afro-gospel": "choir", "uk-drill": "drill", "reggae-dancehall": "dancehall", "ohangla": "roots", "gqom": "house",
  "singeli": "dancehall", "highlife": "highlife", "hiplife": "highlife", "soukous": "benga", "kizomba": "reggaeton",
  "afro-soul": "rnb", "motown": "soul", "gnawa": "roots", "rai": "taarab", "ethio-jazz": "jazz", "smooth-jazz": "jazz",
  "bossa-nova": "mugithi", "flamenco": "country", "fado": "mugithi", "celtic-folk": "classical", "klezmer": "classical",
  "balkan-brass": "highlife", "chanson-francaise": "piano", "canzone-italiana": "taarab", "rebetiko": "mugithi",
  "genge": "kwaito", "kapuka": "kwaito", "west-coast-hip-hop": "kwaito", "southern-rap": "trap", "rage-rap": "trap",
  "indie-pop": "funk", "synthpop": "techno", "folk": "folk", "bluegrass": "folk", "blues": "blues", "chakacha": "bongo",
  "ambient": "ambient", "instrumental": "piano", "chill": "lofi", "dance": "edm",
};

const FAMILY: Record<string, Photo> = {
  "kenya-roots": "roots", gengetone: "gengetone", hiphop: "hiphop", gospel: "gospel", afrobeats: "afrobeats", amapiano: "amapiano",
  rnb: "rnb", rhumba: "rhumba", world: "taarab", jazz: "jazz", house: "house", edm: "edm", rock: "rock", disco: "disco", pop: "pop",
  country: "country", latin: "reggaeton", reggae: "reggae", techno: "techno", lofi: "lofi",
};

export function genrePhoto(value: string): string {
  const v = resolveGenre(value)?.value ?? value;
  const photo = OWN[v] ?? (v in PHOTO_CREDITS ? v : FAMILY[genreFamily(v) ?? ""]) ?? "pop";
  return `/genres/${photo}.webp`;
}
