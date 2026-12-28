import type { Pair } from './batch'

type Style = 'ribbon' | 'loggia' | 'bay' | 'villa' | 'stone' | 'gable' | 'atelier' | 'round'
export type Front = {
  anchor: Pair
  a: Pair
  b: Pair
  eave: number
  style: Style
  wall: number
  floors: number
  axes: number
  entrance: number
  balcony: number
  attic: number
  peak: number
}

function front(
  anchor: Pair,
  a: Pair,
  b: Pair,
  eave: number,
  style: Style,
  wall: number,
  floors: number,
  axes: number,
  entrance: number,
  balcony = -1,
  attic = 0,
  peak = 0,
): Front {
  return { anchor, a, b, eave, style, wall, floors, axes, entrance, balcony, attic, peak }
}

// Anchors and exposed wall ends measured on the project's decimetre LoD2
// roofs. Eaves are absolute scene heights, including the City plinth.
// Negative entrance indices denote returns, courtyards or secondary wings.
// prettier-ignore
export const cecilien = [
  front([-498,-2064],[-500.9,-2075],[-509.2,-2064.5],28.68,'ribbon',0xb7b9b3,7,3,-1),
  front([-498,-2064],[-509.2,-2064.5],[-496.2,-2053.9],28.68,'ribbon',0xd1d2c9,7,4,1),
  front([-487,-2053],[-496.2,-2053.9],[-492.9,-2051.2],29.9,'ribbon',0xbfc4c1,7,1,-1),
  front([-487,-2053],[-495.1,-2048.4],[-487.3,-2042.3],28.8,'loggia',0xcecec2,7,3,0,2),
  front([-478,-2046],[-486.1,-2042.7],[-479.7,-2037.6],23.59,'loggia',0xb1a99a,5,2,1,0),
  front([-471,-2040],[-479.7,-2037.6],[-471.6,-2030.9],18.2,'ribbon',0xd6d2c5,3,3,0,2,2),
  front([-463,-2034],[-471.6,-2030.9],[-463.5,-2024.3],18.71,'loggia',0xbbae98,3,2,0,1,1),
  front([-453,-2025],[-463.5,-2024.3],[-452.7,-2015.3],18.56,'bay',0xe0dcd2,3,3,1,1,2),
  front([-444,-2019],[-452.7,-2015.3],[-445.6,-2009.3],21.12,'bay',0xc4bdac,4,3,2,0,1),
  front([-434,-2009],[-445.4,-2008.9],[-435.2,-2000.1],19.63,'stone',0xd9d3c4,4,4,1,2,3),
  front([-424,-2000],[-435.2,-2000.1],[-422.5,-1989.1],19.24,'loggia',0xd4cbbc,3,4,2,0,3),
  front([-414,-1990],[-422.5,-1989.1],[-413.6,-1981.2],15.35,'villa',0xc1ac92,2,3,0,1,2),
  front([-402,-1982],[-412.9,-1981.9],[-400.6,-1971],20.86,'bay',0xe4dfd4,4,3,0,1,2),
  front([-370,-1949],[-377,-1964.4],[-379.8,-1961.5],20.9,'stone',0xc8beac,4,1,-1),
  front([-370,-1949],[-383.5,-1952.1],[-379.6,-1948.5],19,'loggia',0xe4e0d6,3,2,-1),
  front([-370,-1949],[-368.8,-1938.3],[-364.9,-1934.6],19,'loggia',0xe4e0d6,3,2,-1),
  front([-352,-1937],[-361.2,-1933.3],[-355.2,-1927.6],24.42,'stone',0xbca385,5,3,1,0,2),
  front([-340,-1926],[-348.8,-1922.7],[-343,-1917.1],25.04,'stone',0xc9b292,5,3,2,1,2),
  front([-329,-1914],[-337.8,-1911],[-332.1,-1905.4],25.35,'stone',0xbda381,5,3,1,2,2),
  front([-318,-1903],[-331.4,-1906.1],[-314.3,-1889.2],26.37,'ribbon',0xa8a7a1,6,6,2),
  front([-306,-1890],[-315.1,-1888.3],[-308.3,-1881.4],27.49,'loggia',0xddd8cc,6,3,0,2),
  front([-299,-1881],[-308.3,-1881.4],[-298.3,-1871.1],23.8,'stone',0xb59b81,5,4,1,3,3),
]

