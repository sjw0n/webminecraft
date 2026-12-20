/* debug: 워커 통신 관찰 */
(function(){
  var RW=window.Worker; window.__shNet=[]; window.__shWorkers=[];
  function desc(m){
    try{
      if(m instanceof ArrayBuffer) return 'AB'+m.byteLength+' '+Array.from(new Uint8Array(m,0,Math.min(24,m.byteLength))).join(',');
      if(ArrayBuffer.isView(m)) return 'V'+m.byteLength+' '+Array.from(new Uint8Array(m.buffer,m.byteOffset,Math.min(24,m.byteLength))).join(',');
      if(m&&typeof m==='object'){var o={};for(var k in m){var v=m[k]; o[k]=(v instanceof ArrayBuffer)?('AB'+v.byteLength+' '+Array.from(new Uint8Array(v,0,Math.min(16,v.byteLength))).join(',')):(ArrayBuffer.isView(v)?('V'+v.byteLength):(typeof v==='object'?'obj':String(v).slice(0,40)));} return JSON.stringify(o);}
      return typeof m+':'+String(m).slice(0,60);
    }catch(e){return 'err'+e;}
  }
  function log(d,i,m){var a=window.__shNet; a.push(d+'#'+i+' '+desc(m)); if(a.length>3000)a.splice(0,1000);}
  window.Worker=function(u,o){
    var w=new RW(u,o); var i=window.__shWorkers.push(w)-1;
    var op=w.postMessage; w.postMessage=function(m){log('c2w',i,m);return op.apply(w,arguments);};
    w.addEventListener('message',function(e){log('w2c',i,e.data);});
    return w;
  };
  window.Worker.prototype=RW.prototype;
})();
