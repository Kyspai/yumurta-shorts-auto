// 10 donemsel karakter arketipi + video ici / videolar arasi karakter kilidi

export const ARCHETYPES = {
  ottoman_elder: {
    robe: '#2e3f6e', sash: '#b94148', collar: 'kaftan',
    hat: 'turban', hatColor: '#f2eadb', beard: 'long', beardColor: '#dcd9e4'
  },
  ottoman_young: {
    robe: '#355c63', sash: '#d49d46', collar: 'kaftan',
    hat: 'fez', hatColor: '#a82936', beard: 'mustache', beardColor: '#3f3548'
  },
  roman_general: {
    robe: '#7d2a34', sash: '#d9b054', collar: 'toga',
    hat: 'laurel', hatColor: '#c9a444', beard: 'none', beardColor: '#4a4052'
  },
  mongol_khan: {
    robe: '#4a3d68', sash: '#c4543e', collar: 'fur',
    hat: 'fur_cap', hatColor: '#6f5140', beard: 'mustache', beardColor: '#352c3e'
  },
  medieval_king: {
    robe: '#5e2c48', sash: '#e0b44c', collar: 'cape',
    hat: 'crown', hatColor: '#e6be52', beard: 'short', beardColor: '#52445a'
  },
  knight_commander: {
    robe: '#566078', sash: '#b03842', collar: 'armor',
    hat: 'helmet', hatColor: '#8d96ad', beard: 'none', beardColor: '#484052'
  },
  renaissance_genius: {
    robe: '#473a62', sash: '#c89242', collar: 'ruff',
    hat: 'beret', hatColor: '#7a2f46', beard: 'long', beardColor: '#cfd0de'
  },
  modern_officer: {
    robe: '#2b364d', sash: '#8a343c', collar: 'suit',
    hat: 'none', hatColor: '#2b364d', beard: 'none', beardColor: '#443a4c'
  },
  modern_scientist: {
    robe: '#dce2ef', sash: '#3e5c8a', collar: 'labcoat',
    hat: 'none', hatColor: '#dce2ef', beard: 'short', beardColor: '#5a5568'
  },
  plague_doctor: {
    robe: '#332d48', sash: '#7c5d42', collar: 'cape',
    hat: 'brim_hat', hatColor: '#3f3654', beard: 'none', beardColor: '#332d48'
  }
};

// Kalici tarihsel karakter kilidi: ayni kisi her videoda ayni kiyafetle cikar
export const KNOWN_CHARACTERS = {
  sinan:     { archetype: 'ottoman_elder', seed: 1 },
  ataturk:   { archetype: 'modern_officer', seed: 11, robe: '#263147', sash: '#9c2f3b' },
  arsimet:   { archetype: 'roman_general', seed: 21, robe: '#524b78', hat: 'none', beard: 'long', beardColor: '#dcdce8' },
  piri_reis: { archetype: 'ottoman_young', seed: 31, robe: '#264d66', hat: 'turban', hatColor: '#e6dcc8', beard: 'short' }
};

const ALT_ROBES = ['#4f3966', '#2e595e', '#6d3948', '#3c4c78', '#5c4d3c', '#385c4a'];

export class CharacterRegistry {
  constructor() {
    this.locked = new Map();
    this.usedSignatures = new Set();
  }

  resolve(id, preferredArchetype = 'ottoman_elder', overrides = {}) {
    const key = String(id).toLowerCase();
    // Ayni karakter her zaman ayni kiyafeti giyer (kilit)
    if (this.locked.has(key)) return { ...this.locked.get(key) };

    const known = KNOWN_CHARACTERS[key] || {};
    const archName = overrides.archetype || known.archetype || preferredArchetype;
    const base = ARCHETYPES[archName] || ARCHETYPES.ottoman_elder;

    let spec = {
      id: key,
      archetype: archName,
      height: 1.72,
      seed: known.seed || (this.locked.size + 1) * 7,
      ...base,
      ...known,
      ...overrides
    };

    // Farkli karakterlerin ayni kiyafeti giymesini engelle
    let sig = `${spec.robe}|${spec.hat}|${spec.collar}`;
    let salt = 0;
    while (this.usedSignatures.has(sig) && salt < ALT_ROBES.length) {
      spec.robe = ALT_ROBES[(this.locked.size + salt) % ALT_ROBES.length];
      sig = `${spec.robe}|${spec.hat}|${spec.collar}`;
      salt++;
    }

    this.usedSignatures.add(sig);
    this.locked.set(key, spec);
    return { ...spec };
  }

  manifest() {
    return Array.from(this.locked.values());
  }
}
