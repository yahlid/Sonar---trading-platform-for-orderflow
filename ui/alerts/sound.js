/* Short sounds. */

import { persist } from '../app/saved.js';
import { $ } from '../common/dom.js';
import { icon } from '../common/icons.js';
import { renderSettings } from '../settings/window.js';
import { settings } from '../state.js';

let audio = null;
export function beep(up) {
  if (settings.alerts.mute) return;
  try {
    audio ||= new AudioContext();
    audio.resume();
    const t = audio.currentTime + 0.02,
      vol = audio.createGain();
    vol.connect(audio.destination);
    vol.gain.setValueAtTime(0, t);
    [
      [0, up ? 660 : 880],
      [0.13, up ? 880 : 587],
    ].forEach(([at, hz]) => {
      const o = audio.createOscillator();
      o.type = 'triangle';
      o.frequency.value = hz;
      o.connect(vol);
      vol.gain.linearRampToValueAtTime(settings.alerts.volume * 0.5, t + at + 0.01);
      vol.gain.exponentialRampToValueAtTime(0.001, t + at + 0.12);
      o.start(t + at);
      o.stop(t + at + 0.13);
    });
  } catch {
    /* no sound device */
  }
}

export function setMute(v) {
  settings.alerts.mute = v;
  persist();
  syncSound();
  if (!v) beep(true);
}

export function syncSound() {
  const b = $('soundButton'),
    m = settings.alerts.mute;
  b.replaceChildren(icon(m ? 'mute' : 'sound'));
  b.title = b.ariaLabel = m ? 'Sound is off' : 'Sound is on';
  b.classList.toggle('off', m);
}

export function setUpSound() {
  $('soundButton').onclick = () => {
    setMute(!settings.alerts.mute);
    renderSettings();
  };
}
