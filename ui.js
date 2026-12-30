const app=document.querySelector('#app');
const tools=document.querySelector('#tools');
let draggedPenName=null;
function renderPenTools(){
  tools.innerHTML='';
  const names=scripts.filter(script=>script.type==='pen'||script.type==='geek').map(script=>script.name);
  if(!names.length){
    const empty=document.createElement('span');
    empty.className='pen-tools-empty';
    empty.textContent='ペンなし';
    tools.appendChild(empty);
  }else{
    if(!names.includes(pen.function))pen.function=names[0];
    names.forEach(name=>{
      const button=document.createElement('button');
      button.className='pen-tool'+(currentTool==='pen'&&pen.function===name?' active':'');
      const script=scripts.find(item=>item.name===name);
      button.textContent=name+(script&&!script.compiled?'*':'');
      button.title=name+(script&&!script.compiled?'（未コンパイル）':'');
      button.draggable=true;
      button.addEventListener('click',()=>{
        pen.function=name;
        currentTool='pen';
        renderPenTools();
      });
      button.addEventListener('dragstart',e=>{
        draggedPenName=name;
        e.dataTransfer.effectAllowed='move';
        e.dataTransfer.setData('text/plain',name);
      });
      button.addEventListener('dragover',e=>{
        if(!draggedPenName||draggedPenName===name)return;
        e.preventDefault();
        e.dataTransfer.dropEffect='move';
      });
      button.addEventListener('drop',e=>{
        e.preventDefault();
        const from=scripts.findIndex(script=>script.name===draggedPenName);
        const to=scripts.findIndex(script=>script.name===name);
        if(from<0||to<0)return;
        const [moved]=scripts.splice(from,1);
        scripts.splice(to,0,moved);
        draggedPenName=null;
        renderPenTools();
        renderCodeFiles();
        if(typeof save==='function')save();
      });
      button.addEventListener('dragend',()=>draggedPenName=null);
      tools.appendChild(button);
    });
  }
  const fixedTools=document.createElement('div');
  fixedTools.className='fixed-tools';
  fixedTools.appendChild(document.createElement('hr'));
  for(const [tool,label] of [['circle-outline','○ 円周'],['circle-fill','● 円'],['select','▭ エリア選択']]){
    const button=document.createElement('button');
    button.className='pen-tool'+(currentTool===tool?' active':'');
    button.textContent=label;
    button.title=label;
    button.addEventListener('click',()=>{
      currentTool=tool;
      renderPenTools();
    });
    fixedTools.appendChild(button);
  }
  tools.appendChild(fixedTools);
}
renderPenTools();
// undo/redo: layers全体のスナップショット
const undoStack=[];
const redoStack=[];
function cloneLayer(layer,copyTextures=true){
  const copy={...layer};
  delete copy.thumbCanvas;
  delete copy.thumbContext;
  if(copyTextures&&layer.texture&&typeof cloneGPUTexture==='function')copy.texture=cloneGPUTexture(layer.texture);
  if(copyTextures&&layer.backTexture&&typeof cloneGPUTexture==='function')copy.backTexture=cloneGPUTexture(layer.backTexture);
  if(layer.pixels)copy.pixels=copyTextures?new Uint16Array(layer.pixels):layer.pixels;
  if(layer.children)copy.children=layer.children.map(child=>cloneLayer(child,copyTextures));
  if(layer.index)copy.index=[...layer.index];
  for(const k of ['const0','const1','const2','color0','color1','color2'])if(layer[k])copy[k]=[...layer[k]];
  for(const k of ['float0','float1','float2'])copy[k]=layer[k]??0;
  return copy;
}
function snapshotLayers(){
  return {layers:layers.map(layer=>cloneLayer(layer,layer===activeLayer)),activeIndex:activeLayer?[...activeLayer.index]:null};
}
function restoreSnapshot(snapshot){
  layers=snapshot.layers.map(layer=>cloneLayer(layer,true));
  activeLayer=null;
  if(snapshot.activeIndex){
    let list=layers;
    for(const index of snapshot.activeIndex){
      activeLayer=list[index]||null;
      if(!activeLayer)break;
      list=activeLayer.children||[];
    }
  }
  if(!activeLayer)activeLayer=layers[layers.length-1]||null;
  renderLayers();
  updateUndoButtons();
}
function pushHistory(){
  if(typeof save==="function")save();
  undoStack.push(snapshotLayers());
  if(undoStack.length>100)undoStack.shift();
  redoStack.length=0;
  updateUndoButtons();
}
function undo(){
  if(!undoStack.length)return;
  if(typeof save==="function")save();
  redoStack.push(snapshotLayers());
  restoreSnapshot(undoStack.pop());
}
function redo(){
  if(!redoStack.length)return;
  if(typeof save==="function")save();
  undoStack.push(snapshotLayers());
  restoreSnapshot(redoStack.pop());
}
function updateUndoButtons(){
  document.querySelector('#undoButton').disabled=!undoStack.length;
  document.querySelector('#redoButton').disabled=!redoStack.length;
}
document.querySelector('#undoButton').addEventListener('click',undo);
document.querySelector('#redoButton').addEventListener('click',redo);
addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey))return;
  if(e.target.closest('textarea,input'))return;
  const key=e.key.toLowerCase();
  if(key==='z'&&!e.shiftKey){e.preventDefault();undo();}
  else if((key==='z'&&e.shiftKey)||key==='y'){e.preventDefault();redo();}
});
updateUndoButtons();
// レイヤーUI: layers配列は下から上の順、表示は上から下の順
const layerList=document.querySelector('#layers');
const addLayerButton=document.querySelector('#addLayerButton');
const addLayerMenu=document.querySelector('#addLayerMenu');
let activeLayer=null;
const layerCounters={draw:0,shader:0,group:0};
const layerTypeInfo={
  draw:{icon:'🖌',label:'通常レイヤー',small:''},
  shader:{icon:'ƒx',label:'シェーダーレイヤー',small:''},
  group:{icon:'📁',label:'レイヤーグループ',small:'group'}
};
let draggedLayer=null;
function refreshLayerIndices(list=layers,prefix=[]){
  list.forEach((layer,index)=>{
    layer.index=[...prefix,index];
    if(layer.type==='group')refreshLayerIndices(layer.children,layer.index);
  });
}
function findLayerParent(target,list=layers){
  const index=list.indexOf(target);
  if(index>=0)return{list,index};
  for(const layer of list){
    if(layer.type==='group'){
      const found=findLayerParent(target,layer.children);
      if(found)return found;
    }
  }
  return null;
}
function isDescendant(parent,target){
  if(parent===target)return true;
  return parent.type==='group' && parent.children.some(child=>isDescendant(child,target));
}
function moveLayer(moved,target,mode){
  if(!moved||moved===target||isDescendant(moved,target))return;
  const from=findLayerParent(moved);
  if(!from)return;
  from.list.splice(from.index,1);
  if(mode==='into'&&target.type==='group'){
    target.children.push(moved);
    target.open=true;
  }else{
    const parent=findLayerParent(target);
    if(!parent){layers.push(moved);return;}
    parent.list.splice(parent.index+(mode==='before'?1:0),0,moved);
  }
  activeLayer=moved;
  renderLayers();
  dispatchEvent(new CustomEvent('komaichika:layer-order',{detail:{layers}}));
}
function renderLayers(){
  refreshLayerIndices();
  if(typeof syncLayerControls==='function')syncLayerControls();
  layerList.innerHTML='';
  const renderList=(list,depth)=>{
    [...list].reverse().forEach(layer=>{
      const info=layerTypeInfo[layer.type]||layerTypeInfo.draw;
      const row=document.createElement('div');
      row.className='layer'+(layer===activeLayer?' active':'');
      row.draggable=true;
      row.dataset.type=layer.type;
      row.style.paddingLeft=(10+depth*18)+'px';
      const groupMark=layer.type==='group'?(layer.open===false?'▶':'▼'):'';
      row.innerHTML=`<button class="layer-eye" title="表示/非表示">${layer.visible===false?'—':'👁'}</button><span class="thumb ${layer.type}"></span><span class="layer-name"></span><span>${groupMark} ${layer.type==='shader'?'シェーダー ':''}${Math.round((layer.alpha??layer.opacity??1)*100)}%</span>`;
      if(!layer.thumbCanvas){
        layer.thumbCanvas=document.createElement('canvas');
        layer.thumbCanvas.width=64;layer.thumbCanvas.height=64;
        layer.thumbCanvas.className='layer-thumb-canvas';
      }
      row.querySelector('.thumb').appendChild(layer.thumbCanvas);
      const name=document.createElement('span');
      name.textContent=layer.name;
      const small=document.createElement('small');
      small.textContent=layer.source||layer.script||info.small;
      row.querySelector('.layer-name').append(name);
      if(small.textContent)row.querySelector('.layer-name').append(small);
      row.addEventListener('click',e=>{
        if(e.target.closest('.layer-eye')){
          layer.visible=layer.visible===false;
          renderLayers();
          dispatchEvent(new CustomEvent('komaichika:layer-visibility',{detail:{layer}}));
          return;
        }
        if(layer.type==='group'&&e.detail===2)layer.open=layer.open===false;
        activeLayer=layer;
        renderLayers();
        if(typeof refreshScriptPanel==='function')refreshScriptPanel();
      });
      row.addEventListener('dragstart',e=>{
        draggedLayer=layer;
        e.dataTransfer.effectAllowed='move';
        e.dataTransfer.setData('text/plain',layer.name);
        row.classList.add('dragging');
      });
      row.addEventListener('dragend',()=>{draggedLayer=null;row.classList.remove('dragging');});
      row.addEventListener('dragover',e=>{
        if(!draggedLayer||draggedLayer===layer||isDescendant(draggedLayer,layer))return;
        e.preventDefault();
        e.dataTransfer.dropEffect='move';
        const rect=row.getBoundingClientRect();
        const y=(e.clientY-rect.top)/rect.height;
        const into=layer.type==='group'&&y>.3&&y<.7;
        row.classList.toggle('drop-into',into);
        row.classList.toggle('drop-before',!into&&y<.5);
        row.classList.toggle('drop-after',!into&&y>=.5);
      });
      row.addEventListener('dragleave',()=>row.classList.remove('drop-before','drop-after','drop-into'));
      row.addEventListener('drop',e=>{
        e.preventDefault();
        const rect=row.getBoundingClientRect();
        const y=(e.clientY-rect.top)/rect.height;
        const mode=layer.type==='group'&&y>.3&&y<.7?'into':(y<.5?'before':'after');
        moveLayer(draggedLayer,layer,mode);
        draggedLayer=null;
      });
      layerList.appendChild(row);
      if(layer.type==='group'&&layer.open!==false)renderList(layer.children,depth+1);
    });
  };
  renderList(layers,0);
  if(typeof syncLayerAlpha==='function')syncLayerAlpha();
}
layerList.addEventListener('dragover',e=>{
  if(e.target===layerList&&draggedLayer)e.preventDefault();
});
layerList.addEventListener('drop',e=>{
  if(e.target!==layerList||!draggedLayer)return;
  e.preventDefault();
  const from=findLayerParent(draggedLayer);
  if(from){from.list.splice(from.index,1);layers.push(draggedLayer);activeLayer=draggedLayer;renderLayers();}
  draggedLayer=null;
});
function addLayer(type){
  layerCounters[type]++;
  const name=`${layerTypeInfo[type].label} ${layerCounters[type]}`;
  let layer;
  if(type==='shader')layer=createShaderLayer(name,undefined);
  else if(type==='group')layer=createGroupLayer(name);
  else layer=createDrawLayer(name);
  activeLayer=layer;
  renderLayers();
  dispatchEvent(new CustomEvent('komaichika:layer-add',{detail:{layer}}));
}
addLayerButton.addEventListener('click',e=>{
  e.stopPropagation();
  addLayerMenu.hidden=!addLayerMenu.hidden;
});
addLayerMenu.addEventListener('click',e=>{
  const button=e.target.closest('[data-add-layer]');
  if(!button||button.disabled)return;
  addLayerMenu.hidden=true;
  if(button.dataset.addLayer==='file')document.querySelector('#loadImageInput').click();
  else addLayer(button.dataset.addLayer);
});
document.addEventListener('click',e=>{
  if(!e.target.closest('.add-layer-wrap'))addLayerMenu.hidden=true;
});
activeLayer=layers[layers.length-1]||null;
const layerAlpha=document.querySelector('#layerAlpha');
const layerAlphaValue=document.querySelector('#layerAlphaValue');
const layerAlphaRow=document.querySelector('#layerAlphaRow');
const layerConstRow=document.querySelector('#layerConstRow');
const constX=document.querySelector('#constX');
const constY=document.querySelector('#constY');
let selectedConstIndex=0;
let uniformSettingsOpen=false;
function syncLayerControls(){
  const isShader=!!activeLayer;
  layerAlphaRow.hidden=false;
  layerConstRow.hidden=!activeLayer||!uniformSettingsOpen;
  syncLayerAlpha();
  if(isShader){
    const value=activeLayer['const'+selectedConstIndex]||[0,0];
    constX.value=Number(value[0]).toFixed(3);
    constY.value=Number(value[1]).toFixed(3);
    document.querySelectorAll('.const-select').forEach(b=>b.classList.toggle('active',Number(b.dataset.constIndex)===selectedConstIndex));
    document.querySelectorAll('.float-uniform').forEach(input=>{
      input.value=activeLayer['float'+input.dataset.floatIndex]??[0,0,0][input.dataset.floatIndex];
    });
    document.querySelectorAll('.color-uniform').forEach(b=>{
      const c=activeLayer['color'+b.dataset.colorIndex]||[0,0,0,1];
      b.style.background=`rgba(${Math.round(c[0]*255)},${Math.round(c[1]*255)},${Math.round(c[2]*255)},${c[3]??1})`;
    });
  }
}
document.querySelector('#uniformToggleButton').addEventListener('click',()=>{
  uniformSettingsOpen=!uniformSettingsOpen;
  document.querySelector('#uniformToggleButton').classList.toggle('active',uniformSettingsOpen);
  syncLayerControls();
});
document.querySelectorAll('.const-select').forEach(b=>b.addEventListener('click',()=>{
  selectedConstIndex=Number(b.dataset.constIndex);syncLayerControls();
}));
document.querySelectorAll('.color-uniform').forEach(b=>b.addEventListener('click',()=>{
  if(!activeLayer)return;
  const alpha=parseInt(document.getElementById('pen-alpha').value)/100;
  activeLayer['color'+b.dataset.colorIndex]=[pen.color[0],pen.color[1],pen.color[2],alpha];
  syncLayerControls();
  if(typeof save==='function')save();
}));
document.querySelectorAll('.float-uniform').forEach(input=>input.addEventListener('input',()=>{
  if(!activeLayer)return;
  activeLayer['float'+input.dataset.floatIndex]=parseFloat(input.value)||0;
  if(typeof save==='function')save();
}));
[constX,constY].forEach(input=>input.addEventListener('input',()=>{
  if(!activeLayer)return;
  activeLayer['const'+selectedConstIndex]=[parseFloat(constX.value)||0,parseFloat(constY.value)||0];
}));
function syncLayerAlpha(){
  const alpha=activeLayer?(activeLayer.alpha??activeLayer.opacity??1):1;
  layerAlpha.value=Math.round(alpha*100);
  layerAlphaValue.textContent=Math.round(alpha*100)+'%';
  layerAlpha.disabled=!activeLayer;
}
layerAlpha.addEventListener('input',()=>{
  if(!activeLayer)return;
  activeLayer.alpha=layerAlpha.value/100;
  syncLayerAlpha();
  renderLayers();
});
renderLayers();
syncLayerControls();
document.querySelector('#renameLayerButton').addEventListener('click',()=>{
  if(!activeLayer)return;
  const input=prompt('レイヤー名を変更',activeLayer.name);
  if(!input)return;
  const name=input.trim();
  if(!name)return;
  activeLayer.name=name;
  renderLayers();
  if(typeof refreshScriptPanel==='function')refreshScriptPanel();
});
document.querySelector('#duplicateLayerButton').addEventListener('click',()=>{
  if(!activeLayer)return;
  const parent=findLayerParent(activeLayer);
  if(!parent)return;
  pushHistory();
  const copy=cloneLayer(activeLayer);
  copy.name=activeLayer.name+' のコピー';
  parent.list.splice(parent.index+1,0,copy);
  activeLayer=copy;
  renderLayers();
  if(typeof refreshScriptPanel==='function')refreshScriptPanel();
});
document.querySelector('#soloLayerButton').addEventListener('click',()=>{
  if(!activeLayer)return;
  const all=[];
  const collect=list=>list.forEach(layer=>{all.push(layer);if(layer.children)collect(layer.children);});
  collect(layers);
  const solo=activeLayer.visible!==false&&all.every(layer=>layer===activeLayer||layer.visible===false);
  all.forEach(layer=>{layer.visible=solo?true:layer===activeLayer;});
  renderLayers();
});
document.querySelector('#deleteLayerButton').addEventListener('click',()=>{
  if(!activeLayer)return;
  const parent=findLayerParent(activeLayer);
  if(!parent)return;
  const deleted=activeLayer;
  parent.list.splice(parent.index,1);
  activeLayer=parent.list[Math.min(parent.index,parent.list.length-1)]||layers[layers.length-1]||null;
  renderLayers();
  if(typeof refreshScriptPanel==='function')refreshScriptPanel();
  dispatchEvent(new CustomEvent('komaichika:layer-delete',{detail:{layer:deleted}}));
});
let dragging=false;
dockResize.addEventListener('pointerdown',e=>{dragging=true;dockResize.setPointerCapture(e.pointerId)});
addEventListener('pointermove',e=>{
  if(!dragging)return;
  const w=Math.max(220,Math.min(520,innerWidth-e.clientX));
  app.style.setProperty('--dock-w',w+'px');
});
addEventListener('pointerup',()=>dragging=false);
document.querySelector(".canvas").addEventListener('wheel',e=>{
  if(!e.ctrlKey)return;
  e.preventDefault();
  /*scale=Math.max(.1,Math.min(8,scale*(e.deltaY<0?1.1:.9)));
  sheet.style.transform=`translate(-50%,-50%) scale(${scale})`;
  zoom.textContent=Math.round(scale*100)+'%';*/
},{passive:false});
// 下部コードスペース: scripts配列がスクリプトの実体、sourceはスクリプト名
let currentScript=scripts[0]||null;
const codeEditor=document.querySelector('#codeEditor');
const compileStatus=document.querySelector('#compileStatus');
const codeFileList=document.querySelector('#codeFileList');
const codeHighlight=document.querySelector('#codeHighlight');
const codeLineNumbers=document.querySelector('#codeLineNumbers');
const codeCurrentLine=document.querySelector('#codeCurrentLine');
let lastHighlightCode=null;
function updateCodeHighlight(){
  if(codeEditor.value===lastHighlightCode){syncCodeScroll();return;}
  lastHighlightCode=codeEditor.value;
  const esc=t=>t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const classes={comment:'tok-comment',string:'tok-string',marker:'tok-marker',attr:'tok-attr',keyword:'tok-keyword',type:'tok-type',number:'tok-number',function:'tok-function'};
  codeHighlight.innerHTML=tokenizeWGSL(codeEditor.value).map(t=>classes[t.type]?`<span class="${classes[t.type]}">${esc(t.value)}</span>`:esc(t.value)).join('')+'\n';
  syncCodeScroll();
}
function syncCodeScroll(){
  codeHighlight.style.transform=`translate(${-codeEditor.scrollLeft}px,${-codeEditor.scrollTop}px)`;
  codeLineNumbers.style.transform=`translateY(${-codeEditor.scrollTop}px)`;
}
let lastLineCount=-1,lastCurrentLine=-1;
function updateCodeLineNumbers(){
  const lines=codeEditor.value.split('\n').length;
  const current=codeEditor.value.slice(0,codeEditor.selectionStart).split('\n').length;
  if(lines!==lastLineCount){
    lastLineCount=lines;lastCurrentLine=-1;
    let html='';
    for(let i=1;i<=lines;i++)html+='<div>'+i+'</div>';
    codeLineNumbers.innerHTML=html;
  }
  lastCurrentLine=current;
  syncCodeScroll();
  const lineHeight=codeFontSize*1.5;
  codeCurrentLine.style.height=lineHeight+'px';
  codeCurrentLine.style.top=(10+(current-1)*lineHeight-codeEditor.scrollTop)+'px';
}
codeEditor.addEventListener('scroll',()=>{
  syncCodeScroll();
  updateCodeLineNumbers();
});
codeEditor.addEventListener('click',updateCodeLineNumbers);
codeEditor.addEventListener('keyup',updateCodeLineNumbers);
document.addEventListener('selectionchange',()=>{if(document.activeElement===codeEditor)updateCodeLineNumbers();});
codeEditor.addEventListener('input',updateCodeLineNumbers);
codeEditor.addEventListener('focus',updateCodeLineNumbers);
let codeFontSize=Math.min(32,Math.max(8,parseInt(localStorage['komaichika-code-font-size'])||13));
function applyCodeFontSize(){
  codeEditor.style.fontSize=codeFontSize+'px';
  codeHighlight.style.fontSize=codeFontSize+'px';
  codeLineNumbers.style.fontSize=codeFontSize+'px';
  updateCodeLineNumbers();
  document.querySelector('#codeFontSizeValue').textContent=codeFontSize+'px';
  localStorage['komaichika-code-font-size']=codeFontSize;
}
document.querySelector('#codeFontSmaller').addEventListener('click',()=>{codeFontSize=Math.max(8,codeFontSize-1);applyCodeFontSize();});
document.querySelector('#codeFontLarger').addEventListener('click',()=>{codeFontSize=Math.min(32,codeFontSize+1);applyCodeFontSize();});
codeEditor.addEventListener('wheel',e=>{
  if(!e.ctrlKey)return;
  e.preventDefault();
  codeFontSize=Math.min(32,Math.max(8,codeFontSize+(e.deltaY<0?1:-1)));
  applyCodeFontSize();
},{passive:false});
applyCodeFontSize();
function saveCurrentScript(){
  if(currentScript&&currentScript.code!==codeEditor.value){
    currentScript.code=codeEditor.value;
    currentScript.compiled=false;
    currentScript.updatedAt=Date.now();
  }
}
function updateLayerScriptReference(oldName,newName,list=layers){
  list.forEach(layer=>{
    if(layer.source===oldName)layer.source=newName;
    if(layer.type==='group')updateLayerScriptReference(oldName,newName,layer.children);
  });
}
function renameScript(script){
  saveCurrentScript();
  const input=prompt('スクリプト名を変更',script.name);
  if(!input)return;
  const name=input.trim().replace(/\.(wgsl|js)$/,'');
  if(!name||name===script.name)return;
  if(scripts.some(item=>item!==script&&item.name===name)){alert('同じ名前のスクリプトがあるよ');return;}
  const oldName=script.name;
  script.name=name;
  updateLayerScriptReference(oldName,name);
  renderCodeFiles();
  renderLayers();
  if(typeof renderScriptList==='function')renderScriptList();
  if(typeof save==='function')save();
}
function deleteScript(script){
  if(!confirm(`${script.name} を削除する？`))return;
  const index=scripts.indexOf(script);
  if(index<0)return;
  scripts.splice(index,1);
  updateLayerScriptReference(script.name,null);
  if(currentScript===script){
    currentScript=scripts[Math.min(index,scripts.length-1)]||null;
    codeEditor.value=currentScript?currentScript.code:'';
  }
  if(compileStatus)compileStatus.textContent='未コンパイル';
  renderCodeFiles();
  renderLayers();
  if(typeof renderScriptList==='function')renderScriptList();
  if(typeof save==='function')save();
}
function renderCodeFiles(){
  updateCodeHighlight();
  codeFileList.innerHTML='';
  [...scripts].sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)).forEach(script=>{
    const row=document.createElement('div');
    row.className='code-file-row'+(script===currentScript?' active':'');
    const button=document.createElement('button');
    button.className='code-file'+(script===currentScript?' active':'');
    button.textContent=(script.type==='wgsl'?'ƒx ':script.type==='geek'?'⌨ ':'🖌 ')+script.name+(script.compiled?'':'*');
    button.title=script.name;
    button.addEventListener('click',()=>{
      saveCurrentScript();
      currentScript=script;
      codeEditor.value=script.code;
      if(compileStatus)compileStatus.textContent='未コンパイル';
      renderCodeFiles();
      codeEditor.focus();
    });
    const rename=document.createElement('button');
    rename.className='code-file-action';
    rename.textContent='✎';
    rename.title='改名';
    rename.addEventListener('click',()=>renameScript(script));
    const del=document.createElement('button');
    del.className='code-file-action';
    del.textContent='🗑';
    del.title='削除';
    del.addEventListener('click',()=>deleteScript(script));
    row.append(button,rename,del);
    codeFileList.appendChild(row);
  });
}
codeEditor.addEventListener('keydown',e=>{
  if(e.key==='Tab'){
    e.preventDefault();
    const start=codeEditor.selectionStart,end=codeEditor.selectionEnd;
    if(e.shiftKey){
      const lineStart=codeEditor.value.lastIndexOf('\n',start-1)+1;
      const remove=Math.min(4,(codeEditor.value.slice(lineStart).match(/^ */)||[''])[0].length);
      if(remove){
        codeEditor.setRangeText('',lineStart,lineStart+remove,'end');
        codeEditor.selectionStart=Math.max(lineStart,start-remove);
        codeEditor.selectionEnd=Math.max(lineStart,end-remove);
        codeEditor.dispatchEvent(new Event('input',{bubbles:true}));
      }
    }else{
      codeEditor.setRangeText('    ',start,end,'end');
      codeEditor.dispatchEvent(new Event('input',{bubbles:true}));
    }
    return;
  }
  if(e.key==='}'||e.key===')'||e.key===']'){
    const start=codeEditor.selectionStart;
    const lineStart=codeEditor.value.lastIndexOf('\n',start-1)+1;
    const before=codeEditor.value.slice(lineStart,start);
    if(/^ {4,}$/.test(before)){
      e.preventDefault();
      codeEditor.setRangeText(e.key,start-4,codeEditor.selectionEnd,'end');
      codeEditor.dispatchEvent(new Event('input',{bubbles:true}));
      return;
    }
  }
  if(e.key!=='Enter')return;
  const start=codeEditor.selectionStart,end=codeEditor.selectionEnd;
  const before=codeEditor.value.slice(0,start);
  const lineStart=before.lastIndexOf('\n')+1;
  const line=before.slice(lineStart);
  const indent=(line.match(/^ */)||[''])[0];
  const extra=/[{\(\[]$/.test(line.trimEnd())?'    ':'';
  const after=codeEditor.value.slice(end);
  const closing=/^ *[})\]]/.test(after);
  e.preventDefault();
  const insertion='\n'+indent+extra+(closing?'\n'+indent:'');
  codeEditor.setRangeText(insertion,start,end,'end');
  if(closing)codeEditor.selectionStart=codeEditor.selectionEnd=start+1+indent.length+extra.length;
  codeEditor.dispatchEvent(new Event('input',{bubbles:true}));
});
codeEditor.addEventListener('input',()=>{
  if(currentScript){
    currentScript.code=codeEditor.value;
    currentScript.compiled=false;
    currentScript.updatedAt=Date.now();
  }
  if(compileStatus)compileStatus.textContent='未コンパイル';
  updateCodeHighlight();
  updateCodeLineNumbers();
  renderCodeFiles();
  if(typeof save==='function')save();
});
codeEditor.value=currentScript?currentScript.code:'';
renderCodeFiles();
let scriptCounter=1;
const addScriptButton=document.querySelector('#addScriptButton');
const addScriptMenu=document.querySelector('#addScriptMenu');
function addScript(type){
  saveCurrentScript();
  let name;
  do{name=`script${scriptCounter++}`;}while(scripts.some(script=>script.name===name));
  const input=prompt(type==='pen'?'新規ペンスクリプト名':type==='geek'?'新規ギークペン名':'新規シェーダースクリプト名',name);
  if(!input)return;
  name=input.trim().replace(/\.(wgsl|js)$/,'');
  if(!name)return;
  if(scripts.some(script=>script.name===name)){alert('同じ名前のスクリプトがあるよ');return;}
  const code=type==='geek'
    ?`@compute @workgroup_size(8,8)\nfn main(@builtin(global_invocation_id) id:vec3u){\n    let xy=vec2i(id.xy)+vec2i(u.origin);\n    if(xy.x<0||xy.y<0||xy.x>=i32(u.width)||xy.y>=i32(u.height)){return;}\n    let old=textureLoad(paintIn,xy,0);\n    let center=vec2f(xy)+.5;\n    let dist=segmentDistance(center,u.penFrom,u.penTo);\n    var out=old;\n    if(dist<=u.size){out=blend(old,penColor,1);}\n    textureStore(paintOut,xy,out);\n}\n`
    :type==='pen'
    ?`fn penmain(color:vec4f,p:vec2f,dist:f32)->vec4f{\n    return blend(color,penColor,1);\n}\n`
    :`@fragment\nfn fragmain(@location(0) uv:vec2f)->@location(0) vec4f{\n    var p:vec2f=uv*vec2f(1,-1);\n    var c:vec4f=getcolor(p);\n    return c;\n}\n`;
  createScript(name,code,type);
  currentScript=scripts[scripts.length-1];
  codeEditor.value=currentScript.code;
  if(compileStatus)compileStatus.textContent='未コンパイル';
  renderCodeFiles();
  if(typeof renderScriptList==='function')renderScriptList();
  renderPenTools();
  if(typeof save==='function')save();
  codeEditor.focus();
}

