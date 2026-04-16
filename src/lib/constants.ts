/** Local proxy base — all client requests go here, not directly to Pulselive */
export const API_BASE = "/api/motogp";

/** Polling intervals in ms */
export const LIVE_TIMING_POLL_MS = 5_000;
export const CLASSIFICATION_POLL_MS = 30_000;

/** Request queue spacing in ms */
export const REQUEST_SPACING_MS = 500;

/** Season picker range (per C-010) */
export const MIN_SEASON_YEAR = 2020;

/** Circuit coordinates for Overpass queries — keyed by full API circuit name */
export const CIRCUIT_COORDS: Record<string, { lat: number; lon: number }> = {
  "Autodromo Internazionale del Mugello": { lat: 43.9975, lon: 11.3714 },
  "Circuit de Barcelona-Catalunya": { lat: 41.57, lon: 2.2611 },
  "Sachsenring": { lat: 50.7911, lon: 12.6872 },
  "TT Circuit Assen": { lat: 52.9619, lon: 6.5228 },
  "Silverstone Circuit": { lat: 52.0786, lon: -1.0169 },
  "Red Bull Ring - Spielberg": { lat: 47.2197, lon: 14.7647 },
  "Misano World Circuit Marco Simoncelli": { lat: 43.9616, lon: 12.6849 },
  "Petronas Sepang International Circuit": { lat: 2.7603, lon: 101.7383 },
  "Mobility Resort Motegi": { lat: 36.5322, lon: 140.2272 },
  "Phillip Island": { lat: -38.4994, lon: 145.2319 },
  "Circuit Ricardo Tormo": { lat: 39.4873, lon: -0.6312 },
  "Lusail International Circuit": { lat: 25.4876, lon: 51.4523 },
  "Circuit Of The Americas": { lat: 30.1328, lon: -97.6411 },
  "Le Mans": { lat: 47.9567, lon: 0.2074 },
  "Circuito de Jerez - Ángel Nieto": { lat: 36.7083, lon: -6.0344 },
  "Autódromo Internacional do Algarve": { lat: 37.2289, lon: -8.6267 },
  "Pertamina Mandalika Circuit": { lat: -8.8958, lon: 116.3339 },
  "Chang International Circuit": { lat: 14.9508, lon: 103.0856 },
  "MotorLand Aragón": { lat: 40.9822, lon: -0.3456 },
  "Autódromo Internacional de Goiânia - Ayrton Senna": { lat: -16.6869, lon: -49.2648 },
  "Balaton Park Circuit": { lat: 46.7489, lon: 17.6681 },
  "Automotodrom Brno": { lat: 49.2036, lon: 16.4367 },
};

/**
 * Official MotoGP broadcast team colors — sourced from the live timing feed.
 * Keyed by team name (including known variants across endpoints).
 */
export const TEAM_COLORS: Record<string, { color: string; textColor: string }> = {
  // Aprilia
  "Aprilia Racing":                         { color: "#5f259f", textColor: "#ffffff" },
  // Ducati
  "Ducati Lenovo Team":                     { color: "#ad0000", textColor: "#ffffff" },
  "BK8 Gresini Racing MotoGP":             { color: "#9baee4", textColor: "#383838" },
  "Pertamina Enduro VR46 Racing Team":      { color: "#e1ff00", textColor: "#383838" },
  // Honda
  "Honda HRC Castrol":                      { color: "#e50000", textColor: "#ffffff" },
  "Honda HRC":                              { color: "#e50000", textColor: "#ffffff" },
  "Castrol Honda LCR":                      { color: "#fafafa", textColor: "#383838" },
  "Pro Honda LCR":                          { color: "#fafafa", textColor: "#383838" },
  "LCR Honda":                              { color: "#fafafa", textColor: "#383838" },
  // KTM
  "Red Bull KTM Factory Racing":            { color: "#ff7e27", textColor: "#383838" },
  "Red Bull KTM Tech3":                     { color: "#ff6600", textColor: "#ffffff" },
  // Yamaha
  "Monster Energy Yamaha MotoGP":           { color: "#0a2d82", textColor: "#ffffff" },
  "Monster Energy Yamaha MotoGP Team":      { color: "#0a2d82", textColor: "#ffffff" },
  "Prima Pramac Yamaha MotoGP":             { color: "#0046d3", textColor: "#ffffff" },
  // Aprilia satellite
  "Trackhouse MotoGP Team":                 { color: "#0086d6", textColor: "#ffffff" },
};

/** Resolve team color using the broadcast color map, with fallbacks */
export function resolveTeamColor(
  teamName: string | undefined,
  fallbackColor?: string,
): { color: string; textColor: string } {
  if (teamName && TEAM_COLORS[teamName]) {
    return TEAM_COLORS[teamName];
  }
  // Fuzzy match: check if any key is contained in the team name or vice versa
  if (teamName) {
    for (const [key, val] of Object.entries(TEAM_COLORS)) {
      if (teamName.includes(key) || key.includes(teamName)) {
        return val;
      }
    }
  }
  return { color: fallbackColor ?? "#444", textColor: "#ffffff" };
}
