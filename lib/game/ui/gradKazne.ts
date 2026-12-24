import type { GradskiPrekrsaj } from "../grad/sudija";

/**
 * Kazna za gradski prekršaj: slug iz `data/kazne.json`, po tekstu zakona
 * (Sl. list CG 111/2026). Isto pravilo kao `PENALTY_REF` stare igre: `null`
 * znači da nema jedne kazne koja bi se tačno navela — bolje bez kazne nego sa
 * približnom.
 */

/** Ograničenje do kojeg je put sigurno u naselju [km/h] — preko njega se stepen ne pogađa. */
const NASELJE_DO = 50;

/** Stepen prekoračenja u naselju: do koliko [km/h] preko ograničenja važi koja kazna. */
const STEPENI: readonly (readonly [number, string])[] = [
  [10, "brzina-do-10-km-h"],
  [20, "brzina-10-20-km-h"],
  [30, "brzina-20-30-km-h"],
  [50, "brzina-30-50-km-h"],
  [60, "brzina-50-60-km-h"],
  [69, "brzina-60-70-km-h"],
  [Infinity, "brzina-preko-70-u-naselju-90-van-naselja"],
];

function kaznaBrzine(brzina: number, ogranicenje: number): string {
  // U naselju i van njega stepeni nisu isti, a igra zna samo ograničenje: iznad
  // 50 se navodi opšta stavka sa cijelim rasponom.
  if (!(ogranicenje <= NASELJE_DO)) return "brzina";
  const preko = brzina - ogranicenje;
  return STEPENI.find(([do_]) => preko <= do_)![1];
}

export function kaznaPrekrsaja(p: GradskiPrekrsaj): string | null {
  const d = p.detalji;
  switch (p.vrsta) {
    case "redLight":
    case "redLightPedestrian":
      return "crveno";
    case "stopSign":
    case "zabranaSkretanja":
    // Oznaka na kolovozu, a ne „preticanje preko pune linije".
    case "crossingSolidLine":
      return "signalizacija";
    case "wrongWay":
      return d.odvojen ? "suprotna-kolovozna-traka" : "jednosmjerni-put";
    case "polukruzno":
      return d.gdje === "most" || d.gdje === "tunel" ? "polukruzno" : "polukruzno-znak";
    case "speeding":
      return kaznaBrzine(Number(d.brzina), Number(d.ogranicenje));
    case "wrongSide":
      return Number(d.trake) >= 4 ? "suprotna-traka" : "desna-strana";
    // Član 60 zabranjuje i zaustavljanje, ne samo parkiranje.
    case "parkingViolation":
      return "parkiranje-zabranjeno";
    case "indicatorMissing":
    case "indicatorWrong":
    case "indicatorLate":
    case "indicatorLeftOn":
      return "pokazivac";
    case "wrongLaneForTurn":
      return "prestrojavanje";
    case "busLane":
      return "traka-javni-prevoz";
    case "rightOfWay":
      return "prvenstvo";
    case "pedestrianRightOfWay":
      return "pjesacki-prelaz";
    case "emergencyVehicle":
      return "vozila-pod-pratnjom";
    // Sudar i udar pješaka su posljedica; za traku u prstenu i za autobus koji
    // polazi sa stajališta katalog nema posebnu stavku.
    case "collision":
    case "pedestrianCollision":
    case "laneDisciplineRoundabout":
    case "busDeparture":
      return null;
  }
}
