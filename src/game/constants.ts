export const BW = 46;
export const BH = 38;

export interface WorldPoint {
  x: number;
  z: number;
}

export interface PlotPoint extends WorldPoint {
  rot: number;
}

export const NW = (u: number, v: number): WorldPoint => ({
  x: (u - 0.5) * BW,
  z: (v - 0.5) * BH,
});

export enum CellType {
  DEPART = 'd',
  ACHAT = 'a',
  PERMIS = 'p',
  ENTREE = 'e',
  CONSTR = 'c',
  NEUTRE = 'n',
}

export type HotelId =
  | 'waikiki'
  | 'tajmahal'
  | 'safari'
  | 'royal'
  | 'etoile'
  | 'fujiyama'
  | 'president'
  | 'boomerang';

export interface CellConfig {
  u: number;
  v: number;
  t: CellType | 'n' | 'p' | 'a' | 'e' | 'c';
  s: HotelId[];
}

export interface LineConfig {
  u: number;
  v: number;
  kind: 'bank' | 'mairie';
}

export interface SlotConfig {
  c: number;
  u: number;
  v: number;
}

export interface HotelSpec {
  id: HotelId;
  name: string;
  terrain: number;
  entry: number;
  bp: number;
  ann: number[];
  leisure: number;
  units: number[];
  col: number;
  accentHex: string;
}

export const CELLS_CFG: CellConfig[] = [
  { u: 0.8845, v: 0.4754, t: 'n', s: [] },
  { u: 0.9254, v: 0.597, t: 'p', s: [] },
  { u: 0.9152, v: 0.6846, t: 'a', s: ['fujiyama', 'boomerang'] },
  { u: 0.8655, v: 0.7603, t: 'p', s: [] },
  { u: 0.8041, v: 0.8008, t: 'a', s: ['fujiyama', 'boomerang'] },
  { u: 0.7203, v: 0.8045, t: 'p', s: [] },
  { u: 0.665, v: 0.775, t: 'e', s: [] },
  { u: 0.5799, v: 0.7627, t: 'p', s: [] },
  { u: 0.5194, v: 0.7995, t: 'a', s: ['etoile'] },
  { u: 0.4408, v: 0.7726, t: 'a', s: ['etoile', 'president'] },
  { u: 0.3865, v: 0.7108, t: 'c', s: [] },
  { u: 0.3139, v: 0.651, t: 'a', s: ['royal', 'president'] },
  { u: 0.2447, v: 0.6252, t: 'p', s: [] },
  { u: 0.1648, v: 0.6142, t: 'a', s: ['royal', 'president'] },
  { u: 0.1021, v: 0.5681, t: 'p', s: [] },
  { u: 0.0683, v: 0.4791, t: 'a', s: ['royal', 'president'] },
  { u: 0.0752, v: 0.3821, t: 'p', s: [] },
  { u: 0.1336, v: 0.3047, t: 'a', s: ['royal', 'waikiki'] },
  { u: 0.2054, v: 0.2727, t: 'e', s: [] },
  { u: 0.2808, v: 0.2998, t: 'p', s: [] },
  { u: 0.35, v: 0.3342, t: 'a', s: ['royal', 'waikiki'] },
  { u: 0.4289, v: 0.3661, t: 'a', s: ['tajmahal', 'etoile'] },
  { u: 0.5029, v: 0.3794, t: 'p', s: [] },
  { u: 0.5734, v: 0.3204, t: 'a', s: ['tajmahal', 'etoile'] },
  { u: 0.576, v: 0.2213, t: 'c', s: [] },
  { u: 0.6033, v: 0.1218, t: 'p', s: [] },
  { u: 0.6951, v: 0.0954, t: 'p', s: [] },
  { u: 0.7575, v: 0.163, t: 'p', s: [] },
  { u: 0.7594, v: 0.2783, t: 'a', s: ['safari', 'etoile'] },
  { u: 0.7642, v: 0.3769, t: 'e', s: [] },
  { u: 0.8063, v: 0.448, t: 'p', s: [] },
];

