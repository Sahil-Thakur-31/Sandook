import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addMonths, next, periodName, periods } from '../shared/repeat.ts'
import { REPEATS } from '../shared/schema.ts'

const run = (due: string, every: string, n: number, first = due) => { const out = [due]; for (let i = 0; i < n; i++) out.push(next(out.at(-1)!, every, first)!); return out }

test('a bill due on the 31st uses the last day of short months, then goes back to the 31st', () => {
  assert.deepEqual(run('2026-12-31', 'Every month', 5), ['2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31'])
  assert.deepEqual(run('2027-01-30', 'Every month', 2), ['2027-01-30', '2027-02-28', '2027-03-30'])
  assert.deepEqual(run('2026-08-31', 'Every 6 months', 2), ['2026-08-31', '2027-02-28', '2027-08-31'])
})
test('leap years', () => {
  assert.equal(next('2028-01-31', 'Every month'), '2028-02-29')
  assert.deepEqual(run('2028-02-29', 'Every year', 4), ['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29'])
  assert.equal(next('2028-02-22', 'Every week'), '2028-02-29'); assert.equal(next('2028-02-29', 'Every week'), '2028-03-07'); assert.equal(addMonths('2099-12-31', 2), '2100-02-28')
})
test('without a first due date the current one decides, and a date moved by hand starts a new schedule', () => {
  assert.equal(next('2027-02-28', 'Every month'), '2027-03-28')
  assert.equal(next('2027-02-28', 'Every month', '2026-12-31'), '2027-03-31')
  assert.equal(next('2027-02-10', 'Every month', '2026-12-31'), '2027-03-10')
})
test('two missed months are two unpaid periods', () => {
  assert.deepEqual(periods('2026-11-05', 'Every month', '2026-12-29'), ['2026-11-05', '2026-12-05'])
  assert.deepEqual(periods('2026-12-31', 'Every month', '2027-03-31', '2026-10-31'), ['2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31'])
  assert.deepEqual(periods('2027-01-05', 'Every month', '2026-12-29'), []); assert.deepEqual(periods('2026-01-05', 'One time', '2026-12-29'), ['2026-01-05']); assert.equal(periods('2000-01-01', 'Every week', '2026-12-29').length, 600)
})
test('every choice in the list is understood, and a one-time bill ends', () => {
  for (const e of REPEATS) e === 'One time' ? assert.equal(next('2026-12-29', e), null) : assert.ok(next('2026-12-29', e)! > '2026-12-29', e)
  assert.equal(next('2026-12-29', undefined), null)
  assert.deepEqual([periodName('2026-12-05', 'Every month'), periodName('2026-12-05', 'Every year'), periodName('2026-12-05', 'Every week'), periodName('2026-12-05')], ['December 2026', '2026', '5 Dec 2026', 'December 2026'])
})
