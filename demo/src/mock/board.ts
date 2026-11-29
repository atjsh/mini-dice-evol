// The 28 v1 stops (MD-0001 B0–B27), reduced to what the demo screens need.
// Amounts are units (MD-0012: 1 unit = $0.001; v1's numbers carry over one to one).

export type StopKind =
  "start" | "own" | "land" | "pool" | "rps" | "coin" | "stock";

export interface Stop {
  kind: StopKind;
  art?: string;
  /** Own-state stops: the range of the change, in units. */
  range?: [number, number];
  /** Fire takes a share of cash instead. */
  share?: number;
  land?: {
    name: string;
    price: number;
    toll: number;
    owner?: string;
    minutes: number;
  };
  fee?: number;
}

export const BOARD: Stop[] = [
  { kind: "start", art: "mapStarter", range: [100_000, 100_000] },
  { kind: "own", range: [-8_000, -3_000] },
  { kind: "rps", art: "rps" },
  {
    kind: "land",
    art: "land1",
    land: {
      name: "Maple",
      price: 5_000,
      toll: 2_000,
      owner: "Jun",
      minutes: 5,
    },
  },
  { kind: "own", range: [1_000, 50_000] },
  { kind: "pool", fee: 1_000 },
  { kind: "own", range: [10_000, 200_000] },
  { kind: "own", art: "pickedItem", range: [10_000, 80_000] },
  { kind: "own", art: "fire", share: 0.03 },
  { kind: "stock", art: "stock" },
  {
    kind: "land",
    art: "land2",
    land: {
      name: "Harbor",
      price: 7_000,
      toll: 10_000,
      owner: "Mina",
      minutes: 5,
    },
  },
  { kind: "coin", art: "minigameEasy" },
  { kind: "own", range: [20_000, 100_000] },
  {
    kind: "land",
    art: "land3",
    land: { name: "Golden Hill", price: 20_000, toll: 20_000, minutes: 10 },
  },
  { kind: "own", range: [20_000, 90_000] },
  {
    kind: "land",
    art: "land4",
    land: { name: "Willow", price: 4_000, toll: 5_000, minutes: 5 },
  },
  { kind: "own", art: "pickedWallet", range: [10_000, 80_000] },
  { kind: "pool", fee: 2_000 },
  { kind: "own", range: [6_000, 30_000] },
  {
    kind: "land",
    art: "land5",
    land: {
      name: "Pebble",
      price: 1_000,
      toll: 1_000,
      owner: "Sora",
      minutes: 5,
    },
  },
  { kind: "pool", fee: 10_000 },
  { kind: "own", range: [20_000, 100_000] },
  { kind: "own", range: [-30_000, -2_000] },
  { kind: "own", art: "stockUp", range: [0, 0] },
  { kind: "own", art: "stockDown", range: [0, 0] },
  { kind: "coin", art: "minigameHard" },
  {
    kind: "land",
    art: "land6",
    land: { name: "Lantern", price: 8_000, toll: 10_000, minutes: 5 },
  },
  { kind: "coin", art: "minigameHard" },
];
