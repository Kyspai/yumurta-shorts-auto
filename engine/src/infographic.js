// Parsomen kesit diyagrami katmani (sir aciklanirken 3.2 sn ust guvenli alanda)

export function drawDiagramCard(g, diagram, t, W, H) {
  if (!diagram || !diagram.type) return;
  const t0 = diagram.t_start ?? 16.5;
  const dur = diagram.dur ?? 3.2;
  if (t < t0 || t > t0 + dur) return;

  const age = t - t0;
  let scale = 1;
  let alpha = 1;
  if (age < 0.3) {
    const u = age / 0.3;
    scale = 1 - Math.exp(-7 * u) * Math.cos(10 * u);
    alpha = Math.min(1, u * 3);
  } else if (age > dur - 0.35) {
    alpha = Math.max(0, (dur - age) / 0.35);
    scale = 0.96 + 0.04 * alpha;
  }

  const s = W / 1080;
  const cardW = 760 * s;
  const cardH = 310 * s;
  const cx = W / 2;
  const cy = H * 0.23;

  g.save();
  g.globalAlpha = alpha;
  g.translate(cx, cy);
  g.scale(scale, scale);

  // Parsomen kart govdesi + murdum dis cizgi
  g.fillStyle = 'rgba(244, 233, 206, 0.95)';
  g.strokeStyle = '#2a1a2c';
  g.lineWidth = 6 * s;
  g.beginPath();
  g.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 22 * s);
  g.fill();
  g.stroke();

  // Ic altin cerceve
  g.strokeStyle = '#c4964c';
  g.lineWidth = 2.5 * s;
  g.strokeRect(-cardW / 2 + 12 * s, -cardH / 2 + 12 * s, cardW - 24 * s, cardH - 24 * s);

  const prog = Math.min(1, age / (dur * 0.75));
  g.strokeStyle = '#2a1a2c';
  g.fillStyle = '#2a1a2c';
  g.lineWidth = 4 * s;
  g.lineCap = 'round';

  if (diagram.type === 'acoustic_wave') {
    // Kubbe + 3 kup + yayilan ses dalgalari
    g.beginPath();
    g.arc(0, 40 * s, 120 * s, Math.PI, Math.PI * 2);
    g.stroke();
    for (const ang of [-0.65, 0, 0.65]) {
      const jx = Math.sin(ang) * 112 * s;
      const jy = 40 * s - Math.cos(ang) * 112 * s;
      g.fillStyle = '#b96944';
      g.beginPath();
      g.arc(jx, jy, 16 * s, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    g.strokeStyle = '#2a5a9e';
    for (let i = 0; i < 3; i++) {
      const r = (24 + ((prog * 90 + i * 32) % 95)) * s;
      g.beginPath();
      g.arc(0, 28 * s, r, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
    }
  } else if (diagram.type === 'rail_shift') {
    // Raylar + kayan kosk + ok
    g.beginPath();
    g.moveTo(-240 * s, 50 * s);
    g.lineTo(240 * s, 50 * s);
    g.stroke();
    const hx = (-40 - prog * 110) * s;
    g.fillStyle = '#ece3d0';
    g.fillRect(hx - 48 * s, -20 * s, 96 * s, 68 * s);
    g.strokeRect(hx - 48 * s, -20 * s, 96 * s, 68 * s);
    g.fillStyle = '#b8323a';
    g.beginPath();
    g.moveTo(hx - 58 * s, -20 * s);
    g.lineTo(hx, -66 * s);
    g.lineTo(hx + 58 * s, -20 * s);
    g.closePath();
    g.fill();
    g.stroke();
    // Sagda cinar agaci
    g.fillStyle = '#39754f';
    g.beginPath();
    g.arc(145 * s, -26 * s, 44 * s, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  } else if (diagram.type === 'gear_ratio') {
    for (const [gx, gy, r, dir] of [[-75, -6, 54, 1], [34, -6, 36, -1.5], [108, -6, 28, 2]]) {
      g.save();
      g.translate(gx * s, gy * s);
      g.rotate(age * dir * 1.4);
      g.fillStyle = '#c89b4b';
      g.beginPath();
      g.arc(0, 0, r * s, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#f4e9ce';
      g.beginPath();
      g.arc(0, 0, r * 0.35 * s, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
    }
  } else {
    // Genel kesit akis semasi (mineral / su / basincli sistem)
    g.strokeStyle = '#2a5a9e';
    g.beginPath();
    g.moveTo(-210 * s, 25 * s);
    g.quadraticCurveTo(0, -65 * s, 210 * s, 25 * s);
    g.stroke();
    const px = (-210 + prog * 420) * s;
    g.fillStyle = '#b8323a';
    g.beginPath();
    g.arc(px, (-20 + Math.pow((prog - 0.5) * 2, 2) * 45) * s, 15 * s, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  // Alt etiket
  g.fillStyle = '#2a1a2c';
  g.font = `900 ${32 * s}px "Segoe UI Black", "Arial Black", "DejaVu Sans", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText((diagram.label || 'MEKANİZMA KESİTİ').toLocaleUpperCase('tr-TR').slice(0, 34), 0, cardH * 0.34);
  g.restore();
}
