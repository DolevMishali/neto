// Pure calculations (no DOM): income tax, future value. Exposed to tests via NETO.calc.
/* pure calculations: no DOM, no randomness; window.NETO.calc exposes them to tests */
// monthly income tax on income from work: bracket by bracket, then credit points (never below zero)
function incomeTax(gross,pts){
  const g=Math.max(0,+gross||0),rows=[];let prev=0,before=0,marg=0;
  for(const [top,r] of RATES.tax.v){const inB=Math.max(0,Math.min(g,top)-prev);rows.push({from:prev,to:top,r,inB,tax:inB*r});before+=inB*r;if(g>prev)marg=r;prev=top}
  const credit=Math.min(before,Math.max(0,+pts||0)*RATES.creditPoint.v),tax=before-credit;
  return {g,rows,before,credit,tax,marg,avg:g?tax/g:0};
}
// future value: lump sum plus a monthly deposit, compounded monthly at annual rate r, for y years
function fv(l,m,r,y){let b=l;const mr=r/12;for(let i=0;i<Math.round(y*12);i++)b=b*(1+mr)+m;return b}