// The dyke side is a succession of mostly detached houses, with lower
// ridges, bigger plots and a different rhythm from the perimeter blocks.
// prettier-ignore
export const ring = [
  front([-750,-811],[-741.7,-811.4],[-746.9,-818.6],17.55,'stone',0xcdbca7,3,3,1,2,1),
  front([-754,-819],[-746.9,-818.6],[-752.2,-825.7],17.47,'bay',0xc4cabf,3,3,0,1,2),
  front([-760,-826],[-752.2,-825.7],[-758.3,-833.7],17.38,'stone',0x966b55,3,3,2,0,1),
  front([-769,-837],[-758.3,-833.7],[-769.9,-848.9],17.1,'villa',0xc6b69e,3,5,2,1,3),
  front([-792,-864],[-782.9,-864.8],[-790.2,-873.7],18.27,'bay',0xe0d5c1,3,3,0,2,2),
  front([-810,-880],[-802.1,-877.8],[-810.4,-887.1],16.82,'villa',0xd4c9b8,2,3,1,2,2),
  front([-854,-926],[-843.7,-924],[-855.1,-936.2],14.43,'villa',0xb8ac96,2,4,0,2,3),
  front([-869,-946],[-859.4,-944.2],[-870.7,-956.3],15.24,'bay',0xe2dacc,2,4,2,1,2),
  front([-905,-987],[-895.9,-984.6],[-901.9,-991],18.61,'bay',0xc0b29c,3,2,1,0,1),
  front([-921,-1007],[-911.4,-1003.6],[-923.8,-1016.8],14.24,'villa',0xc9c6b8,2,5,2,1,3),
  front([-939,-1016],[-926.8,-1020],[-932.6,-1026.7],17,'atelier',0xa48872,2,2,0,1),
  front([-958,-1043],[-950.8,-1043.2],[-958.5,-1051.4],12.98,'villa',0xc6c2b9,1,3,2,-1,2),
  front([-989,-1074],[-977.3,-1067.3],[-990.7,-1086.9],12.45,'atelier',0xe2d9cb,1,5,2,-1,3),
  front([-1002,-1094],[-996,-1092.6],[-1001.6,-1100.8],13.44,'atelier',0xb6aaa0,1,3,0),
  front([-1030,-1118],[-1022.6,-1118.1],[-1027.8,-1125.3],17.5,'loggia',0xb7b6a8,3,2,1,0),
  front([-1062,-1151],[-1053.2,-1149.7],[-1060.5,-1160.4],14.2,'atelier',0xe1dfd5,2,3,2,0),
  front([-1077,-1168],[-1068.4,-1165.2],[-1073.1,-1172.3],16.25,'villa',0xcaba9c,2,2,0,1,1),
  front([-1096,-1186],[-1087.3,-1188.9],[-1094.6,-1199.3],21.13,'loggia',0xe3ddd1,4,3,0,1),
  front([-1116,-1210],[-1105.9,-1207.8],[-1112.8,-1219],15.3,'gable',0xd7d1c5,2,3,0,1,0,6.1),
  front([-1129,-1224],[-1119.7,-1223.3],[-1125.3,-1232.4],15.13,'gable',0xb3a38b,2,3,1,2,0,5.9),
  front([-1146,-1242],[-1136.2,-1241.2],[-1142.4,-1251.7],15.96,'gable',0xd9dfd9,2,3,2,0,0,5.1),
  front([-1157,-1257],[-1148.6,-1260],[-1150.4,-1263.2],21.2,'round',0xd1c9b9,3,3,-1),
  front([-1171,-1272],[-1161.3,-1269.9],[-1167.9,-1281.1],15.85,'gable',0xd8c19e,2,3,1,0,0,4.6),
  front([-1232,-1339],[-1224.6,-1337.5],[-1226.3,-1340.1],17.17,'villa',0xd9cbb9,3,1,0,0),
]

// Recolour the exact City shells too, so no red end walls or distant
// orange roofs appear behind a pale bay. The baked topology stays intact.
const finishes = new Map(
  [...cecilien, ...ring].map(({ anchor: [x, z], wall, style }) => [
    x * 65536 + z,
    {
      wall,
      roof:
        style === 'villa'
          ? 0x615655
          : style === 'stone'
            ? 0x494950
            : [0x434a50, 0x5b534c, 0x383e47, 0x514847, 0x54575a][Math.abs(x) % 5],
    },
  ]),
)
// The paired annexes share a roof finish with the principal volume.
for (const [x, z, parentX, parentZ] of [
  [-440, -2014, -434, -2009],
  [-364, -1954, -370, -1949],
  [-346, -1931, -352, -1937],
  [-334, -1920, -340, -1926],
  [-942, -1024, -939, -1016],
  [-1012, -1093, -1002, -1094],
  [-1187, -1287, -1171, -1272],
]) {
  finishes.set(x * 65536 + z, finishes.get(parentX * 65536 + parentZ)!)
}
export const riverFinish = (x: number, z: number) => finishes.get(x * 65536 + z)
