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
  const pop = age < 0.07 ? 1.06 - (age / 0.07) * 0.06 : 1;
  const s = (74 * W) / 1080 * pop;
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
  g.strokeText(active.text, W / 2, y);

  g.shadowColor = 'transparent';
  g.fillStyle = '#ffffff';
  g.fillText(active.text, W / 2, y);
  g.restore();
}
