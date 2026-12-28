import assert from 'node:assert/strict'

// Grunewald station, 200 m before the start. Only count actual indexed
// draws in ride mode, not shader compilation or a stationary warm-up pass.
// The synthetic fixture in first-encounter.test.mjs checks the index counts
// against the real commuter model as its three levels of detail evolve.
export function checkFirstEncounter({ skinning, skinDraws }) {
  assert.deepEqual(
    skinning.filter((link) => link.afterStart),
    [],
    'A new skinning program was linked after starting the ride',
  )
  const distant = skinDraws.find(
    (draw) =>
      draw.material === 'MeshStandardMaterial' && !draw.mapped && draw.fade && draw.indices === 1660 * 3,
  )
  assert.ok(distant, 'Missing the distant Grunewald commuter during the ride')
  const near = skinDraws.filter(
    (draw) =>
      draw.frame > distant.frame &&
      !draw.mapped &&
      !draw.fade &&
      (draw.indices === 6002 * 3 || draw.indices === 13176 * 3),
  )
  const shadows = near.filter((draw) => draw.material === 'MeshDepthMaterial')
  assert.ok(shadows.length, 'Missing the approaching commuter’s shadow during the ride')
  assert.ok(
    near.some(
      (draw) =>
        draw.material === 'MeshStandardMaterial' &&
        shadows.some((shadow) => shadow.indices === draw.indices),
    ),
    'Missing the approaching commuter’s colour pass at the same detail level',
  )
}