const sampleScripts={
  normal:{name:'通常',type:'pen',code:`fn penmain(color:vec4f,p:vec2f,dist:f32)->vec4f{\n    return blend(color,penColor,1);\n}\n`},
  eraser:{name:'消しゴム',type:'pen',code:`fn penmain(color:vec4f,p:vec2f,dist:f32)->vec4f{\n    return vec4f(0);\n}\n`},
  symmetry:{name:'左右対称',type:'geek',code:`@full\n@compute @workgroup_size(8,8)\nfn main(@builtin(global_invocation_id) id:vec3u){\n    let xy=vec2i(id.xy)+vec2i(u.origin);\n    if(xy.x<0||xy.y<0||xy.x>=i32(u.width)||xy.y>=i32(u.height)){return;}\n    let old=textureLoad(paintIn,xy,0);\n    let center=vec2f(xy)+.5;\n    let mirrorFrom=vec2f(u.width-u.penFrom.x,u.penFrom.y);\n    let mirrorTo=vec2f(u.width-u.penTo.x,u.penTo.y);\n    let dist=min(segmentDistance(center,u.penFrom,u.penTo),segmentDistance(center,mirrorFrom,mirrorTo));\n    var out=old;\n    if(dist<=u.size){out=blend(old,penColor,1);}\n    textureStore(paintOut,xy,out);\n}\n`},
  grayscale:{name:'白黒化',type:'wgsl',code:`@fragment\nfn fragmain(@location(0) uv:vec2f)->@location(0) vec4f{\n    var p:vec2f=uv*vec2f(1,-1);\n    var c:vec4f=getcolor(p);\n    let g=dot(c.rgb,vec3f(.299,.587,.114));\n    return vec4f(vec3f(g),c.a);\n}\n`}
};
function addSampleScript(key){
  const sample=sampleScripts[key];
  if(!sample)return;
  saveCurrentScript();
  let name=sample.name;
  if(scripts.some(script=>script.name===name)){
    let i=2;
    while(scripts.some(script=>script.name===name+i))i++;
    name=name+i;
  }
  createScript(name,sample.code,sample.type);
  currentScript=scripts[scripts.length-1];
  codeEditor.value=currentScript.code;
  if(compileStatus)compileStatus.textContent='未コンパイル';
  renderCodeFiles();
  if(typeof renderScriptList==='function')renderScriptList();
  renderPenTools();
  if(typeof save==='function')save();
  codeEditor.focus();
}
addScriptButton.addEventListener('click',e=>{
  e.stopPropagation();
  addScriptMenu.hidden=!addScriptMenu.hidden;
});
addScriptMenu.addEventListener('click',e=>{
  if(e.target.closest('#sampleScriptButton')){
    e.stopPropagation();
    addScriptMenu.hidden=true;
    document.querySelector('#sampleMenuOverlay').hidden=false;
    return;
  }
  const button=e.target.closest('[data-add-script]');
  if(!button)return;
  addScriptMenu.hidden=true;
  addScript(button.dataset.addScript);
});
document.addEventListener('click',e=>{
  if(!e.target.closest('.add-script-wrap'))addScriptMenu.hidden=true;
});
addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){
    e.preventDefault();
    document.querySelector('#compileButton').click();
  }
});
document.querySelector('#compileButton').addEventListener('click',async()=>{
  saveCurrentScript();
  const statusMessage=document.querySelector('#statusMessage');
  try{
    await compileAll();
    renderPenTools();
    if(compileStatus)compileStatus.textContent='コンパイル完了';
    if(statusMessage){statusMessage.textContent='コンパイル完了';statusMessage.style.color='';}
  }catch(error){
    if(compileStatus)compileStatus.textContent='コンパイル失敗';
    if(statusMessage){statusMessage.textContent='コンパイル失敗: '+error.message;statusMessage.style.color='#ff6666';}
    console.error(error);
  }
});
let codeDragging=false;
const codeResize=document.querySelector('#codeResize');
codeResize.addEventListener('pointerdown',e=>{
  codeDragging=true;
  codeResize.setPointerCapture(e.pointerId);
});
addEventListener('pointermove',e=>{
  if(!codeDragging)return;
  const statusHeight=26;
  const h=Math.max(90,Math.min(innerHeight*.65,innerHeight-statusHeight-e.clientY));
  app.style.setProperty('--code-h',h+'px');
});
addEventListener('pointerup',()=>codeDragging=false);

