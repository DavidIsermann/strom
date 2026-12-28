// tools/karlsberg/survey.py · © OpenStreetMap contributors (ODbL), Geoportal Berlin DGM1
import type { XYZ } from '../world/path'

export const karlsberg: XYZ = { x: -3616.85, y: 48.5, z: 1314.08 }
export const yaw = 2.18647578
export const height = 55

export const lanterns: [number, number][] = [
  [7.33, 22.02],
  [-6.46, 21.95],
  [-16.88, 21.75],
  [-17.02, 8.84],
  [-17.23, -6.97],
  [25.53, 22.22],
]

export const posts: [number, number][] = [
  [-17.71, -8.63],
  [-17.62, -5.18],
  [-17.49, -1.87],
  [-17.51, 1.56],
  [-17.55, 5.09],
  [-17.53, 8.38],
  [-17.45, 11.82],
  [-17.4, 15.26],
  [-17.4, 18.76],
  [-17.28, 22.03],
  [-13.5, 22.1],
  [-9.51, 22.11],
  [-5.88, 22.12],
  [-2.01, 22.19],
  [2.94, 22.25],
  [6.62, 22.25],
  [10.69, 22.2],
  [14.59, 22.23],
  [18.46, 22.24],
  [22.38, 22.28],
  [25.95, 22.34],
  [28.49, 19.87],
  [32.64, 16.23],
]

export const exclusions: { x: number; z: number; radius: number }[] = [
  { x: -3616.85, z: 1314.08, radius: 22 },
  { x: -3599, z: 1303, radius: 16 },
  { x: -3582, z: 1295, radius: 11 },
  { x: -3568, z: 1284, radius: 10 },
  { x: -3555, z: 1274, radius: 10 },
  { x: -3544, z: 1268, radius: 8 },
  { x: -3608, z: 1335, radius: 14 },
  { x: -3627, z: 1332, radius: 15 },
  { x: -3645, z: 1348, radius: 14 },
  { x: -3642, z: 1308, radius: 12 },
  { x: -3654, z: 1313, radius: 13 },
  { x: -3610, z: 1286, radius: 10 },
  { x: -3621, z: 1347, radius: 10 },
  { x: -3600, z: 1331, radius: 13 },
  { x: -3585, z: 1347, radius: 14 },
  { x: -3570, z: 1363, radius: 14 },
  { x: -3555, z: 1379, radius: 14 },
  { x: -3540, z: 1395, radius: 14 },
  { x: -3525, z: 1411, radius: 14 },
  { x: -3510, z: 1427, radius: 12 },
  { x: -3594, z: 1321, radius: 12 },
  { x: -3578, z: 1334, radius: 12 },
  { x: -3562, z: 1345, radius: 12 },
  { x: -3546, z: 1356, radius: 12 },
  { x: -3530, z: 1366, radius: 12 },
  { x: -3516, z: 1375, radius: 10 },
]