export const LINES_CFG: LineConfig[] = [
  { u: 0.6228, v: 0.7548, kind: 'bank' },
  { u: 0.6455, v: 0.0965, kind: 'mairie' },
];

export const PLOTS_CFG: Record<HotelId, [number, number, number][]> = {
  waikiki: [
    [0.1941, 0.0651, 0.38],
    [0.277, 0.0975, 1.57],
    [0.1028, 0.1554, 0.38],
    [0.072, 0.2085, 0.38],
    [0.1361, 0.1025, 0.37],
  ],
  tajmahal: [
    [0.41, 0.12, 0.0],
    [0.4566, 0.0832, 0.0],
    [0.505, 0.12, 0.0],
  ],
  safari: [
    [0.9, 0.07, 0.0],
    [0.9459, 0.1631, 1.57],
    [0.9472, 0.2716, 1.57],
  ],
  royal: [
    [0.2094, 0.4206, 0.31],
    [0.2878, 0.4041, 0.31],
    [0.2737, 0.4624, 0.31],
    [0.3431, 0.4776, 0.31],
  ],
  etoile: [
    [0.4493, 0.4797, -0.63],
    [0.5803, 0.5232, 1.12],
    [0.4177, 0.571, -1.71],
    [0.5734, 0.6231, 2.17],
    [0.4809, 0.6622, 0.28],
  ],
  fujiyama: [
    [0.6978, 0.6048, -0.1],
    [0.7535, 0.6352, -0.14],
    [0.8037, 0.5916, -0.09],
  ],
  president: [
    [0.0742, 0.8044, 0.78],
    [0.1455, 0.8988, 0.78],
    [0.0745, 0.8948, 0.78],
    [0.2201, 0.8993, 0.78],
  ],
  boomerang: [[0.8936, 0.8946, 0.93]],
};

export const PARK_CFG: [number, number][] = [
  [0.8657, 0.3734],
  [0.8954, 0.3734],
  [0.9239, 0.3737],
  [0.9521, 0.3761],
];

export const PARK_COLORS = [0xfdd835, 0x43a047, 0x1e88e5, 0xe53935];
export const MAIRIE_N: [number, number] = [0.667, 0.224];
export const BANQUE_N: [number, number] = [0.604, 0.909];

/**
 * Exact plot index in PLOTS_CFG[hid] for the main building and exact build order
 * matching the physical 1990s MB Hotel board footprints.
 */
export const MAIN_PLOT_IDX: Record<HotelId, number> = {
  waikiki: 1,
  tajmahal: 1,
  safari: 0,
  royal: 1,
  etoile: 4,
  fujiyama: 1,
  president: 2,
  boomerang: 0,
};

export const PLOT_ORDER: Record<HotelId, number[]> = {
  waikiki: [1, 0, 4, 2, 3],
  tajmahal: [1, 0, 2],
  safari: [0, 1, 2],
  royal: [1, 0, 3, 2], // Back tall center -> left tower -> right tower -> front lobby pavilion
  etoile: [4, 1, 0, 3, 2], // Plot 4 (Bank side, largest footprint) is the Main building!
  fujiyama: [1, 2, 0],
  president: [2, 0, 1, 3],
  boomerang: [0],
};

export const ETOILE_CENTER_UV: [number, number] = [0.506, 0.564];

/**
 * Exact 3-point chevron spine [leftTip, centralBend, rightTip] matching the
 * dark brown boomerang footprint on plateau_6ef39921.png.
 */
export const BOOMERANG_SPINE_UV: [[number, number], [number, number], [number, number]] = [
  [0.822, 0.930],
  [0.905, 0.922],
  [0.952, 0.848],
];

export interface LeisureFeatureRect {
  u: number;
  v: number;
  w: number;
  h: number;
  ang: number;
}

export interface LeisureLayoutSpec {
  pool: LeisureFeatureRect & { shape: 'rect' | 'round' | 'oval' | 'kidney' };
  tennis: LeisureFeatureRect & { clay: boolean };
  tennis2?: LeisureFeatureRect & { clay: boolean };
  parking?: LeisureFeatureRect & { color: string };
  sign: { text: string; u: number; v: number; ang: number };
  parasols: { u: number; v: number; colors: [number, number] }[];
}

