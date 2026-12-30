// ペン／ギークペンのコンピュートシェーダー生成とdispatch、スポイト
const pen={color:[0,0,0],down:false,size:0,alpha:1,function:null};
let penBeforeEraser=null;
let strokeTextureA=null,strokeTextureB=null;
function ensureStrokeTextures(){
    if(strokeTextureA&&strokeTextureA.width===width&&strokeTextureA.height===height)return;
    if(strokeTextureA)strokeTextureA.destroy();
    if(strokeTextureB)strokeTextureB.destroy();
    const make=()=>gpu.device.createTexture({size:[width,height],format:"rgba16float",usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.COPY_SRC|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT});
    strokeTextureA=make();strokeTextureB=make();
}
function clearStrokeTexture(){
    ensureStrokeTextures();
    gpu.device.queue.writeTexture({texture:strokeTextureA},new Uint16Array(width*height*4),{bytesPerRow:width*8,rowsPerImage:height},{width,height});
}
const penUniforms=JSON.parse(localStorage.getItem("komaichika-pen-uniforms")||"null")||{const0:[0,0],const1:[0,0],const2:[0,0],color0:[0,0,0,1],color1:[1,1,1,1],color2:[1,0,0,1],color3:[0,1,0,1],color4:[0,0,1,1],float0:0,float1:0,float2:0};
function savePenUniforms(){localStorage.setItem("komaichika-pen-uniforms",JSON.stringify(penUniforms));}
function hasMarker(script,name){
    if(!script)return false;
    const alias={full:"F",iterate:"I",flash:"f",geekest:"G",geeker:"g"}[name];
    const line=script.code.split("\n").find(line=>/^\s*@?(?:[Gg][FIf]*|(?:full|flash|iterate|geeker|geekest|G|g|F|I|f)(?:\s*,\s*(?:full|flash|iterate|geeker|geekest|G|g|F|I|f))*)\s*$/.test(line))||"";
    return new RegExp("(^|[\\s,@])(?:"+name+")\\b").test(line)||(alias&&(new RegExp("(^|[\\s,@])"+alias+"\\b").test(line)||(/^\s*@?[Gg]/.test(line)&&line.includes(alias))));
}
function dispatchPen(layer,from,to,step=1){
    const pipeline=penPipelines.get(pen.function);
    if(!pipeline||!layer||layer.type!=="draw")return;
    ensureLayerTextures(layer);
    ensureStrokeTextures();
    pen.alpha=parseInt(document.getElementById("pen-alpha").value)/100;
    const size=Math.max(pen.size,.5);
    const script=scripts.find(s=>s.name===pen.function);
    const pu=penUniforms;
    const full=hasMarker(script,"full");
    const minX=full?0:Math.max(0,Math.floor(Math.min(from[0],to[0])-size-1));
    const minY=full?0:Math.max(0,Math.floor(Math.min(from[1],to[1])-size-1));
    const maxX=full?width-1:Math.min(width-1,Math.ceil(Math.max(from[0],to[0])+size+1));
    const maxY=full?height-1:Math.min(height-1,Math.ceil(Math.max(from[1],to[1])+size+1));
    if(maxX<minX||maxY<minY)return;
    if(!strokeDirtyRect)strokeDirtyRect={minX,minY,maxX,maxY};
    else{strokeDirtyRect.minX=Math.min(strokeDirtyRect.minX,minX);strokeDirtyRect.minY=Math.min(strokeDirtyRect.minY,minY);strokeDirtyRect.maxX=Math.max(strokeDirtyRect.maxX,maxX);strokeDirtyRect.maxY=Math.max(strokeDirtyRect.maxY,maxY);}
    const uniform=new Float32Array([
        pen.color[0],pen.color[1],pen.color[2],1,
        from[0]+.5,from[1]+.5,to[0]+.5,to[1]+.5,minX,minY,
        size,pen.alpha,width,height,
        ...(pu.const0||[0,0]),mousePos[0],mousePos[1],elapsedTime(),0,...(pu.color0||[0,0,0,1]),...(pu.color1||[1,1,1,1]),...(pu.color2||[1,0,0,1]),...(pu.color3||[0,1,0,1]),...(pu.color4||[0,0,1,1]),pu.float0??0,pu.float1??0,pu.float2??0,step,Math.random()
    ]);
    if(!dispatchPen.uniformBuffer)dispatchPen.uniformBuffer=gpu.device.createBuffer({size:256,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
    const uniformBuffer=dispatchPen.uniformBuffer;
    gpu.device.queue.writeBuffer(uniformBuffer,0,uniform);
    const enc=gpu.device.createCommandEncoder();
    enc.copyTextureToTexture({texture:layer.texture},{texture:layer.backTexture},{width,height});
    enc.copyTextureToTexture({texture:strokeTextureA},{texture:strokeTextureB},{width,height});
    const pass=enc.beginComputePass();
    pass.setPipeline(pipeline);
    const bindGroup={group:gpu.device.createBindGroup({
            layout:pipeline.getBindGroupLayout(0),
            entries:[
                {binding:0,resource:{buffer:uniformBuffer}},
                {binding:1,resource:layer.texture.createView()},
                {binding:2,resource:layer.backTexture.createView()},
                {binding:3,resource:(finalTexture||layer.texture).createView()},
                {binding:4,resource:strokeTextureA.createView()},
                {binding:5,resource:strokeTextureB.createView()}
            ]
        })};
    pass.setBindGroup(0,bindGroup.group);
    pass.dispatchWorkgroups(Math.ceil((maxX-minX+1)/8),Math.ceil((maxY-minY+1)/8));
    pass.end();
    gpu.device.queue.submit([enc.finish()]);
    const tmp=layer.texture;layer.texture=layer.backTexture;layer.backTexture=tmp;
    const stmp=strokeTextureA;strokeTextureA=strokeTextureB;strokeTextureB=stmp;
    if(step===1&&script&&hasMarker(script,"iterate")&&!dispatchPen.iterateRunning){
        dispatchPen.iterateRunning=true;
        for(let cycle=0;cycle<3;cycle++){
            for(let s=512;s>=1;s>>=1)dispatchPen(layer,from,to,s);
        }
        dispatchPen.iterateRunning=false;
    }
}
function halfToFloat(h){
    const sign=(h>>15)&1,exp=(h>>10)&0x1f,frac=h&0x3ff;
    if(exp===0)return (sign?-1:1)*frac/1024*Math.pow(2,-14);
    if(exp===31)return frac?NaN:(sign?-Infinity:Infinity);
    return (sign?-1:1)*(1+frac/1024)*Math.pow(2,exp-15);
}
async function pickPixelColor(layer,pos){
    if(!layer||layer.type!=="draw")return;
    ensureLayerTextures(layer);
    ensureStrokeTextures();
    const buffer=gpu.device.createBuffer({size:256,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const enc=gpu.device.createCommandEncoder();
    enc.copyTextureToBuffer({texture:layer.texture,origin:[pos[0],pos[1],0]},{buffer,bytesPerRow:256,rowsPerImage:1},{width:1,height:1});
    gpu.device.queue.submit([enc.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const data=new Uint16Array(buffer.getMappedRange());
    const rgb=[halfToFloat(data[0]),halfToFloat(data[1]),halfToFloat(data[2])];
    const alpha=halfToFloat(data[3]);
    buffer.unmap();buffer.destroy();
    const alphaInput=document.getElementById("pen-alpha");
    const transparent=rgb[0]===0&&rgb[1]===0&&rgb[2]===0&&alpha===0;
    if(alphaInput)alphaInput.value=transparent?0:100;
    if(transparent&&scripts.some(script=>script.name==="消しゴム")){
        if(pen.function!=="消しゴム")penBeforeEraser=pen.function;
        pen.function="消しゴム";
        currentTool="pen";
        if(alphaInput)alphaInput.value=100;
        if(typeof renderPenTools==="function")renderPenTools();
    }else if(!transparent&&pen.function==="消しゴム"&&penBeforeEraser&&scripts.some(script=>script.name===penBeforeEraser)){
        pen.function=penBeforeEraser;
        penBeforeEraser=null;
        currentTool="pen";
        if(typeof renderPenTools==="function")renderPenTools();
    }
    if(typeof setColorFromRgb==="function")setColorFromRgb(rgb);
    return rgb;
}

async function pickFinalColor(pos){
    if(!finalTexture)return;
    const buffer=gpu.device.createBuffer({size:256,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const enc=gpu.device.createCommandEncoder();
    enc.copyTextureToBuffer({texture:finalTexture,origin:[pos[0],pos[1],0]},{buffer,bytesPerRow:256,rowsPerImage:1},{width:1,height:1});
    gpu.device.queue.submit([enc.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const data=new Uint16Array(buffer.getMappedRange());
    const rgb=[halfToFloat(data[0]),halfToFloat(data[1]),halfToFloat(data[2])];
    const alpha=halfToFloat(data[3]);
    buffer.unmap();buffer.destroy();
    const alphaInput=document.getElementById("pen-alpha");
    const transparent=rgb[0]===0&&rgb[1]===0&&rgb[2]===0&&alpha===0;
    if(alphaInput)alphaInput.value=transparent?0:100;
    if(typeof setColorFromRgb==="function")setColorFromRgb(rgb);
    return rgb;
}