let codeMaximized=false;
let codeHeightBeforeMax='';
const codeMaxButton=document.querySelector('#codeMaxButton');
codeMaxButton.addEventListener('click',()=>{
  codeMaximized=!codeMaximized;
  app.classList.toggle('code-maximized',codeMaximized);
  codeMaxButton.textContent=codeMaximized ? '⤡ 戻す' : '⤢ 最大化';
  codeEditor.focus();
});

// 右ドックのƒx: WGSLスクリプト一覧から選び、現在のレイヤーのsourceへ名前を設定する
const colorBody=document.querySelector('#colorBody');
const scriptPanel=document.querySelector('#scriptPanel');
const scriptList=document.querySelector('#scriptList');
const scriptTarget=document.querySelector('#scriptTarget');
const scriptStatus=document.querySelector('#scriptStatus');
const dockPanelTitle=document.querySelector('#dockPanelTitle');
const shaderScriptButton=document.querySelector('#shaderScriptButton');
function refreshScriptPanel(){
  scriptTarget.textContent=activeLayer ? `現在のレイヤー: ${activeLayer.name}` : '現在のレイヤー: なし';
  scriptList.querySelectorAll('.script-item').forEach(item=>{
    item.classList.toggle('active',!!activeLayer && activeLayer.source===item.dataset.script);
  });
}
function renderScriptList(){
  scriptList.innerHTML='';
  scripts.filter(script=>script.type==='wgsl').forEach(script=>{
    const button=document.createElement('button');
    button.className='script-item';
    button.dataset.script=script.name;
    button.innerHTML=`ƒx ${script.name}${script.compiled?'':'*'}<small>WGSLスクリプト</small>`;
    button.addEventListener('click',()=>{
      if(!activeLayer){scriptStatus.textContent='適用先のレイヤーがない';return;}
      activeLayer.source=script.name;
      scriptStatus.textContent=`${activeLayer.name} に ${script.name} を適用`;
      renderLayers();
      refreshScriptPanel();
      dispatchEvent(new CustomEvent('komaichika:apply-script',{detail:{layer:activeLayer,script:script.name}}));
    });
    scriptList.appendChild(button);
  });
  refreshScriptPanel();
}
renderScriptList();
shaderScriptButton.addEventListener('click',()=>{
  const showScript=scriptPanel.hidden;
  scriptPanel.hidden=!showScript;
  colorBody.hidden=showScript;
  dockPanelTitle.textContent=showScript ? 'スクリプト (WGSL)' : '色相環';
  shaderScriptButton.classList.toggle('active',showScript);
  if(showScript)refreshScriptPanel();
});
layerList.addEventListener('click',()=>setTimeout(refreshScriptPanel));

