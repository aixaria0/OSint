/* OSint Evidence Desk — portable evidence processing, no network. */
(function (root) {
  'use strict';
  const VERSION = 'osint-evidence/v1';
  const LIMIT = 3 * 1024 * 1024, MAX = 1000;
  const FIELDS = ['id','title','kind','observed_at','source','review','notes'];
  const SCOPE = ['purpose','collection','boundaries'];
  const KINDS = ['observation','document','note'];
  const REVIEWS = ['unreviewed','corroborated','contradicted','inconclusive'];
  const encoder = new TextEncoder();
  function fail(message) { throw new Error(message); }
  function text(value, name, max, allowBlank=false) {
    if (typeof value !== 'string' || value.length > max ||
        /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value) ||
        /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(value))
      fail('Invalid '+name+' (maximum '+max+' characters)');
    if (!allowBlank && !value.trim()) fail(name+' is required');
    return value;
  }
  function exact(value, fields, name) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).sort().join('|') !== fields.slice().sort().join('|'))
      fail('Unexpected or missing fields in '+name);
  }
  function scope(value) {
    exact(value,SCOPE,'scope');
    return {purpose:text(value.purpose,'purpose',300),collection:text(value.collection,'collection',300),
      boundaries:text(value.boundaries,'boundaries',1000)};
  }
  function record(value) {
    exact(value,FIELDS,'evidence record');
    const id=text(value.id,'id',64);
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(id)) fail('Invalid record ID: '+id);
    const date=text(value.observed_at,'observed_at',24);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        date.startsWith('0000-') || !Number.isFinite(Date.parse(date+'T00:00:00Z')) ||
        new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)
      fail('Invalid observation date for '+id+' (expected YYYY-MM-DD)');
    if (!KINDS.includes(value.kind)) fail('Unknown kind for '+id);
    if (!REVIEWS.includes(value.review)) fail('Unknown review value for '+id);
    return {id,title:text(value.title,'title',240),kind:value.kind,observed_at:date,
      source:text(value.source,'source label',400),review:value.review,notes:text(value.notes,'notes',2000,true)};
  }
  function records(value) {
    if (!Array.isArray(value) || value.length > MAX) fail('Expected up to '+MAX+' evidence records');
    const result=value.map(record), seen=new Set();
    for (const row of result) { if (seen.has(row.id)) fail('Duplicate record ID: '+row.id); seen.add(row.id); }
    return result;
  }
  function checkInput(input) {
    if(typeof input!=='string'||encoder.encode(input).length>LIMIT) fail('Import exceeds 3 MiB');
    return input.replace(/^\uFEFF/,'');
  }
  // Native JSON.parse validates grammar; a separate bounded walk refuses duplicate
  // object members (including escaped aliases) instead of silently taking the last.
  function rejectDuplicates(str) {
    let position=0;
    const whitespace=()=>{while(/\s/.test(str[position]||''))position++;};
    function stringToken(){
      const start=position++;
      while(position<str.length){
        const c=str[position++];
        if(c==='\\'){position++;continue;}
        if(c==='"')return JSON.parse(str.slice(start,position));
      }
      fail('Unclosed JSON string');
    }
    function walk(depth){
      if(depth>32)fail('JSON nesting limit exceeded');
      whitespace();
      const c=str[position++];
      if(c==='{'){
        const seen=new Set();whitespace();
        if(str[position]==='}'){position++;return;}
        while(position<str.length){
          whitespace();const key=stringToken();
          if(seen.has(key))fail('Duplicate JSON field: '+key);seen.add(key);
          whitespace();position++;walk(depth+1);whitespace();
          if(str[position++]==='}')return;
        }
      }else if(c==='['){
        whitespace();if(str[position]===']'){position++;return;}
        while(position<str.length){walk(depth+1);whitespace();if(str[position++]===']')return;}
      }else if(c==='"'){position--;stringToken();}
      else while(position<str.length&&!/[\s,}\]]/.test(str[position]))position++;
    }
    walk(0);
  }
  function parseJSON(input) {
    let data;
    try {const raw=checkInput(input);data=JSON.parse(raw);rejectDuplicates(raw);} catch(e) {fail('Invalid JSON: '+e.message);}
    if (Array.isArray(data)) return {records:records(data),scope:null};
    if (data && data.schema === VERSION && data.manifest) {
      const checked=verify(data);
      return {records:checked.records,scope:checked.scope};
    }
    exact(data,['scope','records'],'dataset');
    return {scope:scope(data.scope),records:records(data.records)};
  }
  function parseCSV(input) {
    const csv=checkInput(input), rows=[];
    let row=[], field='', inQuote=false, afterQuote=false;
    const push=()=>{row.push(field);field='';afterQuote=false;};
    const finish=()=>{push();rows.push(row);row=[];if(rows.length>MAX+1)fail('Too many CSV rows');};
    for(let i=0;i<csv.length;i++){
      const c=csv[i];
      if(inQuote){
        if(c==='"'){ if(csv[i+1]==='"'){field+='"';i++;}else{inQuote=false;afterQuote=true;} }
        else field+=c;
      }else{
        if(afterQuote && c!==',' && c!=='\r' && c!=='\n') fail('Unexpected text after quoted CSV field');
        if(c==='"'){if(field.length||afterQuote)fail('Unexpected quote in CSV');inQuote=true;}
        else if(c===',')push();
        else if(c==='\n'||c==='\r'){if(c==='\r'&&csv[i+1]==='\n')i++;finish();}
        else field+=c;
      }
    }
    if(inQuote)fail('Unclosed quoted CSV field');
    if(row.length||field.length||afterQuote)finish();
    if(!rows.length || rows[0].join('|')!==FIELDS.join('|')) fail('CSV header must be '+FIELDS.join(','));
    return {scope:null,records:records(rows.slice(1).map((values,i)=>{
      if(values.length!==FIELDS.length)fail('Wrong field count on CSV row '+(i+2));
      return Object.fromEntries(FIELDS.map((k,j)=>[k,values[j]]));
    }))};
  }
  function canonical(value) {
    if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
    if(value!==null&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
    return JSON.stringify(value);
  }
  // FIPS 180-4 SHA-256; used for local manifest integrity, not authentication.
  const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const rot=(x,n)=>(x>>>n)|(x<<(32-n));
  function sha256(str) {
    const data=encoder.encode(str), bytes=new Uint8Array(Math.ceil((data.length+9)/64)*64);
    bytes.set(data);bytes[data.length]=128;
    const dv=new DataView(bytes.buffer), bitLength=data.length*8;
    dv.setUint32(bytes.length-8,Math.floor(bitLength/0x100000000));dv.setUint32(bytes.length-4,bitLength>>>0);
    const h=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],w=new Uint32Array(64);
    for(let off=0;off<bytes.length;off+=64){
      for(let i=0;i<16;i++)w[i]=dv.getUint32(off+i*4);
      for(let i=16;i<64;i++){const x=w[i-15],y=w[i-2];w[i]=(w[i-16]+(rot(x,7)^rot(x,18)^(x>>>3))+w[i-7]+(rot(y,17)^rot(y,19)^(y>>>10)))>>>0;}
      let [a,b,c,d,e,f,g,hh]=h;
      for(let i=0;i<64;i++){
        const t1=(hh+(rot(e,6)^rot(e,11)^rot(e,25))+((e&f)^(~e&g))+K[i]+w[i])>>>0;
        const t2=((rot(a,2)^rot(a,13)^rot(a,22))+((a&b)^(a&c)^(b&c)))>>>0;
        hh=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
      }
      [a,b,c,d,e,f,g,hh].forEach((v,i)=>h[i]=(h[i]+v)>>>0);
    }
    return h.map(v=>v.toString(16).padStart(8,'0')).join('');
  }
  function bundle(rawScope, rawRecords) {
    const context=scope(rawScope);
    const entries=records(rawRecords).slice().sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
    const body={schema:VERSION,scope:context,records:entries};
    const manifest={algorithm:'SHA-256',record_count:entries.length,
      records:entries.map(r=>({id:r.id,sha256:sha256(canonical(r))})),sha256:sha256(canonical(body))};
    return {...body,manifest};
  }
  function verify(value) {
    exact(value,['schema','scope','records','manifest'],'review export');
    if(value.schema!==VERSION)fail('Unsupported evidence format');
    const expected=bundle(value.scope,value.records);
    if(canonical(expected.manifest)!==canonical(value.manifest) ||
        canonical(expected.records)!==canonical(value.records))fail('Manifest or canonical record order does not match');
    return expected;
  }
  function filter(values,{query='',kind='',review=''}={}) {
    const q=query.toLowerCase().trim();
    return values.filter(r=>(!kind||r.kind===kind)&&(!review||r.review===review)&&
      (!q||FIELDS.some(k=>String(r[k]).toLowerCase().includes(q))));
  }
  const api={VERSION,LIMIT,MAX,FIELDS,KINDS,REVIEWS,scope,record,records,parseJSON,parseCSV,canonical,sha256,bundle,verify,filter};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.EvidenceDesk=api;
})(typeof globalThis==='undefined'?this:globalThis);
