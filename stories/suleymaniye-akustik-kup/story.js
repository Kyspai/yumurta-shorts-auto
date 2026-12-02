import { createDynamicStory } from '/engine/src/scene_builder.js';

const S = createDynamicStory({
  "name": "suleymaniye-akustik-kup",
  "theme": "ottoman",
  "heroProp": "dome_acoustic_jars",
  "leadId": "sinan",
  "leadArchetype": "ottoman_elder",
  "sideArchetype": "ottoman_young",
  "anchors": {
    "wide": "Mimar",
    "climb": "dev",
    "bakin": "Bakın,",
    "objection": "Ses yansısın diye taşları oymuşlardır herhalde",
    "analogy": "Boş şişeye üflediğimizde çıkan o tok ses var ya",
    "reveal": "Akustik tuzak",
    "finale": "iste"
  }
});

export const NAME = S.NAME;
export const FPS = S.FPS;
export const setup = S.setup;
export const CUES = S.CUES;
export const frame = S.frame;