// 色相環: rを明度V、θを色相Hとし、選択色をpen.colorへ入れる
const colorWheel=document.querySelector('#colorWheel');
const colorWheelMarker=document.querySelector('#colorWheelMarker');
const colorPreview=document.querySelector('#colorPreview');
const colorValue=document.querySelector('#colorValue');
const hueBar=document.querySelector('#hueBar');
const saturationBar=document.querySelector('#saturationBar');
const valueBar=document.querySelector('#valueBar');
let colorH=0,colorS=1,colorV=1;
let colorHistory=JSON.parse(localStorage.getItem('komaichika-color-history')||'[]');
function renderColorHistory(){
  const box=document.querySelector('#colorHistory');
  box.innerHTML='';
  for(const rgb of colorHistory){
    const button=document.createElement('button');
    button.style.background=rgbCss(rgb);
    button.title=`RGB ${rgb.map(x=>Math.round(x*255)).join(', ')}`;
    button.addEventListener('click',()=>setColorFromRgb([...rgb]));
    box.appendChild(button);
  }
}
function addColorHistory(rgb){
  const key=rgb.map(x=>Math.round(x*255)).join(',');
  colorHistory=colorHistory.filter(c=>c.map(x=>Math.round(x*255)).join(',')!==key);
  colorHistory.unshift([...rgb]);
  colorHistory=colorHistory.slice(0,18);
  localStorage.setItem('komaichika-color-history',JSON.stringify(colorHistory));
  renderColorHistory();
}
function hsvToRgb(h,s,v){
  h=(((h%360)+360)%360)/360;
  const i=Math.floor(h*6),f=h*6-i;
  const p=v*(1-s),q=v*(1-f*s),t=v*(1-(1-f)*s);
  return [[v,t,p],[q,v,p],[p,v,t],[p,q,v],[t,p,v],[v,p,q]][i%6];
}
function rgbCss(rgb){return `rgb(${rgb.map(x=>Math.round(x*255)).join(',')})`;}
function drawColorWheel(){
  const ctx=colorWheel.getContext('2d');
  const size=colorWheel.width;
  const image=ctx.createImageData(size,size);
  const center=size/2;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const dx=(x-center+.5)/center,dy=(y-center+.5)/center;
    const r=Math.hypot(dx,dy);
    const index=(y*size+x)*4;
    if(r>1){image.data[index+3]=0;continue;}
    const theta=Math.atan2(-dy,dx);
    const rgb=hsvToRgb(theta*180/Math.PI,colorS,r);
    image.data[index]=rgb[0]*255;
    image.data[index+1]=rgb[1]*255;
    image.data[index+2]=rgb[2]*255;
    image.data[index+3]=255;
  }
  ctx.putImageData(image,0,0);
}
function setColorFromRgb(rgb){
  const max=Math.max(...rgb),min=Math.min(...rgb),d=max-min;
  colorV=max;
  colorS=max===0?0:d/max;
  if(d===0)colorH=0;
  else if(max===rgb[0])colorH=(60*((rgb[1]-rgb[2])/d)+360)%360;
  else if(max===rgb[1])colorH=60*((rgb[2]-rgb[0])/d)+120;
  else colorH=60*((rgb[0]-rgb[1])/d)+240;
  updateColor();
}
function updateColor(){
  pen.color=hsvToRgb(colorH,colorS,colorV);
  hueBar.value=Math.round(colorH/360*1000);
  saturationBar.value=Math.round(colorS*1000);
  valueBar.value=Math.round(colorV*1000);
  hueBar.style.background='linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)';
  saturationBar.style.background=`linear-gradient(to right,${rgbCss(hsvToRgb(colorH,0,colorV))},${rgbCss(hsvToRgb(colorH,1,colorV))})`;
  valueBar.style.background=`linear-gradient(to right,#000,${rgbCss(hsvToRgb(colorH,colorS,1))})`;
  colorPreview.style.background=rgbCss(pen.color);
  colorValue.textContent=`RGB ${pen.color.map(x=>Math.round(x*255)).join(', ')} / HSV ${Math.round(colorH)}°, ${Math.round(colorS*100)}%, ${Math.round(colorV*100)}%`;
  const theta=colorH*Math.PI/180;
  colorWheelMarker.style.left=`${50+Math.cos(theta)*colorV*50}%`;
  colorWheelMarker.style.top=`${50-Math.sin(theta)*colorV*50}%`;
  colorWheelMarker.style.background=rgbCss(pen.color);
  drawColorWheel();
}
let colorWheelDragging=false;
function pickColorWheel(e){
  const rect=colorWheel.getBoundingClientRect();
  const dx=(e.clientX-rect.left)/rect.width*2-1;
  const dy=(e.clientY-rect.top)/rect.height*2-1;
  colorV=Math.min(1,Math.hypot(dx,dy));
  colorH=((Math.atan2(-dy,dx)*180/Math.PI)%360+360)%360;
  updateColor();
}
colorWheel.addEventListener('pointerdown',e=>{
  colorWheelDragging=true;
  colorWheel.setPointerCapture(e.pointerId);
  pickColorWheel(e);
});
colorWheel.addEventListener('pointermove',e=>{if(colorWheelDragging)pickColorWheel(e);});
colorWheel.addEventListener('pointerup',()=>colorWheelDragging=false);
hueBar.addEventListener('input',()=>{colorH=hueBar.value/1000*360;updateColor();});
saturationBar.addEventListener('input',()=>{colorS=saturationBar.value/1000;updateColor();});
valueBar.addEventListener('input',()=>{colorV=valueBar.value/1000;updateColor();});
updateColor();