/**
 * Custom-shaped leisure base polygons in normalized board (u, v) coordinates:
 * filling the entire open hotel terrain around the buildings (never underneath)
 * with smooth rounded outer boundaries hugging the curved track borders.
 */
export const LEISURE_POLYS_UV: Record<HotelId, [number, number][]> = {
  fujiyama: [
    [0.654, 0.628],
    [0.654, 0.675],
    [0.668, 0.712],
    [0.694, 0.734],
    [0.732, 0.746],
    [0.774, 0.746],
    [0.812, 0.734],
    [0.844, 0.706],
    [0.864, 0.668],
    [0.872, 0.625],
    [0.872, 0.585],
    [0.854, 0.576],
    [0.836, 0.592],
    [0.822, 0.626],
    [0.788, 0.628],
    [0.754, 0.672],
    [0.720, 0.632],
    [0.692, 0.642],
    [0.668, 0.624],
  ],
  boomerang: [
    [0.706, 0.860],
    [0.704, 0.908],
    [0.704, 0.954],
    [0.806, 0.954],
    [0.806, 0.910],
    [0.896, 0.898],
    [0.935, 0.840],
    [0.958, 0.788],
    [0.946, 0.750],
    [0.934, 0.742],
    [0.916, 0.778],
    [0.884, 0.814],
    [0.846, 0.844],
    [0.802, 0.858],
    [0.754, 0.860],
  ],
  royal: [
    [0.114, 0.398],
    [0.112, 0.442],
    [0.114, 0.484],
    [0.126, 0.520],
    [0.148, 0.548],
    [0.184, 0.566],
    [0.236, 0.574],
    [0.292, 0.584],
    [0.340, 0.600],
    [0.368, 0.588],
    [0.382, 0.556],
    [0.380, 0.514],
    [0.340, 0.506],
    [0.304, 0.494],
    [0.242, 0.492],
    [0.236, 0.454],
    [0.174, 0.446],
    [0.170, 0.394],
    [0.136, 0.384],
  ],
  waikiki: [
    [0.078, 0.280],
    [0.114, 0.254],
    [0.160, 0.232],
    [0.210, 0.226],
    [0.265, 0.240],
    [0.318, 0.264],
    [0.360, 0.282],
    [0.372, 0.258],
    [0.348, 0.204],
    [0.332, 0.162],
    [0.302, 0.160],
    [0.252, 0.160],
    [0.248, 0.102],
    [0.192, 0.112],
    [0.158, 0.154],
    [0.126, 0.202],
    [0.092, 0.250],
  ],
  president: [
    [0.046, 0.592],
    [0.076, 0.626],
    [0.115, 0.654],
    [0.168, 0.674],
    [0.230, 0.688],
    [0.286, 0.712],
    [0.336, 0.744],
    [0.374, 0.782],
    [0.402, 0.825],
    [0.394, 0.888],
    [0.380, 0.950],
    [0.262, 0.950],
    [0.258, 0.856],
    [0.112, 0.856],
    [0.110, 0.760],
    [0.040, 0.758],
    [0.036, 0.660],
  ],
  etoile: [
    // Continuous die-cut piece: circular central plaza inside the 5 Étoile wings ->
    // widened northern pool neck between wings [0] & [1] -> green bean courtyard below Mairie!
    [0.490, 0.492],
    [0.506, 0.448],
    [0.534, 0.414],
    [0.576, 0.378],
    [0.604, 0.334],
    [0.618, 0.296],
    [0.648, 0.288],
    [0.684, 0.288],
    [0.714, 0.298],
    [0.722, 0.340],
    [0.720, 0.386],
    [0.708, 0.422],
    [0.682, 0.444],
    [0.644, 0.454],
    [0.614, 0.466],
    [0.584, 0.484],
    [0.556, 0.504],
    // Sweeping clockwise around the inner courtyard touching buildings [1], [3], [4], [2], [0]:
    [0.562, 0.526],
    [0.570, 0.564],
    [0.562, 0.602],
    [0.538, 0.630],
    [0.506, 0.640],
    [0.474, 0.630],
    [0.450, 0.602],
    [0.442, 0.564],
    [0.450, 0.526],
    [0.472, 0.498],
  ],
  tajmahal: [
    [0.350, 0.126],
    [0.352, 0.196],
    [0.360, 0.244],
    [0.386, 0.274],
    [0.424, 0.296],
    [0.462, 0.316],
    [0.494, 0.318],
    [0.520, 0.292],
    [0.530, 0.252],
    [0.532, 0.196],
    [0.532, 0.126],
    [0.524, 0.126],
    [0.522, 0.172],
    [0.486, 0.172],
    [0.484, 0.124],
    [0.430, 0.124],
    [0.428, 0.172],
    [0.390, 0.172],
    [0.388, 0.126],
  ],
  safari: [
    [0.742, 0.056],
    [0.778, 0.102],
    [0.798, 0.156],
    [0.806, 0.220],
    [0.806, 0.280],
    [0.808, 0.328],
    [0.858, 0.326],
    [0.920, 0.318],
    [0.920, 0.106],
    [0.854, 0.106],
    [0.854, 0.042],
    [0.750, 0.042],
  ],
};

