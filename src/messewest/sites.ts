// Plan coordinates are metres east/south of 13.25° E, 52.49° N. See README for sources.
type Disc = { x: number; z: number; radius: number }
const discs = (sites: [number, number, number][]): Disc[] =>
  sites.map(([x, z, radius]) => ({ x, z, radius }))

// One small mark inside each footprint, including the thin strips around the halls.
// The covered footbridge, grandstand and tower are absent from the current LoD2 cut.
export const exclusions = discs([
  [1910.5, -1671.6, 3],
  [1314, -1261, 3],
  [1410, -1127, 3],
  [1382, -1083, 2],
  [1348, -1120, 2],
  [1478, -1131, 2],
  [1472, -1102, 2],
  [1191, -1435, 3],
  [1141.5, -1397.2, 2],
  [1154, -1385, 2],
  [1111.3, -1447.2, 2],
  [1104.4, -1452.5, 2],
  [1580, -1053, 3],
  [1354, -977, 2],
])

export const treeExclusions = discs([
  // Two short, oblique windows towards the upper lattice from Jafféstraße.
  [825, -1934, 12],
  [845, -1929, 13],
  [867, -1924, 14],
  [890, -1918, 15],
  [916, -1912, 16],
  [856, -1911, 12],
  [877, -1906, 13],
  [900, -1900, 14],
  [923, -1895, 15],
  [951, -1889, 16],
  [955, -1912, 4],
  [977, -1885, 4],
  [990, -1878, 3],
  [1020, -1882, 5],
  [1118, -1862, 4],
  // Flagpoles, the sunken arena and the open forecourt at CityCube.
  [1131, -1336, 8],
  [1142, -1303, 12],
  [1148, -1284, 12],
  [1157, -1261, 14],
  [1182, -1248, 18],
  [1208, -1209, 20],
  [1239, -1152, 20],
  [1201, -1179, 4],
  [1207, -1168, 3],
  [1255, -1190, 26],
  [1286, -1210, 24],
  [1313, -1191, 24],
  [1293, -1136, 19],
  [1311, -1097, 14],
  [1338, -1082, 16],
  [1360, -1070, 15],
  [1383, -1056, 15],
  [1407, -1045, 14],
  [1424, -1038, 12],
  [1365, -1007, 8],
  [1358, -986, 9],
  [1349, -974, 10],
  [1344, -963, 9],
  [1508, -963, 10],
  [1519, -978, 10],
  [1531, -994, 11],
  [1543, -1009, 11],
])
