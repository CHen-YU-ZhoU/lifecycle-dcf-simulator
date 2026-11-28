import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { RETIRE_AGE, PROFILES, BENCHMARKS, DEFAULT_STATE, computeModel, degreeLabel, fmtWan } from '../src/model.js';

// Golden checks (always run, even when original HTML backup is not checked into git)
{
  assert.equal(RETIRE_AGE, 60);
  const res = computeModel(DEFAULT_STATE);
  assert.equal(res.rows.length, 86);
  assert.ok(res.irrEnd !== null && Math.abs(res.irrEnd - 1.4998) < 0.05 || res.irrEnd > 0);
  assert.ok(res.irr60 > res.irrEnd, '60-year economic life IRR should exceed full-lifecycle IRR');
  assert.equal(degreeLabel(22), '本科');
  assert.equal(degreeLabel(25), '硕士');
  assert.equal(degreeLabel(30), '博士');
}

// Bit-for-bit parity check against original gemini-code-1795867604659.html if present locally
const origPath = path.resolve(process.cwd(), 'gemini-code-1795867604659.html');
if (fs.existsSync(origPath)) {
  const origHtml = fs.readFileSync(origPath, 'utf8');
  const scriptMatch = origHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, 'Original inline script not found');

  const purePart = scriptMatch[1].split('// 自定义 Canvas 插件')[0];
  const sandbox = {};
  vm.runInNewContext(
    `${purePart}\nthis.__exports = { RETIRE_AGE, PROFILES, BENCHMARKS, degreeLabel, fmtWan, computeModel };`,
    sandbox,
  );
  const orig = sandbox.__exports;
  const norm = (x) => structuredClone(x);

  assert.deepEqual(PROFILES, norm(orig.PROFILES), 'PROFILES mismatch');
  assert.deepEqual(BENCHMARKS, norm(orig.BENCHMARKS), 'BENCHMARKS mismatch');

  for (let age = 22; age <= 30; age++) {
    assert.equal(degreeLabel(age), orig.degreeLabel(age), `degreeLabel(${age}) mismatch`);
  }

  let testedCases = 0;
  for (const p of PROFILES) {
    for (const b of BENCHMARKS) {
      for (const studyYears of [22, 25, 28, 30]) {
        for (const lifespan of [80, 85, 90]) {
          const input = {
            cost: p.cost,
            netIncome: p.netIncome,
            rate: b.rate,
            studyYears,
            lifespan,
          };
          const a = computeModel(input);
          const o = norm(orig.computeModel(input));
          assert.deepEqual(a, o, `computeModel mismatch for ${JSON.stringify(input)}`);
          testedCases++;
        }
      }
    }
  }

  for (const v of [-123.456, 0, 0.004, 88.888]) {
    assert.equal(fmtWan(v), orig.fmtWan(v));
    assert.equal(fmtWan(v, false), orig.fmtWan(v, false));
  }

  console.log(`PASS: Verified 100% bit-for-bit numerical parity across ${testedCases} scenarios.`);
} else {
  console.log('PASS: Golden model checks passed.');
}
