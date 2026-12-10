import { createDynamicStory } from '/engine/src/scene_builder.js';

const S = createDynamicStory({
  "name": "arsimet-burgu",
  "theme": "ancient",
  "envType": "ancient_workshop",
  "heroProp": "science_mechanism",
  "leadId": "arsimet",
  "leadArchetype": "roman_general",
  "sideArchetype": "renaissance_genius",
  "anchors": {
    "wide": "Su",
    "climb": "aşağıdan",
    "bakin": "Bakın,",
    "objection": "çıkar",
    "analogy": "helisel",
    "reveal": "mekanizma",
    "finale": "akıtan"
  }
});

export const NAME = S.NAME;
export const FPS = S.FPS;
export const setup = S.setup;
export const CUES = S.CUES;
export const frame = S.frame;
