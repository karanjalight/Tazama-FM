/**
 * YouTube titles are written for search, not for reading. This turns
 * `Burna Boy - Common Person [Official Music Video]` into a song title and an
 * artist, and says whether an upload is a song at all. Pure, no app imports.
 */

export type Kind = "song" | "mix" | "junk";

const NOISE =
  /official|video|audio|lyric|visuali[sz]er|\bhd\b|\bhq\b|\b4k\b|\bm\/?v\b|skiza|\bsms\b|\bdial\b|remaster|explicit|premiere|out now|clip|performance|prod\b|records\b|\b(19|20)\d\d\b/i;

const JUNK =
  /type beat|free beat|\bkaraoke\b|dance cover|dance video|choreograph|tutorial|reaction|how to (play|dance|make)|\btrailer\b|behind the scenes|full (movie|episode)|interview|#shorts|ringtone|sound effect|\bsped up\b|\bslowed\b|nightcore|8d audio|podcast|bharatanatyam|cover by|\(cover\)|guitar lesson|\bteaser\b|\bai (cover|music|generated|song)\b|bass boosted/i;

const MIX =
  /\bmix(tape|es)?\b(?!\))|\bmegamix\b|non-?stop|\bplaylist\b|compilation|greatest hits|best of\b|\bdj set\b|boiler room|\b\d+ ?(hours?|hrs?)\b|top \d+|\bvol(ume)?\.? ?\d+|full album|throwback (songs|hits)|all time hits|party songs/i;

/** Compilations, whatever their length. */
const LIST = /\btop \d+\b.*\b(songs|hits|tracks)\b|\b(songs|hits|music) (of|from) (the )?(19|20)?\d0s\b|\bbest\b.*\bsongs\b|\boldies\b|\bmashup\b/i;
/** Hints of a long upload, trusted only until YouTube tells us its length. */
const LONG = /\b(throwback|old ?skul|oldschool|relaxing|nostalgic|vintage|uplifting|radio|24\/7|live stream|tracks|beats)\b/i;

const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F1E6}-\u{1F1FF}]/gu;

/** Song, long DJ mix, or something nobody asked for. */
export function classify(title: string, seconds: number | null): Kind {
  if (JUNK.test(title)) return "junk";
  if (seconds !== null) {
    if (seconds < 60) return "junk";
    if (seconds > 660) return "mix";
    if (LIST.test(title)) return "mix";
    // A short upload called "… Mix" is usually a remix or an edit: a song.
    return "song";
  }
  const names = title.replace(/\b(ft|feat)\b.*$/i, "").split(",").length;
  return MIX.test(title) || LIST.test(title) || LONG.test(title) || names > 4 ? "mix" : "song";
}

/** "TrapMusicHDTV", "Best Lyrics": a channel that posts music, not an artist. */
export function isUploader(name: string | null): boolean {
  return !name || /^(t-?series|trap ?(city|nation)|lofi girl|chillhop.*|ncs|nocopyrightsounds|proximity|mrsuicidesheep|speed records)$|\b(tv|records|recordings|lyrics?|playlists?|songs|hits|melod\w+|channel|studios?|productions?|radio|audiomack|entertainment|promo|media|videos?|mashups?|remixes|worldstar\w*|nostalgia|greatest|best of)\b|hdtv|lyrics|musichd/i.test(name);
}

/** One spelling per artist, for comparing: "Wizkid VEVO" and "wizkid" match. */
export function artistKey(name: string | null): string {
  return (name ?? "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\s*-\s*topic$/, "")
    .replace(/vevo$/, "")
    .replace(/\b(official|music|channel|tv|kenya|records)\b/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

function cleanChannel(channel: string): string {
  const name = /vevo$/i.test(channel) ? channel.replace(/vevo$/i, "").replace(/([a-z])([A-Z])(?=[a-z])/g, "$1 $2") : channel;
  return name
    .replace(/\s*-\s*topic$/i, "")
    .replace(/\s+(official|music|channel|official channel)$/i, "")
    .replace(EMOJI, "")
    .trim();
}

function cleanTitle(raw: string): string {
  const kept = raw
    .replace(EMOJI, " ")
    .replace(/#[\p{L}\p{N}_]+/gu, " ")
    .replace(/[([{|]([^()[\]{}|]*)[)\]}|]/g, (whole, inner: string) => (NOISE.test(inner) ? " " : whole))
    // Ring-back codes and everything after them: "SMS SKIZA 8545380 to 811".
    .replace(/[([{|]?\s*\b(sms|skiza|dial)\b.*$/i, " ")
    .replace(/\bofficial\s*(hd|4k|music|lyrics?)?\s*(video|audio|visuali[sz]er)\b.*$/i, " ")
    .replace(/\b(lyrics?|music) video\b.*$/i, " ")
    .replace(/["“”]/g, "")
    .replace(/\s+/g, " ")
    .replace(/([\s|:,·~–—-]|\s\.)+$/g, "")
    .replace(/^[\s|:,·~–—-]+/g, "")
    // A bracket left open by the cuts above.
    .replace(/[([{]\s*$/, "")
    .trim();
  return kept || raw.trim();
}

const FEAT = /\s*[([]?\s*\b(?:ft|feat|featuring)\b\.?\s*.*$/i;
/** The first name in "Kabza De Small & Mthunzi" or "A x B". */
export function leadArtist(name: string): string {
  return name.replace(FEAT, "").split(/\s*(?:,|&|\bx\b|\+|;)\s*/i)[0].trim() || name.trim();
}

export interface Tidied {
  title: string;
  artist: string | null;
}

/**
 * @param isArtist true for a name we already know is an artist; it settles
 *   uploads written backwards ("Skelewu - Davido").
 */
export function tidyTrack(
  rawTitle: string,
  channel: string | null,
  kind: Kind = "song",
  isArtist: (key: string) => boolean = () => false,
): Tidied {
  const by = channel ? cleanChannel(channel) || channel : null;
  const whole = cleanTitle(rawTitle);
  if (kind === "mix") return { title: whole, artist: by };
  // "Song - Artist | Live in Lagos | Album": what follows the bar is packaging.
  const title = whole.split(/\s*(?:\||\/\/)\s*/)[0] || whole;

  const cut = /\s[-–—]\s/.exec(title) ?? /\s*[-–—]\s+/.exec(title);
  if (!cut || cut.index === 0) return { title, artist: by };
  const left = title.slice(0, cut.index).trim();
  const right = title.slice(cut.index + cut[0].length).trim();
  if (!left || !right || /^\W*$/.test(right)) return { title, artist: by };

  const l = artistKey(leadArtist(left));
  const r = artistKey(leadArtist(right));
  const c = artistKey(channel);
  const names = (k: string) => k.length > 1 && (isArtist(k) || (c.length > 2 && (c === k || c.includes(k))));
  // "Goodness of God (Live) - Jenn Johnson": only song titles carry brackets.
  const bracketed = /\((?!\s*(ft|feat))/i.test(left) && !/[([]/.test(right) && !/\b(ft|feat)\b/i.test(left);
  const backwards = !names(l) && (names(r) || bracketed);
  const [artist, song] = backwards ? [right, left] : [left, right];
  const name = artist.replace(FEAT, "").replace(/(?<=\S)\s*@\S+/g, "").replace(/^@/, "").trim() || artist;
  // The channel usually spells its own name better: "Busta 929", not "BUSTA 929".
  return { title: cleanTitle(song), artist: by && artistKey(name) === c && by !== by.toUpperCase() ? by : name };
}
