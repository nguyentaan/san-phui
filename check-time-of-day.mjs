import assert from 'node:assert/strict'
import { resolveTimeOfDay } from './src/shared/utils/timeOfDay.ts'
assert.equal(resolveTimeOfDay('', null), 'night')
assert.equal(resolveTimeOfDay('', 'day'), 'day')
assert.equal(resolveTimeOfDay('?time=night', 'day'), 'night')
assert.equal(resolveTimeOfDay('?time=day', 'night'), 'day')
assert.equal(resolveTimeOfDay('?time=invalid', 'day'), 'day')
assert.equal(resolveTimeOfDay('?time=invalid', 'invalid'), 'night')
console.log('Day/night storage and URL preference checks passed')