const fileMenu=document.querySelector('#fileMenu');
const layerMenu=document.querySelector('#layerMenu');
document.addEventListener('click',()=>{document.querySelectorAll('.menu-dropdown').forEach(m=>m.hidden=true);});
document.querySelector('#loadImageInput').addEventListener('change',e=>{
  if(e.target.files[0])loadImageFile(e.target.files[0]);
  e.target.value='';
});
document.querySelector('#savePngButton').addEventListener('click',()=>exportPNG());
document.querySelector('#saveProjectButton').addEventListener('click',()=>exportProjectJSON());
document.querySelector('#loadProjectButton').addEventListener('click',()=>document.querySelector('#loadProjectInput').click());
document.querySelector('#saveBrowserButton').addEventListener('click',()=>saveProjectToBrowser());
document.querySelector('#loadBrowserButton').addEventListener('click',()=>loadProjectFromBrowser());
document.querySelector('#loadProjectInput').addEventListener('change',e=>{
  if(e.target.files[0])loadProjectJSON(e.target.files[0]);
  e.target.value='';
});
document.querySelector('#renameProjectButton').addEventListener('click',()=>{
  const name=prompt('プロジェクト名を変更',project.name||'無題');
  if(name===null)return;
  project.name=name.trim()||'無題';
  saveProjectInfo();
});
document.querySelectorAll('[data-menu-add-layer]').forEach(button=>{
  button.addEventListener('click',()=>addLayer(button.dataset.menuAddLayer));
});
saveProjectInfo();

