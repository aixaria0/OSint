/* Executed on a temporary copy of the packaged page, not distributed. */
(async function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const check=(condition,message)=>{if(!condition)throw new Error(message);};
  let captured=null;
  const create=URL.createObjectURL, revoke=URL.revokeObjectURL, click=HTMLAnchorElement.prototype.click;
  try{
    check($('total').textContent==='3','fixture count');
    $('query').value='observation b';$('query').dispatchEvent(new Event('input'));
    check($('visible').textContent==='1','local search');
    check($('rows').querySelectorAll('.record').length===1,'filtered row count');
    $('rows').querySelector('.record').click();
    check($('selection').textContent==='Reviewing DEMO-02','record selection');
    $('review-status').value='contradicted';$('review-notes').value='Synthetic corrected review';
    $('save-review').click();
    check($('rows').querySelector('.badge').textContent==='contradicted','review save');
    URL.createObjectURL=blob=>{captured=blob;return 'blob:fixture-export';};
    URL.revokeObjectURL=()=>{};
    HTMLAnchorElement.prototype.click=function(){};
    $('export-visible').click();check(captured!==null,'export started');
    let bundle=window.EvidenceDesk.verify(JSON.parse(await captured.text()));
    check(bundle.records.length===1&&bundle.records[0].review==='contradicted','verified filtered export');
    check(bundle.scope.boundaries.includes('1 of 3'),'subset boundaries');
    $('export').click();bundle=window.EvidenceDesk.verify(JSON.parse(await captured.text()));
    check(bundle.records.length===3,'verified full export');
    const data=new DataTransfer();
    data.items.add(new File([JSON.stringify([bundle.records[0]])],'fixture.json',{type:'application/json'}));
    $('file').files=data.files;$('file').dispatchEvent(new Event('change'));
    await new Promise(resolve=>setTimeout(resolve,100));
    check($('total').textContent==='1','file import');
    $('clear').click();check($('total').textContent==='0','clear local collection');
    $('fixture').click();check($('total').textContent==='3','restore inert fixture');
    const marker=document.createElement('pre');marker.id='browser-test-result';marker.textContent='PASS: filter, review, manifest, subset, import, clear, fixture';document.body.append(marker);
  }catch(e){
    const marker=document.createElement('pre');marker.id='browser-test-result';marker.textContent='FAIL: '+e.message;document.body.append(marker);
  }finally{
    URL.createObjectURL=create;URL.revokeObjectURL=revoke;HTMLAnchorElement.prototype.click=click;
  }
})();
