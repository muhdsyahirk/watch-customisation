// What time the watch shows. Live mode ticks like a mechanical movement
// (6 beats a second); pose mode freezes the hands at 10:10 like a catalogue photo.

const SYNODIC = 29.530588853; // days between new moons
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);

export function moonPhase(ms) {
  const days = (ms - NEW_MOON) / 86400000;
  return ((days / SYNODIC) % 1 + 1) % 1; // 0 = new, 0.5 = full
}

export function createChrono() {
  return { running: false, startedAt: 0, banked: 0 };
}
export function chronoElapsed(c, now) {
  return c.banked + (c.running ? now - c.startedAt : 0);
}
export function chronoStartStop(c, now) {
  if (c.running) { c.banked += now - c.startedAt; c.running = false; }
  else { c.startedAt = now; c.running = true; }
}
export function chronoReset(c) {
  if (!c.running) c.banked = 0;
}

/**
 * Angles (degrees) and calendar values for the hands and windows.
 * beats: hand steps per second (6 for a 21,600 bph movement).
 */
export function watchTime({ now = Date.now(), pose = false, chrono, gmtOffset = 0, beats = 6 } = {}) {
  const d = new Date(now);
  const elapsed = chrono ? chronoElapsed(chrono, now) : 0;
  const csec = Math.floor((elapsed / 1000) * 8) / 8; // chronographs often beat 8 times a second
  let sec, min, hr, gmtH;
  if (pose) {
    sec = 36; min = 10 - 0.4; hr = 10 + min / 60; gmtH = 15.5;
  } else {
    sec = d.getSeconds() + Math.floor((d.getMilliseconds() / 1000) * beats) / beats;
    min = d.getMinutes() + sec / 60;
    hr = (d.getHours() % 12) + min / 60;
    gmtH = (((d.getHours() + gmtOffset) % 24) + 24) % 24 + min / 60;
  }
  return {
    hour: hr * 30,
    min: min * 6,
    sec,
    gmt: gmtH * 15,
    chronoSec: pose ? 0 : csec % 60,
    chronoMin: pose ? 0 : (elapsed / 60000) % 30,
    chronoHr: pose ? 0 : (elapsed / 3600000) % 12,
    date: d.getDate(),
    day: d.getDay(),
    moon: moonPhase(now),
    power: 0.72,
    stepKey: pose ? 'pose' : `${Math.floor(now / (1000 / beats))}|${Math.floor(elapsed / 125)}`,
  };
}