/**
 * Exact board-space (u, v) coordinates for each hotel's pool, tennis court(s),
 * parking, logo sign, and parasols—verified outside building footprints and road tracks.
 */
export const LEISURE_LAYOUT_UV: Record<HotelId, LeisureLayoutSpec> = {
  fujiyama: {
    pool: { u: 0.844, v: 0.648, w: 0.028, h: 0.058, ang: 0.22, shape: 'kidney' },
    tennis: { u: 0.684, v: 0.682, w: 0.042, h: 0.034, ang: 0.28, clay: true },
    sign: { text: 'FUJIYAMA', u: 0.708, v: 0.712, ang: 0.45 },
    parasols: [
      { u: 0.812, v: 0.688, colors: [0xd99b26, 0x7a5111] },
      { u: 0.834, v: 0.606, colors: [0xffca28, 0xd84315] },
      { u: 0.858, v: 0.625, colors: [0xffca28, 0xf57c00] },
    ],
  },
  boomerang: {
    pool: { u: 0.782, v: 0.902, w: 0.028, h: 0.056, ang: 0.0, shape: 'rect' },
    tennis: { u: 0.735, v: 0.878, w: 0.036, h: 0.022, ang: 0.04, clay: false },
    tennis2: { u: 0.735, v: 0.908, w: 0.036, h: 0.022, ang: 0.04, clay: false },
    parking: { u: 0.742, v: 0.940, w: 0.050, h: 0.020, ang: 0.0, color: '#cf6726' },
    sign: { text: 'BOOMERANG', u: 0.858, v: 0.872, ang: -0.42 },
    parasols: [
      { u: 0.802, v: 0.876, colors: [0xfdd835, 0xd32f2f] },
      { u: 0.762, v: 0.922, colors: [0xfdd835, 0xd32f2f] },
      { u: 0.934, v: 0.774, colors: [0xfdd835, 0xd32f2f] },
    ],
  },
  royal: {
    pool: { u: 0.140, v: 0.448, w: 0.032, h: 0.064, ang: 0.0, shape: 'rect' },
    tennis: { u: 0.198, v: 0.526, w: 0.048, h: 0.036, ang: 0.18, clay: false },
    parking: { u: 0.344, v: 0.550, w: 0.048, h: 0.038, ang: 0.18, color: '#777b7e' },
    sign: { text: 'ROYAL', u: 0.274, v: 0.544, ang: 0.22 },
    parasols: [
      { u: 0.178, v: 0.474, colors: [0x4a2c8f, 0xffffff] },
      { u: 0.220, v: 0.484, colors: [0x4a2c8f, 0xffffff] },
      { u: 0.346, v: 0.518, colors: [0x4a2c8f, 0xffffff] },
    ],
  },
  waikiki: {
    pool: { u: 0.198, v: 0.178, w: 0.046, h: 0.056, ang: 0.0, shape: 'round' },
    tennis: { u: 0.294, v: 0.198, w: 0.044, h: 0.026, ang: 0.28, clay: true },
    parking: { u: 0.304, v: 0.244, w: 0.044, h: 0.018, ang: 0.32, color: '#e2be28' },
    sign: { text: 'WAIKIKI', u: 0.122, v: 0.246, ang: -0.36 },
    parasols: [
      { u: 0.162, v: 0.182, colors: [0x6d4c2f, 0xa17a4e] },
      { u: 0.202, v: 0.136, colors: [0x6d4c2f, 0xa17a4e] },
      { u: 0.236, v: 0.178, colors: [0x6d4c2f, 0xa17a4e] },
      { u: 0.200, v: 0.214, colors: [0x6d4c2f, 0xa17a4e] },
    ],
  },
  president: {
    pool: { u: 0.214, v: 0.766, w: 0.048, h: 0.058, ang: 0.42, shape: 'rect' },
    tennis: { u: 0.088, v: 0.706, w: 0.040, h: 0.034, ang: -0.45, clay: false },
    parking: { u: 0.326, v: 0.900, w: 0.048, h: 0.052, ang: 0.36, color: '#777b7e' },
    sign: { text: 'PRESIDENT', u: 0.340, v: 0.794, ang: 0.78 },
    parasols: [
      { u: 0.168, v: 0.760, colors: [0xd32f2f, 0xffffff] },
      { u: 0.228, v: 0.712, colors: [0x1565c0, 0xffffff] },
      { u: 0.268, v: 0.802, colors: [0xd32f2f, 0x1565c0] },
      { u: 0.296, v: 0.766, colors: [0x1565c0, 0xffffff] },
    ],
  },
  etoile: {
    pool: { u: 0.554, v: 0.448, w: 0.022, h: 0.046, ang: 0.85, shape: 'rect' },
    tennis: { u: 0.646, v: 0.372, w: 0.044, h: 0.030, ang: -0.62, clay: true },
    parking: { u: 0.662, v: 0.415, w: 0.048, h: 0.024, ang: -0.62, color: '#cbc7bd' },
    sign: { text: "L'ÉTOILE", u: 0.608, v: 0.352, ang: -1.25 },
    parasols: [
      { u: 0.580, v: 0.416, colors: [0xfdd835, 0xffffff] },
      { u: 0.594, v: 0.452, colors: [0xfdd835, 0xffffff] },
      { u: 0.478, v: 0.532, colors: [0x2e7d32, 0xffffff] },
      { u: 0.536, v: 0.592, colors: [0xc62828, 0xffffff] },
    ],
  },
  tajmahal: {
    pool: { u: 0.457, v: 0.228, w: 0.042, h: 0.048, ang: 0.0, shape: 'oval' },
    tennis: { u: 0.374, v: 0.220, w: 0.046, h: 0.026, ang: Math.PI / 2, clay: true },
    sign: { text: 'TAJ MAHAL', u: 0.478, v: 0.288, ang: 0.0 },
    parasols: [
      { u: 0.418, v: 0.256, colors: [0xe65100, 0xffffff] },
      { u: 0.498, v: 0.238, colors: [0xe65100, 0xffffff] },
    ],
  },
  safari: {
    pool: { u: 0.874, v: 0.258, w: 0.044, h: 0.044, ang: 0.0, shape: 'round' },
    tennis: { u: 0.826, v: 0.208, w: 0.048, h: 0.028, ang: Math.PI / 2, clay: true },
    sign: { text: 'SAFARI', u: 0.794, v: 0.068, ang: 0.0 },
    parasols: [
      { u: 0.864, v: 0.180, colors: [0x6d4c2f, 0xc59a53] },
      { u: 0.894, v: 0.192, colors: [0x6d4c2f, 0xc59a53] },
    ],
  },
};