const menus=['fileMenu','layerMenu','editMenu','viewMenu','scriptMenu','helpMenu'].map(id=>document.querySelector('#'+id));
function toggleMenu(menu){
  const open=menu.hidden;
  menus.forEach(m=>m.hidden=true);
  menu.hidden=!open;
}
[['fileMenuButton','fileMenu'],['layerMenuButton','layerMenu'],['editMenuButton','editMenu'],['viewMenuButton','viewMenu'],['scriptMenuButton','scriptMenu'],['helpMenuButton','helpMenu']]
.forEach(([button,menu])=>{
  document.querySelector('#'+button).addEventListener('click',e=>{e.stopPropagation();toggleMenu(document.querySelector('#'+menu));});
});
document.querySelector('#newProjectButton').addEventListener('click',newProject);
document.querySelector('#menuUndoButton').addEventListener('click',undo);
document.querySelector('#menuRedoButton').addEventListener('click',redo);
document.querySelector('#flipHorizontalButton').addEventListener('click',()=>flipLayer(true));
document.querySelector('#flipVerticalButton').addEventListener('click',()=>flipLayer(false));
document.querySelector('#resetZoomButton').addEventListener('click',()=>{zoom=0;viewOffset=[0,0];});
document.querySelector('#toggleCodeButton').addEventListener('click',()=>{
  const panel=document.querySelector('#codePanel');
  panel.style.display=panel.style.display==='none'?'':'none';
});
document.querySelector('#menuCompileButton').addEventListener('click',()=>document.querySelector('#compileButton').click());
document.querySelectorAll('[data-menu-add-script]').forEach(b=>b.addEventListener('click',()=>addScript(b.dataset.menuAddScript)));
document.querySelector('#shortcutButton').addEventListener('click',()=>{
  alert('Ctrl+S: コンパイル\nCtrl+Z: 元に戻す\nCtrl+Shift+Z / Ctrl+Y: やり直す\nTab: 4スペース\nAlt+クリック: const位置指定（通常レイヤー）');
});

