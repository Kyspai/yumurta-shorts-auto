import fs from 'node:fs';
import path from 'node:path';
import { trimSilenceAndSpeed } from '../tools/bosluk_kes.mjs';
import { extractWordTimings } from '../tools/kelime_saat.mjs';
import { buildLipEnvelope } from '../tools/zarf.mjs';
import { mixAudio } from '../tools/mix.mjs';

export async function applyAutoFixes(storyDir, report) {
  const overridePath = path.join(storyDir, 'qa_override.json');
  const ov = fs.existsSync(overridePath)
    ? JSON.parse(fs.readFileSync(overridePath, 'utf8'))
    : { satMul: 1, bloomMul: 1, contrastAdd: 0, liftAdd: [0, 0, 0] };

  const actions = [];
  const hints = new Set((report.failed || []).map((f) => f.fixHint).filter(Boolean));

  if (hints.has('boost_contrast')) {
    ov.gainMul = Number(((ov.gainMul || 1) * 1.14).toFixed(3));
    ov.contrastAdd = Number(((ov.contrastAdd || 0) + 0.04).toFixed(3));
    actions.push(`Aydinlik uc ve kontrast artirildi (gainMul=${ov.gainMul}, contrastAdd=${ov.contrastAdd})`);
  }

  if (hints.has('raise_purple_lift')) {
    ov.liftAdd = [
      Number((ov.liftAdd[0] + 0.025).toFixed(3)),
      Number((ov.liftAdd[1] + 0.018).toFixed(3)),
      Number((ov.liftAdd[2] + 0.042).toFixed(3))
    ];
    actions.push(`Karanlik uc mor/lacivert yonde yukseltildi (${ov.liftAdd.join(',')})`);
  }

  if (hints.has('cool_down_warmth')) {
    ov.bloomMul = Number(((ov.bloomMul || 1) * 0.85).toFixed(3));
    ov.satMul = Number(((ov.satMul || 1) * 0.94).toFixed(3));
    ov.liftAdd[2] = Number((ov.liftAdd[2] + 0.02).toFixed(3));
    actions.push(`Sicaklik dengelendi (bloomMul=${ov.bloomMul}, satMul=${ov.satMul})`);
  }

  if (hints.has('tune_bloom')) {
    const bright = report?.metrics?.visual?.avgBrightShare ?? 0;
    const factor = bright > 0.1 ? 0.62 : 1.2;
    ov.bloomMul = Number(Math.max(0.2, (ov.bloomMul || 1) * factor).toFixed(3));
    actions.push(`Isik halesi ayarlandi (bright=${(bright * 100).toFixed(1)}%, bloomMul=${ov.bloomMul})`);
  }

  fs.writeFileSync(overridePath, JSON.stringify(ov, null, 2));

  if (hints.has('retime_audio')) {
    const hamWav = path.join(storyDir, 'voice', 'ham.wav');
    const scriptTxt = path.join(storyDir, 'voice', 'script.txt');
    const voiceWav = path.join(storyDir, 'voice', 'voice.wav');
    const wordsJson = path.join(storyDir, 'voice', 'words.json');
    const envJson = path.join(storyDir, 'voice', 'env.json');
    if (fs.existsSync(hamWav)) {
      trimSilenceAndSpeed(hamWav, scriptTxt, voiceWav, 2.65);
      await extractWordTimings(voiceWav, scriptTxt, wordsJson);
      buildLipEnvelope(voiceWav, envJson, 30);
      mixAudio(storyDir);
      actions.push('Ses bosluklari ve temposu 2.65 kelime/sn hedefine yeniden hizalandi');
    }
  } else if (hints.has('remix_audio')) {
    mixAudio(storyDir);
    actions.push('Ses miksi -14 LUFS loudnorm ile yeniden olusturuldu');
  }

  console.log('AutoFix uygulandi:', actions.length ? actions.join(' | ') : 'yalnizca yeniden render');
  return actions;
}
