import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePlacement,
  calculateSynodicPeriodDays,
  detectAspectBetween,
  lahiriAyanamsaDeg,
  shortestAngle,
  toAbsoluteLongitude,
} from './astrology-engine';

test('toAbsoluteLongitude and shortestAngle calculate exact ecliptic geometry', () => {
  assert.equal(toAbsoluteLongitude('Aries', 27), 27);
  assert.equal(toAbsoluteLongitude('Scorpio', 4), 214);
  assert.equal(shortestAngle(27, 214), 173);
  assert.equal(shortestAngle(355, 5), 10);
});

test('detectAspectBetween identifies out-of-sign Opposition (Aries 27° vs Scorpio 4°)', () => {
  const res = detectAspectBetween('Aries', 27, 'Scorpio', 4);
  assert.equal(res.aspect, 'Opposition');
  assert.equal(res.actualAngle, 173);
  assert.equal(res.orb, 7);
  assert.equal(res.wholeSignAngle, 150);
  assert.equal(res.isOutOfSign, true);
});

test('detectAspectBetween identifies out-of-sign Square (Pisces 28° vs Cancer 1°)', () => {
  const res = detectAspectBetween('Pisces', 28, 'Cancer', 1);
  assert.equal(res.aspect, 'Square');
  assert.equal(res.actualAngle, 93);
  assert.equal(res.orb, 3);
  assert.equal(res.wholeSignAngle, 120);
  assert.equal(res.isOutOfSign, true);
});

test('analyzePlacement scores Venus at 27° Pisces (exact Exaltation +4) & converts to Sidereal Lahiri', () => {
  const res = analyzePlacement('Venus', 'Pisces', 27, 2026);
  assert.equal(res.input.planet, 'Venus');
  assert.equal(res.input.sign, 'Pisces');
  assert.equal(res.essentialDignity.computedScoreExTriplicity, 4);
  assert.ok(res.essentialDignity.conditions.some((c) => c.includes('Exaltation (+4)')));
  assert.equal(res.decans.decanNumber, 3);
  assert.equal(res.decans.modernTriplicity.subSign, 'Scorpio');
  assert.equal(res.decans.traditionalChaldeanFaceRuler, 'Mars');
  assert.equal(res.egyptianTermRuler, 'Mars');
  assert.equal(res.siderealLahiri.siderealSign, 'Pisces');
  assert.equal(res.siderealLahiri.shiftedSign, false);
});

test('analyzePlacement shifts 15.5° Leo Tropical to Cancer Sidereal under 2026 Lahiri Ayanamsa', () => {
  const ayanamsa = lahiriAyanamsaDeg(2026);
  assert.ok(ayanamsa > 24.2 && ayanamsa < 24.3);
  const res = analyzePlacement('Matahari', 'Leo', 15.5, 2026);
  assert.equal(res.essentialDignity.computedScoreExTriplicity, 5);
  assert.equal(res.siderealLahiri.siderealSign, 'Cancer');
  assert.equal(res.siderealLahiri.shiftedSign, true);
});

test('calculateSynodicPeriodDays computes Mars synodic cycle (~780 days)', () => {
  const marsSynodic = calculateSynodicPeriodDays(686.98);
  assert.ok(marsSynodic > 778 && marsSynodic < 782);
});
