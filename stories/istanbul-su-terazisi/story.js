import { createDynamicStory } from '/engine/src/scene_builder.js';

const S = createDynamicStory({
  "name": "istanbul-su-terazisi",
  "theme": "ottoman",
  "envType": "harbor_outdoor",
  "heroProp": "science_mechanism",
  "leadId": "sinan",
  "leadArchetype": "ottoman_elder",
  "sideArchetype": "ottoman_young",
  "anchors": {
    "wide": "insan",
    "climb": "şehirde",
    "bakin": "Bakın,",
    "objection": "çark",
    "analogy": "derinlik",
    "reveal": "bileşik",
    "finale": "mühendisleri"
  }
});

export const NAME = S.NAME;
export const FPS = S.FPS;
export const setup = S.setup;
export const CUES = S.CUES;
export const frame = S.frame;
