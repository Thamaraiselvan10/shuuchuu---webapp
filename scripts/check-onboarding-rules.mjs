// Quick check for src/utils/onboardingRules.js (SET-4). Run: node scripts/check-onboarding-rules.mjs
import assert from 'node:assert/strict';
import { shouldShowWelcome, shouldMarkExisting, holdArrival, isExistingUser } from '../src/utils/onboardingRules.js';

const T = '2026-12-04', Y = '2026-12-03';
assert.equal(isExistingUser({}), false);
assert.equal(isExistingUser({ tasks: 0, goals: 0 }), false);
assert.equal(isExistingUser({ tasks: 0, notes: 2 }), true);
// fresh user
assert.equal(shouldShowWelcome({ meta: null, existing: false }), true);
assert.equal(shouldMarkExisting({ meta: null, existing: false }), false);
// existing user: silent, no welcome
assert.equal(shouldShowWelcome({ meta: null, existing: true }), false);
assert.equal(shouldMarkExisting({ meta: null, existing: true }), true);
// already welcomed
assert.equal(shouldShowWelcome({ meta: { welcomed: T }, existing: false }), false);
assert.equal(shouldMarkExisting({ meta: { welcomed: T }, existing: true }), false);
// dev and special windows
assert.equal(shouldShowWelcome({ meta: null, existing: false, dev: true }), false);
assert.equal(shouldMarkExisting({ meta: null, existing: true, dev: true }), false);
assert.equal(shouldShowWelcome({ meta: null, existing: false, special: true }), false);
assert.equal(shouldMarkExisting({ meta: null, existing: true, special: true }), false);
// Arrival gate
assert.equal(holdArrival({ meta: undefined, today: T }), true);
assert.equal(holdArrival({ meta: null, today: T }), true);
assert.equal(holdArrival({ meta: { welcomed: T }, today: T }), true);
assert.equal(holdArrival({ meta: { welcomed: Y }, today: T }), false);
assert.equal(holdArrival({ meta: { welcomed: T, existing: true }, today: T }), false);
assert.equal(holdArrival({ meta: undefined, today: T, dev: true }), false);
console.log('onboardingRules: all checks passed');
