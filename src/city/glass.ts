// Analytic room boxes behind the window. No transparent pass, cubemap or external textures.
export const glass = /* glsl */ `
  vec3 cityRoom(vec2 pane, vec3 incoming, float room, bool shop, float detail) {
    // Intersect the eye ray with ceiling, floor, side walls and the back of the room.
    vec3 origin = vec3(pane, 0.0);
    vec3 side = vec3(incoming.x < 0.0 ? -1.65 : 1.65, incoming.y < 0.0 ? -1.36 : 1.36, 3.2);
    vec3 travel = abs(side - origin) / max(abs(incoming), vec3(0.001));
    float t = min(travel.z, min(travel.y, travel.x));
    vec3 hit = origin + t * incoming;
    float ceiling = smoothstep(1.34, 1.36, hit.y);
    float floorMask = smoothstep(1.34, 1.36, -hit.y);
    vec3 wall = mix(vec3(0.022, 0.032, 0.043), vec3(0.18, 0.138, 0.096), room * room);
    wall *= (1.0 - 0.28 * step(travel.x, travel.z)) * (1.0 - floorMask * 0.48);
    wall += vec3(0.032, 0.03, 0.025) * ceiling;
    float strip = cityBand(hit.z - 1.5, 0.11, 0.07) * cityBand(hit.x, 0.88, 0.08);
    wall += vec3(0.68, 0.48, 0.27) * strip * ceiling * step(0.53, room);
    if (shop) {
      // Display cases behind the glass and a lit horizontal shelf.
      float bottles = cityNoise(vec2(floor(hit.x * 6.0), floor(hit.y * 3.0)));
      wall *= 1.0 + 1.25 * bottles * step(hit.y, -0.21);
      wall += vec3(0.27, 0.156, 0.061) * cityBand(hit.y + 0.22, 0.026, 0.04);
    }
    float blindEdge = room * 3.31 - 2.85;
    float blind = step(0.72, room) * smoothstep(blindEdge - 0.03, blindEdge + 0.03, pane.y);
    vec3 fabric = vec3(0.29, 0.265, 0.212) * (1.0 + 0.10 * cos(pane.y * 92.0) * detail);
    float curtains = smoothstep(0.42 + room, 0.48 + room, abs(pane.x)) * step(0.16, room);
    fabric *= 0.88 + 0.12 * sin(pane.x * 48.0) * detail;
    return mix(wall, fabric, max(blind, curtains * 0.84));
  }

  vec3 cityReflection(vec3 direction, float room, float edge, bool office) {
    // The opposite bank breaks up the reflected horizon. Individual panes vary in tilt.
    float azimuth = direction.x * 39.0 + direction.z * 58.0;
    float horizon = 0.015 + cityNoise(vec2(floor(azimuth), 19.0)) * 0.06;
    float altitude = direction.y + (room - 0.5) * 0.029;
    float sky = smoothstep(horizon - 0.018, horizon + 0.018, altitude);
    vec3 atmosphere = mix(vec3(0.54, 0.56, 0.54), vec3(0.12, 0.284, 0.42), smoothstep(0.0, 0.45, altitude));
    float sunset = pow(max(0.0, dot(direction, normalize(vec3(-1.0, 0.21, 0.24)))), 26.0);
    atmosphere += sunset * vec3(0.74, 0.376, 0.125);
    vec3 reflected = mix(vec3(0.039, 0.052, 0.059), atmosphere, sky);
    return reflected * ((office ? 0.37 : 0.135) + edge * 0.4) * (0.77 + room * 0.35);
  }

  vec3 cityPanel(vec2 cell, float floors) {
    // The Colorium's red crown and alternating fields of coloured cladding.
    float code = cityNoise(vec2(cell.x, cell.y + 0.5));
    if (cell.y > floors - 1.1) return vec3(0.56, 0.025, 0.014);
    if (code < 0.17) return vec3(0.58, 0.092, 0.041);
    if (code < 0.3) return vec3(0.045, 0.205, 0.26);
    if (code < 0.42) return vec3(0.74, 0.465, 0.059);
    if (code < 0.59) return vec3(0.71, 0.71, 0.666);
    if (code < 0.74) return vec3(0.305, 0.407, 0.325);
    return vec3(0.12, 0.114, 0.13);
  }
`
