// The review harness resolves these two optional modules with a Vite plugin.
declare module 'preview-ground' {
  export const createHavelTerrain:
    | null
    | ((
        course: import('../../src/world/course').Circuit,
        sections: readonly import('../../src/grunewald/plan').Section[],
      ) => Promise<import('../../src/world/ground').Terrain>)
}
declare module 'preview-tower' {
  export const createKarlsberg:
    | null
    | ((
        course: import('../../src/world/course').Circuit,
        ground: import('../../src/grunewald/plan').Ground,
      ) => import('../../src/world/renderer').Stage)
  export const exclusions: readonly import('../../src/grunewald/plan').Exclusion[]
}
