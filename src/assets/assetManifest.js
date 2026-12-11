export const TEXTURE_KEYS = Object.freeze({
  SOUNDBOARD_BODY: 'tex-soundboard-body',
  RHEOSTAT_COIL: 'tex-rheostat-coil',
  CONVEYOR_CARRIAGE: 'tex-conveyor-carriage',
  DISSONANT_NODE: 'tex-dissonant-node',
  RESONANCE_GATE: 'tex-resonance-gate'
});

export const ASSET_MANIFEST = Object.freeze({
  proceduralTextures: Object.values(TEXTURE_KEYS),
  externalImages: [],
  audio: ['procedural-webaudio']
});