export const RIVER_CFG: [number, number, number][] = [
  [0.8861, 0.522, 0.4],
  [0.7907, 0.513, 0.5],
  [0.7342, 0.48, 1.05],
  [0.6933, 0.4851, 1.05],
  [0.66, 0.5118, 1.05],
  [0.6444, 0.5586, 0.45],
  [0.6373, 0.6174, 0.4],
  [0.6157, 0.6721, 0.55],
  [0.5721, 0.7001, 0.45],
];

export const SLOTS_CFG: Record<HotelId, SlotConfig[]> = {
  waikiki: [
    { c: 17, u: 0.1169, v: 0.2713 },
    { c: 20, u: 0.3598, v: 0.2953 },
    { c: 19, u: 0.2878, v: 0.2663 },
    { c: 18, u: 0.2068, v: 0.2411 },
    { c: 16, u: 0.0539, v: 0.3608 },
  ],
  tajmahal: [
    { c: 21, u: 0.4327, v: 0.3255 },
    { c: 22, u: 0.5032, v: 0.3439 },
    { c: 23, u: 0.5436, v: 0.299 },
    { c: 24, u: 0.5466, v: 0.2084 },
    { c: 25, u: 0.5786, v: 0.1026 },
  ],
  safari: [
    { c: 28, u: 0.7887, v: 0.277 },
    { c: 30, u: 0.8185, v: 0.4136 },
    { c: 29, u: 0.7895, v: 0.3645 },
    { c: 26, u: 0.7046, v: 0.061 },
    { c: 27, u: 0.7845, v: 0.1555 },
  ],
  royal: [
    { c: 20, u: 0.3388, v: 0.3645 },
    { c: 19, u: 0.2708, v: 0.3368 },
    { c: 18, u: 0.2088, v: 0.3129 },
    { c: 17, u: 0.1469, v: 0.3356 },
    { c: 16, u: 0.1039, v: 0.3894 },
    { c: 15, u: 0.0979, v: 0.4716 },
    { c: 14, u: 0.1239, v: 0.5409 },
    { c: 13, u: 0.1729, v: 0.5799 },
    { c: 12, u: 0.2488, v: 0.5887 },
    { c: 11, u: 0.3308, v: 0.6215 },
  ],
  etoile: [
    { c: 29, u: 0.7335, v: 0.3872 },
    { c: 28, u: 0.7295, v: 0.2751 },
    { c: 24, u: 0.6066, v: 0.2285 },
    { c: 23, u: 0.5946, v: 0.3356 },
    { c: 22, u: 0.5187, v: 0.4149 },
    { c: 21, u: 0.4207, v: 0.3998 },
    { c: 10, u: 0.4017, v: 0.6756 },
    { c: 9, u: 0.4522, v: 0.7399 },
    { c: 8, u: 0.5137, v: 0.7587 },
  ],
  fujiyama: [
    { c: 6, u: 0.672, v: 0.7355 },
    { c: 5, u: 0.7314, v: 0.7696 },
    { c: 4, u: 0.7961, v: 0.7663 },
    { c: 3, u: 0.8485, v: 0.7344 },
    { c: 2, u: 0.887, v: 0.6705 },
    { c: 1, u: 0.8983, v: 0.5857 },
  ],
  president: [
    { c: 9, u: 0.4247, v: 0.8053 },
    { c: 10, u: 0.3667, v: 0.7348 },
    { c: 11, u: 0.3015, v: 0.6832 },
    { c: 12, u: 0.2368, v: 0.6592 },
    { c: 14, u: 0.0839, v: 0.5925 },
    { c: 15, u: 0.0419, v: 0.488 },
    { c: 13, u: 0.1506, v: 0.6453 },
  ],
  boomerang: [
    { c: 5, u: 0.7192, v: 0.839 },
    { c: 4, u: 0.8092, v: 0.8379 },
    { c: 3, u: 0.8826, v: 0.7894 },
    { c: 2, u: 0.9359, v: 0.7024 },
  ],
};

