import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadApp } from './load.mjs';
const A = loadApp(['lib/slip-lines.js','lib/slip-agent.js'],['slipXray','slipAgentCheck','SLIP_AGENT_DEMO','slipAgentLines']);
describe('payslip agent',()=>{
  it('demo payslip passes gross-net and pension checks',()=>{
    const f=A.slipAgentCheck(A.slipXray(A.slipAgentLines(A.SLIP_AGENT_DEMO.join('\n'))));
    assert.ok(f.some(x=>x.level==='ok'));
    assert.ok(!f.some(x=>x.title==='החשבון לא נסגר'));
  });
  it('flags missing pension and broken arithmetic',()=>{
    const f=A.slipAgentCheck(A.slipXray(A.slipAgentLines('סה"כ ברוטו 10000\nסה"כ ניכויים 1000\nנטו לתשלום 5000')));
    assert.ok(f.some(x=>x.level==='check'));
    assert.ok(f.some(x=>x.level==='missing'));
  });
});