document.querySelector('#sampleMenuOverlay').addEventListener('click',e=>{
  const overlay=document.querySelector('#sampleMenuOverlay');
  if(e.target===overlay||e.target.closest('#sampleMenuClose')){overlay.hidden=true;return;}
  const button=e.target.closest('[data-sample-script]');
  if(button){overlay.hidden=true;addSampleScript(button.dataset.sampleScript);}
});
addEventListener('keydown',e=>{
  if(e.key==='Escape')document.querySelector('#sampleMenuOverlay').hidden=true;
});

function ensurePenUniforms(){
  penUniforms.const0=penUniforms.const0||[0,0];
  const defaults=[[0,0,0,1],[1,1,1,1],[1,0,0,1],[0,1,0,1],[0,0,1,1]];
  for(let i=0;i<5;i++)penUniforms['color'+i]=penUniforms['color'+i]||defaults[i];
  return penUniforms;
}
function syncPenUniformInline(){
  const u=ensurePenUniforms();
  document.querySelectorAll('[data-pen-const]').forEach(input=>{input.value=u.const0[input.dataset.axis];});
  document.querySelectorAll('[data-pen-color]').forEach(button=>{
    const c=u['color'+button.dataset.penColor];
    button.style.background=`rgba(${Math.round(c[0]*255)},${Math.round(c[1]*255)},${Math.round(c[2]*255)},${c[3]??1})`;
  });
}
document.querySelectorAll('[data-pen-const]').forEach(input=>input.addEventListener('input',()=>{
  ensurePenUniforms().const0[input.dataset.axis]=parseFloat(input.value)||0;
  savePenUniforms();
}));
document.querySelectorAll('[data-pen-color]').forEach(button=>button.addEventListener('click',()=>{
  const alpha=parseInt(document.getElementById('pen-alpha').value)/100;
  ensurePenUniforms()['color'+button.dataset.penColor]=[pen.color[0],pen.color[1],pen.color[2],alpha];
  syncPenUniformInline();
  savePenUniforms();
}));
syncPenUniformInline();

