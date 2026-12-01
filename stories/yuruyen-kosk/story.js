import { createDynamicStory } from '/engine/src/scene_builder.js';

const S = createDynamicStory({
  name: 'yuruyen-kosk',
  theme: 'modern',
  heroProp: 'mansion_tree_rails',
  leadId: 'ataturk',
  leadArchetype: 'modern_officer',
  sideArchetype: 'modern_scientist',
  anchors: {
    wide: 'köşk',
    climb: 'Yalova',
    bakin: 'Bakın,',
    objection: 'kaydırılamaz',
    analogy: 'çekmece',
    reveal: 'rayları',
    finale: 'yüzden'
  }
});

export const NAME = S.NAME;
export const FPS = S.FPS;
export const setup = S.setup;
export const CUES = S.CUES;
export const frame = S.frame;
