(function(){
  'use strict';
  const E=window.EvidenceDesk, $=id=>document.getElementById(id);
  let rows=[],selected=null;
  const demo={scope:{purpose:'Review a sample set of observations.',collection:'Synthetic demonstration',boundaries:'Invented non-personal records. No external source or claim.'},records:[
    {id:'DEMO-01',title:'Fixture document A',kind:'document',observed_at:'2026-01-01',source:'Synthetic example A',review:'corroborated',notes:'Matches the synthetic reference note.'},
    {id:'DEMO-02',title:'Fixture observation B',kind:'observation',observed_at:'2026-01-02',source:'Synthetic example B',review:'inconclusive',notes:'Context intentionally incomplete.'},
    {id:'DEMO-03',title:'Fixture note C',kind:'note',observed_at:'2026-01-03',source:'Synthetic example C',review:'unreviewed',notes:''}]};
  function say(s,error=false){$('message').textContent=s;$('message').classList.toggle('error',error);}
  function getScope(){return {purpose:$('purpose').value,collection:$('collection').value,boundaries:$('boundaries').value};}
  function setScope(v){for(const k of ['purpose','collection','boundaries'])$(k).value=v?v[k]:'';}
  function visible(){return E.filter(rows,{query:$('query').value,kind:$('kind').value,review:$('review-filter').value});}
  function metrics(list){
    $('total').textContent=String(rows.length);$('reviewed').textContent=String(rows.filter(r=>r.review!=='unreviewed').length);$('visible').textContent=String(list.length);
    try{$('integrity').textContent=E.bundle(getScope(),rows).manifest.sha256.slice(0,10)+'…';}catch{$('integrity').textContent='Scope needed';}
  }
  function render(){
    const list=visible(),host=$('rows');host.replaceChildren();metrics(list);
    const frag=document.createDocumentFragment();
    for(const r of list){
      const btn=document.createElement('button');btn.type='button';btn.className='record';btn.setAttribute('aria-pressed',String(r.id===selected));
      const body=document.createElement('span'),title=document.createElement('strong'),meta=document.createElement('small'),badge=document.createElement('span');
      title.textContent=r.title;meta.textContent=r.id+' · '+r.kind+' · '+r.observed_at;badge.textContent=r.review;badge.className='badge '+r.review;
      body.append(title,meta);btn.append(body,badge);btn.addEventListener('click',()=>{selected=r.id;render();show();});frag.append(btn);
    }
    if(!list.length){const note=document.createElement('p');note.className='muted';note.textContent='No matching records.';frag.append(note);}
    host.append(frag);
  }
  function show(){
    const r=rows.find(x=>x.id===selected),dl=$('record-info');dl.replaceChildren();$('review-form').hidden=!r;
    $('selection').textContent=r?'Reviewing '+r.id:'Choose a record to inspect it.';
    if(!r)return;
    for(const k of ['title','kind','observed_at','source']){
      const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k.replace('_',' ');dd.textContent=r[k];dl.append(dt,dd);
    }
    $('review-status').value=r.review;$('review-notes').value=r.notes;
  }
  function load(data,label){
    rows=E.records(data.records);setScope(data.scope);selected=null;
    for(const id of ['query','kind','review-filter'])$(id).value='';
    $('session').textContent=label;render();show();
  }
  function download(entries,kind){
    try{
      const context=getScope();
      if(kind==='subset'){
        context.boundaries+='\nSubset export: '+entries.length+' of '+rows.length+
          ' records; search='+JSON.stringify($('query').value)+
          '; kind='+($('kind').value||'all')+'; review='+($('review-filter').value||'all')+'.';
      }
      const b=E.bundle(context,entries),data=JSON.stringify(b,null,2)+'\n';
      if(new TextEncoder().encode(data).length>E.LIMIT)throw new Error('Export exceeds 3 MiB; select a smaller subset.');
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));a.download='osint-evidence-'+kind+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
      say('Exported '+entries.length+' records. Manifest '+b.manifest.sha256.slice(0,12)+'…');
    }catch(e){say(e.message,true);}
  }
  $('file').addEventListener('change',async event=>{
    const file=event.target.files[0];if(!file)return;
    try{
      if(file.size>E.LIMIT)throw new Error('Import exceeds 3 MiB');
      const text=await file.text(),data=file.name.toLowerCase().endsWith('.csv')?E.parseCSV(text):E.parseJSON(text);
      load(data,'Local import · '+file.name);say('Imported '+data.records.length+' records. Add or confirm the review scope.');
    }catch(e){say(e.message,true);}finally{event.target.value='';}
  });
  $('fixture').addEventListener('click',()=>{load(demo,'Synthetic demonstration');say('Synthetic example loaded.');});
  $('clear').addEventListener('click',()=>{load({scope:null,records:[]},'Empty local collection');say('Local session cleared.');});
  for(const id of ['query','kind','review-filter'])$(id).addEventListener('input',render);
  for(const id of ['purpose','collection','boundaries'])$(id).addEventListener('input',()=>metrics(visible()));
  $('save-review').addEventListener('click',()=>{
    try{const i=rows.findIndex(r=>r.id===selected);if(i<0)throw new Error('Select a record.');
      rows[i]=E.record({...rows[i],review:$('review-status').value,notes:$('review-notes').value});render();show();say('Local review saved.');}
    catch(e){say(e.message,true);}
  });
  $('export').addEventListener('click',()=>download(rows,'all'));
  $('export-visible').addEventListener('click',()=>download(visible(),'subset'));
  load(demo,'Synthetic demonstration');
})();