renderColorHistory();

let codeHeightBeforeHide='';
document.querySelector('#codeHideButton').addEventListener('click',()=>{
  codeHeightBeforeHide=app.style.getPropertyValue('--code-h');
  app.style.setProperty('--code-h','0px');
  app.classList.add('code-hidden');
  document.querySelector('#codeShowButton').hidden=false;
});
document.querySelector('#codeShowButton').addEventListener('click',()=>{
  app.classList.remove('code-hidden');
  if(codeHeightBeforeHide)app.style.setProperty('--code-h',codeHeightBeforeHide);
  else app.style.removeProperty('--code-h');
  document.querySelector('#codeShowButton').hidden=true;
});
document.addEventListener("keydown",e=>{
  if(e.target.tagName==="TEXTAREA"||e.target.tagName==="INPUT")return;
  const n=Number(e.key);
  if(n>=1&&n<=9&&colorHistory[n-1])setColorFromRgb([...colorHistory[n-1]]);
});

document.addEventListener('keydown',e=>{
  if(e.target.tagName==='TEXTAREA'||e.target.tagName==='INPUT'||e.ctrlKey||e.metaKey||e.altKey)return;
  const script=scripts.find(s=>{
    const m=s.code.match(/@shortcut\(([^)]+)\)/);
    return m&&m[1].trim().toLowerCase()===e.key.toLowerCase();
  });
  if(script){
    pen.function=script.name;
    currentTool='pen';
    renderPenTools();
  }
});

document.querySelector('#resetViewButton').addEventListener('click',()=>{zoom=0;viewOffset=[0,0];});
