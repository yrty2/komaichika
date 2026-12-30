const canvas=document.querySelector(".canvas");
const ktx=new easyKey(document);
const geo=new geometry(0,2);
const gpu=new WGPU(geo,"fragment");
let gpuContexts=[];
let layers=[];
const files=[];
const penPipelines=new Map();
let scripts=[];
const compiledPipelines=new Map();
const storageName="komaichika-";
//解像度
const project=JSON.parse(localStorage.getItem("komaichika-project")||'{"name":"無題","width":1024,"height":1024}');
let width=project.width||1024;
let height=project.height||1024;
function saveProjectInfo(){
    project.width=width;project.height=height;
    localStorage.setItem("komaichika-project",JSON.stringify(project));
    const tab=document.querySelector("#docTab");
    if(tab)tab.textContent=project.name||"無題";
}
const fragmentMesh=[-1,-1,-1,1,1,-1,1,1];
const fragmentIndex=[0,1,2,3,2,1];
let voidTexture;
function gpuWidth(){return Math.min(width,2048);}
function gpuHeight(){return Math.min(height,2048);}
function resizeGPUTextures(){
    if(voidTexture)voidTexture.destroy();
    voidTexture=gpu.device.createTexture({size:[gpuWidth(),gpuHeight()],format:"rgba16float",usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_SRC|GPUTextureUsage.COPY_DST});
    for(const t of flashPool)t.destroy();
    flashPool=[];flashPoolIndex=0;
    if(finalTexture)finalTexture.destroy();
    finalTexture=gpu.device.createTexture({size:[width,height],format:"rgba16float",usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.COPY_SRC|GPUTextureUsage.RENDER_ATTACHMENT});
}
let finalTexture;
let penBindGroupLayout;
let drawPipeline;
let thumbPipeline;
let viewPipeline;
let shaderBindGroupLayout;
let zoom=0;
let viewOffset=[0,0];
let mousePos=[0,0];
let timeOrigin=performance.now();
let compileRandom=Math.random();
function elapsedTime(){return (performance.now()-timeOrigin)/1000;}
let backgroundType=0;
function createCompositePipeline(wgsl,module){
    return gpu.device.createRenderPipeline({
        layout:gpu.device.createPipelineLayout({bindGroupLayouts:[shaderBindGroupLayout]}),
        vertex:{module:module||gpu.device.createShaderModule({code:wgsl}),entryPoint:"main",buffers:[{arrayStride:8,attributes:[{shaderLocation:0,offset:0,format:"float32x2"}]}]},
        fragment:{module:module||gpu.device.createShaderModule({code:wgsl}),entryPoint:"fragmain",targets:[{format:"rgba16float"}]},
        primitive:gpu.webGPUprimitives,
        depthStencil:{depthWriteEnabled:true,depthCompare:"less",format:"depth24plus"}
    });
}
async function initialize(){
    await load();
    gpu.wgsl=DRAW_WGSL;
    //gpu.minFilter="linear";gpu.magFilter="linear";
    canvas.width=2048;
    canvas.height=2048;
    await gpu.initializegeek(canvas,["float32x2"],[]);
    shaderBindGroupLayout=gpu.device.createBindGroupLayout({entries:[
        {binding:0,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type:"uniform"}},
        {binding:1,visibility:GPUShaderStage.FRAGMENT,sampler:{type:"filtering"}},
        {binding:2,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}},
        {binding:3,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:"float"}}
    ]});
    await compileAll().catch(error=>{const el=document.querySelector("#statusMessage");if(el){el.textContent="コンパイル失敗: "+error.message;el.style.color="#ff6666";}});
    voidTexture=gpu.device.createTexture({
    size:[gpuWidth(),gpuHeight()],
    format:"rgba16float",usage:
    GPUTextureUsage.RENDER_ATTACHMENT|
    GPUTextureUsage.TEXTURE_BINDING|
    GPUTextureUsage.COPY_SRC|
    GPUTextureUsage.COPY_DST
    });
    finalTexture=gpu.device.createTexture({size:[width,height],format:"rgba16float",usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.COPY_SRC|GPUTextureUsage.RENDER_ATTACHMENT});
    drawPipeline=createCompositePipeline(DRAW_WGSL);
    thumbPipeline=gpu.generatePipeline(DRAW_WGSL,["float32x2"],[],shaderBindGroupLayout);
    viewPipeline=gpu.generatePipeline(VIEW_WGSL,["float32x2"],[],shaderBindGroupLayout);
    textureA=createFlashTexture();
    textureB=createFlashTexture();
    if(typeof renderLayers==="function")renderLayers();
    if(typeof renderCodeFiles==="function")renderCodeFiles();
    if(typeof renderPenTools==="function")renderPenTools();
    render();
}
async function render(){
    await GPURENDER();
    uirender();
    requestAnimationFrame(render);
}
function uirender(){
    document.getElementById("canvasscale").innerText=`${width}x${height}`;
}
function createShaderLayer(name,source){
    const layer={alpha:1,name:name,type:"shader",source:source,const0:[0,0],const1:[0,0],const2:[0,0],color0:[0,0,0,1],color1:[1,1,1,1],color2:[1,0,0,1],float0:0,float1:0,float2:0,visible:true,opacity:1,index:[layers.length]};
    layers.push(layer);
    return layer;
}
function createDrawLayer(name){
    const layer={alpha:1,name:name,type:"draw",pixels:new Uint16Array(width*height*4),const0:[0,0],const1:[0,0],const2:[0,0],color0:[0,0,0,1],color1:[1,1,1,1],color2:[1,0,0,1],float0:0,float1:0,float2:0,visible:true,opacity:1,index:[layers.length]};
    layers.push(layer);
    return layer;
}
function createGroupLayer(name){
    const layer={alpha:1,name:name,type:"group",children:[],open:true,const0:[0,0],const1:[0,0],const2:[0,0],color0:[0,0,0,1],color1:[1,1,1,1],color2:[1,0,0,1],float0:0,float1:0,float2:0,visible:true,opacity:1,index:[layers.length]};
    layers.push(layer);
    return layer;
}
function createLayerTexture(){
    return gpu.device.createTexture({
        size:[width,height],format:"rgba16float",
        usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.COPY_SRC|GPUTextureUsage.RENDER_ATTACHMENT
    });
}
function ensureLayerTextures(layer){
    if(!layer.texture){
        layer.texture=createLayerTexture();
        if(layer.pixels)gpu.device.queue.writeTexture({texture:layer.texture},layer.pixels,{bytesPerRow:width*8,rowsPerImage:height},{width,height});
    }
    if(!layer.backTexture)layer.backTexture=createLayerTexture();
    return layer.texture;
}
function cloneGPUTexture(texture){
    if(!gpu.device||!texture)return undefined;
    const copy=createLayerTexture();
    const enc=gpu.device.createCommandEncoder();
    enc.copyTextureToTexture({texture},{texture:copy},{width,height});
    gpu.device.queue.submit([enc.finish()]);
    return copy;
}
async function readbackLayerPixels(layer){
    if(!layer.texture)return;
    const bytesPerRow=Math.ceil(width*8/256)*256;
    const buffer=gpu.device.createBuffer({size:bytesPerRow*height,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const enc=gpu.device.createCommandEncoder();
    enc.copyTextureToBuffer({texture:layer.texture},{buffer,bytesPerRow,rowsPerImage:height},{width,height});
    gpu.device.queue.submit([enc.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const src=new Uint8Array(buffer.getMappedRange());
    const out=new Uint16Array(width*height*4);
    for(let y=0;y<height;y++)out.set(new Uint16Array(src.buffer,src.byteOffset+y*bytesPerRow,width*4),y*width*4);
    buffer.unmap();buffer.destroy();
    layer.pixels=out;
}
async function readbackLayerRegion(layer,rect){
    if(!layer.texture||!rect)return readbackLayerPixels(layer);
    const w=rect.maxX-rect.minX+1,h=rect.maxY-rect.minY+1;
    const bytesPerRow=Math.ceil(w*8/256)*256;
    const buffer=gpu.device.createBuffer({size:bytesPerRow*h,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const enc=gpu.device.createCommandEncoder();
    enc.copyTextureToBuffer({texture:layer.texture,origin:[rect.minX,rect.minY,0]},{buffer,bytesPerRow,rowsPerImage:h},{width:w,height:h});
    gpu.device.queue.submit([enc.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const src=new Uint8Array(buffer.getMappedRange());
    if(!layer.pixels||layer.pixels.length!==width*height*4)layer.pixels=new Uint16Array(width*height*4);
    for(let y=0;y<h;y++)layer.pixels.set(new Uint16Array(src.buffer,src.byteOffset+y*bytesPerRow,w*4),((rect.minY+y)*width+rect.minX)*4);
    buffer.unmap();buffer.destroy();
}
function floatToHalf(value){
    const f=new Float32Array(1),u=new Uint32Array(f.buffer);f[0]=value;
    const x=u[0],sign=(x>>16)&0x8000;let exp=((x>>23)&0xff)-112;
    if(exp>=31)return sign|0x7c00;
    if(exp<=0)return sign;
    return sign|(exp<<10)|((x>>13)&0x3ff);
}
function pixelsToBase64(pixels){
    const bytes=new Uint8Array(pixels.buffer,pixels.byteOffset,pixels.byteLength);
    let bin='';const chunk=0x8000;
    for(let i=0;i<bytes.length;i+=chunk)bin+=String.fromCharCode(...bytes.subarray(i,i+chunk));
    return btoa(bin);
}
function base64ToPixels(text){
    const bin=atob(text);
    if(bin.length===width*height*4){
        const out=new Uint16Array(width*height*4);
        for(let i=0;i<out.length;i++)out[i]=floatToHalf(bin.charCodeAt(i)/255);
        return out;
    }
    const bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    return new Uint16Array(bytes.buffer);
}
let textureA,textureB;
function createFlashTexture(){
  return gpu.device.createTexture({
    size: [gpuWidth(), gpuHeight()],
    format: "rgba16float",
    usage:
      GPUTextureUsage.RENDER_ATTACHMENT|
      GPUTextureUsage.TEXTURE_BINDING|
      GPUTextureUsage.COPY_SRC|
      GPUTextureUsage.COPY_DST
  });
}
function createScript(name,code,type){
    scripts.push({
        name:name,
        code:code,
        type:type,
        compiled:false,updatedAt:Date.now(),uniforms:{const0:[0,0],const1:[0,0],const2:[0,0],color0:[0,0,0,1],color1:[1,1,1,1],color2:[1,0,0,1],float0:0,float1:0,float2:0}
    });
}
let flashPool=[];
let flashPoolIndex=0;
function acquireFlashTexture(used){
    if(flashPoolIndex>=flashPool.length)flashPool.push(createFlashTexture());
    const t=flashPool[flashPoolIndex++];
    used.add(t);
    return t;
}
function setLayerColorUniforms(layer){
    const defaults=[[0,0,0,1],[1,1,1,1],[1,0,0,1]];
    for(let i=0;i<3;i++){
        const c=layer["color"+i]||defaults[i];
        gpu.uniform[16+i*4]=c[0];gpu.uniform[17+i*4]=c[1];gpu.uniform[18+i*4]=c[2];gpu.uniform[19+i*4]=c[3]??1;
    }
    gpu.uniform[28]=layer.float0??0;gpu.uniform[29]=layer.float1??0;gpu.uniform[30]=layer.float2??0;gpu.uniform[31]=compileRandom;
}
async function renderThumbnail(l,flash){
    if(!l.thumbCanvas)return;
    if(!l.thumbContext){
        l.thumbContext=l.thumbCanvas.getContext("webgpu");
        l.thumbContext.configure({device:gpu.device,format:gpu.presentationFormat,alphaMode:"opaque"});
    }
    gpu.pipeline=thumbPipeline;
    gpu.setGPUTexture(0,flash);
    gpu.setGPUTexture(1,voidTexture);
    gpu.uniform[0]=1;
    gpu.setRenderTarget(l.thumbContext.getCurrentTexture());
    await gpu.render();
}
async function compositeTexture(bottom,top,layer,used){
    const next=acquireFlashTexture(used);
    gpu.pipeline=drawPipeline;
    gpu.setGPUTexture(0,bottom);
    gpu.setGPUTexture(1,top);
    gpu.uniform[0]=layer.alpha;
    gpu.uniform[6]=(layer.const0||[0,0])[0];gpu.uniform[7]=(layer.const0||[0,0])[1];
    gpu.uniform[8]=(layer.const1||[0,0])[0];gpu.uniform[9]=(layer.const1||[0,0])[1];
    gpu.uniform[10]=(layer.const2||[0,0])[0];gpu.uniform[11]=(layer.const2||[0,0])[1];setLayerColorUniforms(layer);
    gpu.setRenderTarget(next);
    await gpu.render();
    return next;
}
async function renderLayerList(list,flash,used){
    for(const l of list){
        if(!l.visible)continue;
        if(l.type=="group"){
            const innerUsed=new Set(used);
            innerUsed.add(flash);
            let groupResult=await renderLayerList(l.children||[],voidTexture,innerUsed);
            if(l.source&&compiledPipelines.has(l.source)){
                const next=acquireFlashTexture(used);
                gpu.pipeline=compiledPipelines.get(l.source);
                gpu.setGPUTexture(0,groupResult);
                gpu.setGPUTexture(1,voidTexture);
                gpu.uniform[0]=1;
                gpu.uniform[6]=(l.const0||[0,0])[0];gpu.uniform[7]=(l.const0||[0,0])[1];
                gpu.uniform[8]=(l.const1||[0,0])[0];gpu.uniform[9]=(l.const1||[0,0])[1];
                gpu.uniform[10]=(l.const2||[0,0])[0];gpu.uniform[11]=(l.const2||[0,0])[1];setLayerColorUniforms(l);
                gpu.setRenderTarget(next);
                await gpu.render();
                groupResult=next;
            }
            if(groupResult==voidTexture){
                await renderThumbnail(l,voidTexture);
                continue;
            }
            await renderThumbnail(l,groupResult);
            used.add(groupResult);
            const next=await compositeTexture(flash,groupResult,l,used);
            used.delete(groupResult);
            used.delete(flash);
            flash=next;
            continue;
        }
        const next=acquireFlashTexture(used);
        gpu.pipeline=l.source?compiledPipelines.get(l.source):drawPipeline;
        gpu.setGPUTexture(0,flash);
        gpu.setGPUTexture(1,l.type=="draw"?ensureLayerTextures(l):voidTexture);
        gpu.uniform[0]=l.alpha;
        gpu.uniform[6]=(l.const0||[0,0])[0];gpu.uniform[7]=(l.const0||[0,0])[1];
        gpu.uniform[8]=(l.const1||[0,0])[0];gpu.uniform[9]=(l.const1||[0,0])[1];
        gpu.uniform[10]=(l.const2||[0,0])[0];gpu.uniform[11]=(l.const2||[0,0])[1];setLayerColorUniforms(l);
        gpu.setRenderTarget(next);
        await gpu.render();
        used.delete(flash);
        flash=next;
        await renderThumbnail(l,flash);
    }
    return flash;
}
async function GPURENDER(){
    gpu.uniform=[0,canvas.clientWidth/canvas.clientHeight,gpuWidth(),gpuHeight(),zoom,backgroundType,viewOffset[0],viewOffset[1],0,0,0,0,mousePos[0],mousePos[1],elapsedTime(),0,0,0,0,1,1,1,1,1,1,0,0,1,0,0,0,0];
    flashPoolIndex=0;
    const used=new Set([voidTexture]);
    const flash=await renderLayerList(layers,voidTexture,used);
    if(finalTexture&&flash!==voidTexture){
        gpu.pipeline=drawPipeline;
        gpu.setGPUTexture(0,flash);
        gpu.setGPUTexture(1,voidTexture);
        gpu.uniform[0]=1;
        gpu.setRenderTarget(finalTexture);
        await gpu.render();
    }
    gpu.setRenderTarget(null);
    gpu.setGPUTexture(0,flash);
    gpu.setGPUTexture(1,voidTexture);
    gpu.pipeline=viewPipeline;
    gpu.uniform=[canvas.clientWidth/canvas.clientHeight,gpuWidth()/gpuHeight(),zoom,backgroundType,viewOffset[0],-viewOffset[1]];
    await gpu.render();
}
async function compileAll(){
    timeOrigin=performance.now();
    compileRandom=Math.random();
    if(!penBindGroupLayout)penBindGroupLayout=gpu.device.createBindGroupLayout({entries:[
        {binding:0,visibility:GPUShaderStage.COMPUTE,buffer:{type:"uniform"}},
        {binding:1,visibility:GPUShaderStage.COMPUTE,texture:{sampleType:"float"}},
        {binding:2,visibility:GPUShaderStage.COMPUTE,storageTexture:{access:"write-only",format:"rgba16float"}},
        {binding:3,visibility:GPUShaderStage.COMPUTE,texture:{sampleType:"float"}},
        {binding:4,visibility:GPUShaderStage.COMPUTE,texture:{sampleType:"float"}},
        {binding:5,visibility:GPUShaderStage.COMPUTE,storageTexture:{access:"write-only",format:"rgba16float"}}
    ]});
    const errors=[];
    for(const s of scripts){
        if(s.type=="wgsl"){
            const code=createShaderCode(s.code);
            const module=gpu.device.createShaderModule({code});
            const info=await module.getCompilationInfo();
            const messages=info.messages.filter(m=>m.type==="error");
            if(messages.length){
                s.compiled=false;
                errors.push(s.name+": "+messages.map(m=>m.lineNum+":"+m.linePos+" "+m.message).join(" / "));
                continue;
            }
            compiledPipelines.set(s.name,createCompositePipeline(code,module));
            s.compiled=true;
        }
        if(s.type=="pen"||s.type=="geek"){
            const code=createPenCode(s.code,s.type=="geek");
            const module=gpu.device.createShaderModule({code});
            const info=await module.getCompilationInfo();
            const messages=info.messages.filter(m=>m.type==="error");
            if(messages.length){
                s.compiled=false;
                errors.push(s.name+": "+messages.map(m=>m.lineNum+":"+m.linePos+" "+m.message).join(" / "));
                continue;
            }
            penPipelines.set(s.name,gpu.device.createComputePipeline({
                layout:gpu.device.createPipelineLayout({bindGroupLayouts:[penBindGroupLayout]}),
                compute:{module,entryPoint:"main"}
            }));
            s.compiled=true;
        }
    }
    if(typeof renderPenTools==="function")renderPenTools();
    if(typeof renderCodeFiles==="function")renderCodeFiles();
    if(typeof renderScriptList==="function")renderScriptList();
    if(errors.length)throw new Error(errors.join(" | "));
}
let penPrevPos=null;
let currentTool="pen";
let toolDrag=null;
let selectionRect=null;
const toolOverlay=document.createElement("div");
toolOverlay.className="tool-overlay";
toolOverlay.hidden=true;
document.querySelector("#viewport").appendChild(toolOverlay);
function updateToolOverlay(x1,y1,x2,y2,circle=false){
    const rect=canvas.getBoundingClientRect();
    const view=document.querySelector("#viewport").getBoundingClientRect();
    const left=rect.left-view.left+Math.min(x1,x2);
    const top=rect.top-view.top+Math.min(y1,y2);
    toolOverlay.hidden=false;
    toolOverlay.style.left=left+"px";
    toolOverlay.style.top=top+"px";
    toolOverlay.style.width=Math.abs(x2-x1)+"px";
    toolOverlay.style.height=Math.abs(y2-y1)+"px";
    toolOverlay.style.borderRadius=circle?"50%":"0";
}
function halfToFloat(h){
    const sign=(h>>15)&1,exp=(h>>10)&31,frac=h&1023;
    if(exp===0)return (sign?-1:1)*frac/1024*Math.pow(2,-14);
    if(exp===31)return frac?NaN:(sign?-Infinity:Infinity);
    return (sign?-1:1)*(1+frac/1024)*Math.pow(2,exp-15);
}
async function drawCircleTool(center,edge,fill){
    if(!activeLayer||activeLayer.type!=="draw")return;
    if(typeof pushHistory==="function")pushHistory();
    await readbackLayerPixels(activeLayer);
    const radius=Math.hypot(edge[0]-center[0],edge[1]-center[1]);
    const alpha=parseInt(document.getElementById("pen-alpha").value)/100;
    const thickness=Math.max(1,pen.size||1);
    const minX=Math.max(0,Math.floor(center[0]-radius-thickness));
    const maxX=Math.min(width-1,Math.ceil(center[0]+radius+thickness));
    const minY=Math.max(0,Math.floor(center[1]-radius-thickness));
    const maxY=Math.min(height-1,Math.ceil(center[1]+radius+thickness));
    for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
        const d=Math.hypot(x-center[0],y-center[1]);
        if(fill?d>radius:Math.abs(d-radius)>thickness/2)continue;
        const i=(y*width+x)*4;
        for(let c=0;c<3;c++){
            const old=halfToFloat(activeLayer.pixels[i+c]);
            activeLayer.pixels[i+c]=floatToHalf(old+(pen.color[c]-old)*alpha);
        }
        const oldA=halfToFloat(activeLayer.pixels[i+3]);
        activeLayer.pixels[i+3]=floatToHalf(alpha+oldA*(1-alpha));
    }
    activeLayer.texture=undefined;activeLayer.backTexture=undefined;
    save();
}
let strokeDirtyRect=null;
let constDragging=false;
let panDrag=null;
function screenPos(e){
    return [e.offsetX/canvas.clientWidth*2-1,
            1-e.offsetY/canvas.clientHeight*2];
}
function worldPos(e){
    const p=screenPos(e),scale=Math.exp(zoom);
    const aspectX=canvas.clientWidth/canvas.clientHeight;
    return [p[0]*aspectX*scale+viewOffset[0],p[1]*scale+viewOffset[1]];
}
function canvasPos(e){
    const p=worldPos(e);
    const aspectY=gpuWidth()/gpuHeight();
    return [Math.floor((p[0]+1)/2*width),Math.floor((1-p[1]*aspectY)/2*height)];
}
function pickShaderConst(e){
    if(e.altKey&&!(typeof uniformSettingsOpen!=="undefined"&&uniformSettingsOpen)){
        penUniforms.const0=worldPos(e);
        if(typeof syncPenUniformInline==="function")syncPenUniformInline();
        savePenUniforms();
        return true;
    }
    if(!activeLayer||(activeLayer.type==="draw"&&!e.altKey&&!constDragging))return false;
    activeLayer["const"+selectedConstIndex]=worldPos(e);
    if(typeof syncLayerControls==="function")syncLayerControls();
    return true;
}
canvas.addEventListener("wheel",e=>{
    e.preventDefault();
    const p=screenPos(e),oldScale=Math.exp(zoom);
    zoom+=e.deltaY/1000;
    const newScale=Math.exp(zoom);
    viewOffset[0]+=p[0]*(canvas.clientWidth/canvas.clientHeight)*(oldScale-newScale);
    viewOffset[1]+=p[1]*(oldScale-newScale);
},{passive:false});
canvas.addEventListener("pointerdown",async e=>{
    if(e.button===1){e.preventDefault();panDrag={start:screenPos(e),offset:[...viewOffset]};canvas.setPointerCapture(e.pointerId);return;}
    if(e.button===2){e.preventDefault();if(e.ctrlKey)pickFinalColor(canvasPos(e));else pickPixelColor(activeLayer,canvasPos(e));return;}
    if(qKeyDown){
        const rgb=await pickPixelColor(activeLayer,canvasPos(e));
        if(rgb){
            if(!qFirstColor)qFirstColor=rgb;
            else{
                setColorFromRgb(qFirstColor.map((v,i)=>(v+rgb[i])/2));
                qFirstColor=null;
            }
        }
        return;
    }
    if(currentTool!=="pen"){
        toolDrag={start:canvasPos(e),startOffset:[e.offsetX,e.offsetY]};
        canvas.setPointerCapture(e.pointerId);
        return;
    }
    if(pickShaderConst(e)){constDragging=true;canvas.setPointerCapture(e.pointerId);return;}
    if(!activeLayer||activeLayer.type!=="draw"||!penPipelines.has(pen.function))return;
    if(typeof pushHistory==="function")pushHistory();
    if(typeof addColorHistory==="function")addColorHistory(pen.color);
    pen.down=true;
    if(typeof clearStrokeTexture==="function")clearStrokeTexture();
    penPrevPos=canvasPos(e);
    dispatchPen(activeLayer,penPrevPos,penPrevPos);
});
canvas.addEventListener("pointermove",e=>{
    mousePos=worldPos(e);
    if(panDrag){
        const p=screenPos(e),scale=Math.exp(zoom);
        viewOffset=[panDrag.offset[0]-(p[0]-panDrag.start[0])*(canvas.clientWidth/canvas.clientHeight)*scale,
                    panDrag.offset[1]-(p[1]-panDrag.start[1])*scale];
        return;
    }
    if(constDragging){pickShaderConst(e);return;}
    if(toolDrag){
        const [x1,y1]=toolDrag.startOffset;
        if(currentTool==="select")updateToolOverlay(x1,y1,e.offsetX,e.offsetY,false);
        else{
            const r=Math.hypot(e.offsetX-x1,e.offsetY-y1);
            updateToolOverlay(x1-r,y1-r,x1+r,y1+r,true);
        }
        return;
    }
    if(!pen.down)return;
    const penScript=scripts.find(s=>s.name===pen.function);
    if(penScript&&hasMarker(penScript,"flash"))return;
    const events=e.getCoalescedEvents?e.getCoalescedEvents():[e];
    for(const ev of events.length?events:[e]){
        const pos=canvasPos(ev);
        dispatchPen(activeLayer,penPrevPos,pos);
        penPrevPos=pos;
    }
});
document.addEventListener("pointerup",e=>{
    if(toolDrag){
        const end=canvasPos(e);
        if(currentTool==="select"){
            selectionRect={
                minX:Math.min(toolDrag.start[0],end[0]),minY:Math.min(toolDrag.start[1],end[1]),
                maxX:Math.max(toolDrag.start[0],end[0]),maxY:Math.max(toolDrag.start[1],end[1])
            };
        }else{
            toolOverlay.hidden=true;
            drawCircleTool(toolDrag.start,end,currentTool==="circle-fill");
        }
        toolDrag=null;
    }
    if(pen.down&&activeLayer&&activeLayer.type==="draw"){const rect=strokeDirtyRect;strokeDirtyRect=null;readbackLayerRegion(activeLayer,rect).then(save);}
    pen.down=false;penPrevPos=null;constDragging=false;panDrag=null;
});


// ユーティリティショートカット
let qKeyDown=false;
let qFirstColor=null;
canvas.addEventListener("contextmenu",e=>e.preventDefault());
document.addEventListener("keydown",e=>{
    if(e.target.tagName==="TEXTAREA"||e.target.tagName==="INPUT")return;
    const key=e.key.toLowerCase();
    if(key==="q")qKeyDown=true;
    if(key==="o"||key==="p"){
        pen.size=Math.max(0,pen.size+(key==="p"?1:-1));
        document.getElementById("pen-size").value=pen.size;
    }
});
document.addEventListener("keyup",e=>{
    if(e.key.toLowerCase()==="q"){qKeyDown=false;qFirstColor=null;}
});

document.querySelector("#backgroundToggle").addEventListener("click",e=>{
    backgroundType=backgroundType?0:1;
    e.currentTarget.textContent=backgroundType?"背景: チェック柄":"背景: 白";
});