export const SIDE_RADIUS = 6.0;

export const HOTELS: HotelSpec[] = [
  {
    id: 'waikiki',
    name: 'Waikiki',
    terrain: 2500,
    entry: 200,
    bp: 3500,
    ann: [2500, 2500, 1750, 1750],
    leisure: 2500,
    units: [200, 350, 500, 500, 650, 1000],
    col: 0xd7b46a,
    accentHex: '#e6b84c',
  },
  {
    id: 'tajmahal',
    name: 'Taj Mahal',
    terrain: 1500,
    entry: 100,
    bp: 2400,
    ann: [1000, 500],
    leisure: 1000,
    units: [100, 100, 200, 300],
    col: 0xfafafa,
    accentHex: '#f1efe8',
  },
  {
    id: 'safari',
    name: 'Safari',
    terrain: 2000,
    entry: 150,
    bp: 2600,
    ann: [1200, 2500],
    leisure: 2000,
    units: [100, 250, 250, 500],
    col: 0x8d5b3e,
    accentHex: '#b8764f',
  },
  {
    id: 'royal',
    name: 'Royal',
    terrain: 2500,
    entry: 200,
    bp: 3500,
    ann: [2500, 2500, 1800],
    leisure: 3000,
    units: [150, 300, 300, 450, 600],
    col: 0x29b6f6,
    accentHex: '#38bdf8',
  },
  {
    id: 'etoile',
    name: "L'Étoile",
    terrain: 3000,
    entry: 250,
    bp: 3300,
    ann: [2200, 1800, 1800, 1800],
    leisure: 4000,
    units: [150, 300, 300, 450, 600, 750],
    col: 0xec5f80,
    accentHex: '#f47296',
  },
  {
    id: 'fujiyama',
    name: 'Fujiyama',
    terrain: 1000,
    entry: 100,
    bp: 2200,
    ann: [1400, 1400],
    leisure: 500,
    units: [100, 150, 200, 400],
    col: 0xa1887f,
    accentHex: '#c79b86',
  },
  {
    id: 'president',
    name: 'President',
    terrain: 3500,
    entry: 250,
    bp: 5000,
    ann: [3000, 2500, 1750],
    leisure: 5000,
    units: [200, 400, 600, 800, 1100],
    col: 0xb0bec5,
    accentHex: '#94a3b8',
  },
  {
    id: 'boomerang',
    name: 'Boomerang',
    terrain: 500,
    entry: 100,
    bp: 1800,
    ann: [],
    leisure: 250,
    units: [400, 600],
    col: 0xffe0b2,
    accentHex: '#fb923c',
  },
];

