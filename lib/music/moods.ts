/** What the hour sounds like: a headline, and genres to lean towards. Pure. */
export interface Mood {
  title: string;
  line: string;
  genres: Set<string>;
  /** Two-stop colours for the banner. */
  colors: readonly [string, string];
}

const mood = (title: string, line: string, colors: readonly [string, string], genres: string): Mood => ({
  title, line, colors, genres: new Set(genres.split(" ")),
});

const PARTY = "gengetone arbantone amapiano afrobeats reggae-dancehall kenyan-drill bongo trap hip-hop afro-house";
const MOODS = {
  sunday: mood("Easy does it, Sunday", "Warm songs for a slow day", ["#8a5200", "#e3a02c"], "gospel kenyan-gospel rnb reggae jazz rhumba afro-soul country"),
  morning: mood("Start loud, smile early", "Songs to get you out of the door", ["#c93c14", "#f5803e"], "afrobeats pop gospel kenyan-gospel reggae bongo rnb"),
  day: mood("Keep the good songs coming", "Made to carry you through the day", ["#1553b6", "#3d9be9"], "afrobeats bongo pop hip-hop reggae rnb amapiano"),
  evening: mood("Your evening, turned up", "Work’s done. Press play", ["#a81e4d", "#ee6b86"], "amapiano afrobeats rnb bongo reggae-dancehall hip-hop gengetone"),
  weekend: mood("The weekend starts here", "Big songs, no skips", ["#6b2bb0", "#e0569b"], PARTY),
  night: mood("Late night, just you and the music", "Slower, deeper, closer", ["#1b2a6b", "#6b5be0"], "rnb lofi afro-house jazz afro-soul amapiano chill"),
};

/** @param day 0 is Sunday. */
export function moodFor(hour: number, day: number): Mood {
  if (hour < 5) return day === 0 || day === 6 ? MOODS.weekend : MOODS.night;
  if ((day === 5 || day === 6) && hour >= 17) return MOODS.weekend;
  if (day === 0) return hour >= 22 ? MOODS.night : MOODS.sunday;
  if (hour < 11) return MOODS.morning;
  if (hour < 17) return MOODS.day;
  return hour < 22 ? MOODS.evening : MOODS.night;
}

/** Hour and weekday where the listener is. */
export function localTime(now: Date, timeZone: string): { hour: number; day: number } {
  const read = (tz: string) => {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    return { hour: Number(get("hour")), day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday")) };
  };
  try {
    return read(timeZone);
  } catch {
    return read("Africa/Nairobi");
  }
}

export function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return "Good morning";
  return hour >= 12 && hour < 17 ? "Good afternoon" : "Good evening";
}
