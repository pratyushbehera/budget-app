const assert = require("node:assert/strict");

module.exports = async function testReconciliation({alex,riya,base,bank,totals}) {
  const path = base+"/"+bank+"/adjustments";
  const payload = {reason:"Opening correction",recordedPaise:10000,actualPaise:-123,version:0,requestId:"first"};
  const report = async () => (await alex("GET","dashboard?month=2026-01")).overview;
  const before = await report();
  await riya("GET",path,undefined,404);
  await riya("POST",path,payload,404);
  for(const patch of [{reason:" "},{actualPaise:1.5},{actualPaise:10000},{version:-1},{requestId:""}])
    await alex("POST",path,{...payload,...patch},400);
  await alex("POST",path,{...payload,recordedPaise:9999},409);
  const retry = () => alex("POST",path,payload,[200,201]);
  const [first,second] = await Promise.all([retry(),retry()]);
  assert.equal(first.adjustment._id,second.adjustment._id);
  assert.equal(first.adjustment.deltaPaise,-10123);
  await totals({Bank:-123,Wallet:0});
  assert.deepEqual(await report(),before);
  await alex("POST",path,{...payload,actualPaise:100},409);
  await alex("POST",path,{...payload,requestId:"late"},409);
  const correct = {recordedPaise:-123,actualPaise:10000,reason:"Recheck",version:1};
  await Promise.all(["a","b"].map(requestId=>alex("POST",path,{...correct,requestId},[201,409])));
  const {adjustments} = await alex("GET",path);
  assert.deepEqual(adjustments.map(row=>row.deltaPaise),[10123,-10123]);
  assert.equal((await alex("GET",path+"?before=2")).adjustments.length,1);
  await alex("POST",path,{...payload,requestId:"old-version"},409);
  await retry();
  await totals({Bank:10000,Wallet:0});
  console.log("PASS balance corrections, stale versions, retries, concurrency, history and report isolation");
};