export const H = (id: HotelId): HotelSpec => {
  const found = HOTELS.find((h) => h.id === id);
  if (!found) throw new Error(`Unknown hotel: ${id}`);
  return found;
};

export const maxStage = (h: HotelSpec) => 2 + h.ann.length;

export const stageName = (h: HotelSpec, s: number) =>
  s === 0
    ? 'Terrain nu'
    : s === 1
      ? 'Bâtiment principal'
      : s <= 1 + h.ann.length
        ? `Bât. + annexe ${s - 1}`
        : 'Base de loisirs (5★)';

export const buildCost = (h: HotelSpec, s: number) =>
  s === 0 ? h.bp : s <= h.ann.length ? h.ann[s - 1] : h.leisure;

export const rentUnit = (h: HotelSpec, s: number) =>
  h.units[Math.min(s, h.units.length) - 1] || h.units[0];

export const COLOR_OPTS: { label: string; value: number; hex: string }[] = [
  { label: 'Jaune', value: 0xfdd835, hex: '#fdd835' },
  { label: 'Bleu', value: 0x1e88e5, hex: '#1e88e5' },
  { label: 'Rouge', value: 0xe53935, hex: '#e53935' },
  { label: 'Vert', value: 0x43a047, hex: '#43a047' },
];

export interface BoardCalibration {
  M: number;
  centers: WorldPoint[];
  trackWorld: WorldPoint[];
  types: { type: string; label: string }[];
  sides: HotelId[][];
  lines: { kind: 'bank' | 'mairie'; after: number; u: number; v: number }[];
  plotsW: Record<HotelId, PlotPoint[]>;
  leisureW: Record<HotelId, WorldPoint>;
  slots: Record<HotelId, SlotConfig[]>;
  stalls: WorldPoint[];
}

export function riverPoints() {
  return RIVER_CFG.map((p) => {
    const w = NW(p[0], p[1]);
    return { x: w.x, z: w.z, w: p[2] ?? 1.05 };
  });
}

