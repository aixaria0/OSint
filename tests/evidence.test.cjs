const test=require('node:test'), assert=require('node:assert/strict'), crypto=require('node:crypto');
const E=require('../src/evidence.js');
const s={purpose:'Review',collection:'Fixture',boundaries:'Synthetic only'};
const r={id:'r1',title:'Fixture',kind:'note',observed_at:'2026-01-01',source:'Local sample',review:'unreviewed',notes:''};
const row=(o={})=>({...r,...o});
test('SHA-256 independently matches standard implementation',()=>{
 for(const n of [0,1,55,56,57,64,65,127,128,511,4096]){const v='abc'.repeat(n);assert.equal(E.sha256(v),crypto.createHash('sha256').update(v).digest('hex'));}
 assert.equal(E.sha256('نمونه 🌿'),crypto.createHash('sha256').update('نمونه 🌿').digest('hex'));
});
test('JSON array and scoped import',()=>{assert.deepEqual(E.parseJSON(JSON.stringify([r])).records,[r]);assert.deepEqual(E.parseJSON(JSON.stringify({scope:s,records:[r]})).scope,s);});
test('RFC-style quoted CSV',()=>{const body='r1,"Title, with ""quote""",note,2026-01-01,local,unreviewed,"line 1\nline 2"';const out=E.parseCSV(E.FIELDS.join(',')+'\r\n'+body+'\r\n').records[0];assert.equal(out.title,'Title, with "quote"');assert.equal(out.notes,'line 1\nline 2');});
test('manifest deterministic across ordering and JSON property order',()=>{const r2=row({id:'a2',title:'Another'});const a=E.bundle(s,[r,r2]);const b=E.bundle({...s},[r2,r]);assert.deepEqual(a,b);assert.equal(E.verify(JSON.parse(JSON.stringify(a))).manifest.sha256,a.manifest.sha256);assert.equal(E.parseJSON(JSON.stringify(a)).records.length,2);});
test('manifest rejects evidence, scope, record hash, wrong order and extra field tampering',()=>{const base=E.bundle(s,[r,row({id:'r2'})]);for(const modify of [b=>b.records[0].notes='changed',b=>b.scope.purpose='different',b=>b.manifest.records[0].sha256='0'.repeat(64),b=>b.records.reverse(),b=>b.extra='unexpected']){const b=structuredClone(base);modify(b);assert.throws(()=>E.verify(b));}});
test('reject invalid schema and duplicate IDs',()=>{for(const bad of [row({id:'bad space'}),row({kind:'other'}),row({review:'unknown'}),row({observed_at:'2026-02-30'}),row({observed_at:'0000-01-01'}),row({title:''}),row({notes:'\u0000'}),row({notes:'\ud800'}),row({notes:'a'.repeat(2001)}),{...r,extra:1},{id:'only'}])assert.throws(()=>E.record(bad));assert.throws(()=>E.records([r,r]));assert.throws(()=>E.records(Array(1001).fill(r)));assert.throws(()=>E.parseJSON(' '.repeat(E.LIMIT+1)));assert.throws(()=>E.scope({...s,purpose:''}));});
test('reject malformed CSV',()=>{for(const v of ['bad,header\nfoo','id,title,kind,observed_at,source,review,notes\nx,"unterminated','id,title,kind,observed_at,source,review,notes\nx,"a"b','id,title,kind,observed_at,source,review,notes\nx,a,note,2026-01-01,local,unreviewed'])assert.throws(()=>E.parseCSV(v));});
test('filter and review changes',()=>{const values=[r,row({id:'r2',title:'Blue document',kind:'document',review:'inconclusive'})];assert.deepEqual(E.filter(values,{query:'BLUE',kind:'document',review:'inconclusive'}).map(x=>x.id),['r2']);assert.equal(E.filter(values,{review:'unreviewed'}).length,1);assert.notEqual(E.bundle(s,[r]).manifest.sha256,E.bundle(s,[row({review:'corroborated'})]).manifest.sha256);});
test('local processing works under denied network primitives',()=>{const before=global.fetch;let attempted=0;global.fetch=()=>{attempted++;throw Error('network denied');};try{const data=E.parseJSON(JSON.stringify([r]));assert.equal(E.verify(E.bundle(s,data.records)).records.length,1);assert.equal(attempted,0);}finally{global.fetch=before;}});

test('JSON duplicate members and nesting are refused',()=>{
 assert.throws(()=>E.parseJSON('{"scope":{},"scope":{},"records":[]}'),/Duplicate JSON field/);
 assert.throws(()=>E.parseJSON('{"scope":{},"sco\\u0070e":{},"records":[]}'),/Duplicate JSON field/);
 assert.throws(()=>E.parseJSON('['.repeat(34)+'0'+']'.repeat(34)),/nesting/);
});
