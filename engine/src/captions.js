export function groupWords(words = []) {
  const groups = [];
  let i = 0;
  while (i < words.length) {
    const cur = words[i];
    const wText = (cur.word || '').trim();
    const hasPunct = /[.,!?;:]$/.test(wText);
    const next = words[i + 1];
    if (
      wText.length <= 3 &&
      !hasPunct &&
      next &&
      wText.length + 1 + (next.word || '').trim().length <= 14
    ) {
      groups.push({
        text: `${wText} ${(next.word || '').trim()}`,
        start: cur.start,
        end: next.end
      });
      i += 2;
    } else {
      groups.push({
        text: wText,
        start: cur.start,
        end: cur.end
      });
      i += 1;
    }
  }
  for (let k = 0; k < groups.length - 1; k++) {
    groups[k].until = groups[k + 1].start;
  }
  if (groups.length) {
    groups[groups.length - 1].until = groups[groups.length - 1].end + 0.35;
  }
  return groups;
}

export function drawCaption(g, groups, t, W, H) {
  if (!groups || !groups.length) return;
  let active = null;
  for (let i = 0; i < groups.length; i++) {
    const gr = groups[i];
    if (t >= gr.start && t < gr.until) {
      active = gr;
      break;
    }
  }
  if (!active || !active.text) return;

  const age = Math.max(0, t - active.start);
  const txt = active.text;
  const low = txt.toLocaleLowerCase('tr-TR');
  const isDanger = /imkânsız|imkansız|çürüm|yasak|ölüm|felaket|hata|tehlike|sıfır|hiç/.test(low);
  const isPower = isDanger || /^["“]|["”]$|\d|sırrı|dahi|neden|bakın|yüzlerce|binlerce|mucize|gerçek|aslında/.test(low);
  const popPeak = isPower ? 1.12 : 1.06;
  const pop = age < 0.08 ? popPeak - (age / 0.08) * (popPeak - 1) : 1;
  const s = ((isPower ? 78 : 74) * W) / 1080 * pop;
  const y = H * 0.7;

  g.save();
  g.font = `900 ${s}px "Segoe UI Black", "Arial Black", "DejaVu Sans", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.miterLimit = 2;

  g.shadowColor = 'rgba(10, 6, 20, 0.55)';
  g.shadowBlur = s * 0.18;
  g.shadowOffsetY = s * 0.06;
  g.strokeStyle = '#140c1c';
  g.lineWidth = s * 0.2;
  g.strokeText(txt, W / 2, y);

  g.shadowColor = 'transparent';
  g.fillStyle = isDanger ? '#ff7070' : isPower ? '#ffd452' : '#ffffff';
  g.fillText(txt, W / 2, y);
  g.restore();
}

// Ilk 2.4 saniyede yaylanan (spring overshoot) 3-saniye kanca + Instagram kapak karti
export function drawHookCard(g, title, t, W, H) {
  if (!title || t > 2.4) return;
  const clean = title.replace(/#shorts/gi, '').trim().toLocaleUpperCase('tr-TR');
  if (!clean) return;

  // Spring overshoot giris (0..0.32s) + yumusak cikis (2.05..2.4s)
  let scale = 1;
  let alpha = 1;
  if (t < 0.32) {
    const u = t / 0.32;
    scale = 1 - Math.exp(-7 * u) * Math.cos(10 * u);
    alpha = Math.min(1, u * 3);
  } else if (t > 2.05) {
    alpha = Math.max(0, 1 - (t - 2.05) / 0.35);
    scale = 0.96 + 0.04 * alpha;
  }

  const fontSize = (46 * W) / 1080;
  const maxW = W * 0.78;
  g.save();
  g.globalAlpha = alpha;
  g.translate(W / 2, H * 0.2);
  g.scale(scale, scale);
  g.font = `900 ${fontSize}px "Segoe UI Black", "Arial Black", "DejaVu Sans", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  // Satirlara bol (max 2 satir)
  const words = clean.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (g.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  const shown = lines.slice(0, 2);

  const padX = (34 * W) / 1080;
  const padY = (20 * W) / 1080;
  const lineH = fontSize * 1.22;
  const boxW = Math.min(maxW + padX * 2, Math.max(...shown.map((l) => g.measureText(l).width)) + padX * 2);
  const boxH = shown.length * lineH + padY * 1.6;
  const r = (18 * W) / 1080;

  // Koyu murdum-lacivert kart + altin kenar
  g.fillStyle = 'rgba(26, 18, 42, 0.86)';
  g.strokeStyle = '#ffcb74';
  g.lineWidth = (4 * W) / 1080;
  g.beginPath();
  g.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, r);
  g.fill();
  g.stroke();

  g.fillStyle = '#ffffff';
  shown.forEach((line, idx) => {
    const ly = (idx - (shown.length - 1) / 2) * lineH;
    g.fillText(line, 0, ly);
  });
  g.restore();
}