export function riverWidthAt(pts: { x: number; z: number; w: number }[], t: number) {
  const f = t * (pts.length - 1);
  const i = Math.min(pts.length - 1, Math.floor(f));
  const j = Math.min(pts.length - 1, i + 1);
  const k = f - i;
  return pts[i].w + (pts[j].w - pts[i].w) * k;
}

export function buildCal(): BoardCalibration {
  const M = CELLS_CFG.length;
  const centers = CELLS_CFG.map((c) => NW(c.u, c.v));
  const plotsW = {} as Record<HotelId, PlotPoint[]>;

  HOTELS.forEach((h) => {
    plotsW[h.id] = PLOTS_CFG[h.id].map((q) => {
      const w = NW(q[0], q[1]);
      return { x: w.x, z: w.z, rot: q[2] };
    });
  });

  const sides: HotelId[][] = CELLS_CFG.map((c) => c.s.slice());
  sides.forEach((sd, i) => {
    if (CELLS_CFG[i].t !== 'a') return;
    const c = centers[i];
    HOTELS.forEach((h) => {
      if (sd.includes(h.id) || sd.length >= 2) return;
      const d = Math.min(...plotsW[h.id].map((pl) => Math.hypot(pl.x - c.x, pl.z - c.z)));
      if (d <= SIDE_RADIUS) sd.push(h.id);
    });
  });

  const types = CELLS_CFG.map((c, i) => ({
    type: c.t,
    label:
      c.t === 'a'
        ? 'ACHAT'
        : c.t === 'p'
          ? 'PERMIS DE CONSTRUIRE'
          : c.t === 'e'
            ? 'ENTRÉE GRATUITE'
            : c.t === 'c'
              ? 'CONSTRUCTION GRATUITE'
              : i === 0
                ? 'DÉPART'
                : `Case ${i + 1}`,
  }));

  const lines = LINES_CFG.map((L) => {
    const w = NW(L.u, L.v);
    let after = 0;
    let bd = 1e9;
    for (let i = 0; i < M; i++) {
      const a = centers[i];
      const b = centers[(i + 1) % M];
      const mx = (a.x + b.x) / 2;
      const mz = (a.z + b.z) / 2;
      const d = (mx - w.x) ** 2 + (mz - w.z) ** 2;
      if (d < bd) {
        bd = d;
        after = i;
      }
    }
    return { kind: L.kind, after, u: L.u, v: L.v };
  });

  const leisureW = {} as Record<HotelId, WorldPoint>;
  HOTELS.forEach((h) => {
    const ps = plotsW[h.id];
    const cx = ps.reduce((s, p) => s + p.x, 0) / ps.length;
    const cz = ps.reduce((s, p) => s + p.z, 0) / ps.length;
    let nd = 1e9;
    let nx = 0;
    let nz = 0;
    centers.forEach((c) => {
      const d = (c.x - cx) ** 2 + (c.z - cz) ** 2;
      if (d < nd) {
        nd = d;
        nx = c.x;
        nz = c.z;
      }
    });
    let dx = cx - nx;
    let dz = cz - nz;
    const L = Math.hypot(dx, dz) || 1;
    dx /= L;
    dz /= L;
    // Slight per-hotel tuning so leisure bases sit cleanly on the hotel grounds
    if (h.id === 'etoile') {
      leisureW[h.id] = { x: cx, z: cz };
    } else if (h.id === 'boomerang') {
      leisureW[h.id] = { x: cx - 2.3, z: cz - 1.5 };
    } else {
      leisureW[h.id] = { x: cx + dx * 2.35, z: cz + dz * 2.35 };
    }
  });

  const slots = {} as Record<HotelId, SlotConfig[]>;
  HOTELS.forEach((h) => {
    slots[h.id] = SLOTS_CFG[h.id].map((e) => ({
      c: Math.max(0, Math.min(M - 1, e.c | 0)),
      u: e.u,
      v: e.v,
    }));
  });

  const stalls = PARK_CFG.map((p) => NW(p[0], p[1]));

  return {
    M,
    centers,
    trackWorld: centers.map((c) => ({ x: c.x, z: c.z })),
    types,
    sides,
    lines,
    plotsW,
    leisureW,
    slots,
    stalls,
  };
}
