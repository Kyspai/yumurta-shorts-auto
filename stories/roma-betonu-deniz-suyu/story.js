import { createDynamicStory } from '/engine/src/scene_builder.js';

const S = createDynamicStory({
  "name": "roma-betonu-deniz-suyu",
  "theme": "ancient",
  "envType": "harbor_outdoor",
  "heroProp": "roman_harbor_sea",
  "leadId": "vitruvius",
  "leadArchetype": "roman_general",
  "sideArchetype": "medieval_king",
  "anchors": {
    "wide": "dalgalar",
    "climb": "tüccarlar",
    "bakin": "Bakın,",
    "objection": "çürütür",
    "analogy": "kristallerine",
    "reveal": "volkanik",
    "finale": "güçlendi"
  }
});

export const NAME = S.NAME;
export const FPS = S.FPS;
export const setup = S.setup;
export const CUES = S.CUES;
export const frame = S.frame;
