import { createDynamicStory } from '/engine/src/scene_builder.js';

const S = createDynamicStory({
  "name": "piri-reis-haritasi",
  "theme": "science",
  "envType": "ship_cabin",
  "heroProp": "captain_map_table",
  "leadId": "piri_reis",
  "leadArchetype": "ottoman_young",
  "sideArchetype": "renaissance_genius",
  "anchors": {
    "wide": "İspanyol",
    "climb": "Osmanlı",
    "bakin": "Bakın,",
    "objection": "uzaylılar",
    "analogy": "geometrisini",
    "reveal": "kilitledi",
    "finale": "çıkardı"
  }
});

export const NAME = S.NAME;
export const FPS = S.FPS;
export const setup = S.setup;
export const CUES = S.CUES;
export const frame = S.frame;
