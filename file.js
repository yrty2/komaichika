// ファイル操作とプロジェクト操作
async function flipLayer(horizontal){
    if(!activeLayer||activeLayer.type!=="draw")return;
    pushHistory();
    await readbackLayerPixels(activeLayer);
    const src=new Uint16Array(activeLayer.pixels);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const sx=horizontal?width-1-x:x, sy=horizontal?y:height-1-y;
        activeLayer.pixels.set(src.subarray((sy*width+sx)*4,(sy*width+sx)*4+4),(y*width+x)*4);
    }
    activeLayer.texture=undefined;activeLayer.backTexture=undefined;
    save();
}
function newProject(){
    const w=prompt("横の解像度",width);
    if(w===null)return;
    const h=prompt("縦の解像度",height);
    if(h===null)return;
    const newWidth=Math.max(16,Math.min(4096,parseInt(w)||width));
    const newHeight=Math.max(16,Math.min(4096,parseInt(h)||height));
    if(!confirm("現在のプロジェクトを消して新規作成しますか？"))return;
    width=newWidth;height=newHeight;
    resizeGPUTextures();
    layers=[];
    project.name="無題";saveProjectInfo();
    createDrawLayer("通常レイヤー 1");
    activeLayer=layers[0];
    compileAll();
    if(typeof renderLayers==="function")renderLayers();
    if(typeof renderCodeFiles==="function")renderCodeFiles();
    save();
}

async function exportPNG(){
    await GPURENDER();
    const bytesPerRow=Math.ceil(width*8/256)*256;
    const buffer=gpu.device.createBuffer({size:bytesPerRow*height,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const enc=gpu.device.createCommandEncoder();
    enc.copyTextureToBuffer({texture:finalTexture},{buffer,bytesPerRow,rowsPerImage:height},{width,height});
    gpu.device.queue.submit([enc.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const half=new Uint16Array(buffer.getMappedRange());
    const imageData=new ImageData(width,height);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const si=y*(bytesPerRow/2)+x*4,di=(y*width+x)*4;
        for(let c=0;c<4;c++)imageData.data[di+c]=Math.max(0,Math.min(255,halfToFloat(half[si+c])*255));
    }
    buffer.unmap();buffer.destroy();
    const c=document.createElement("canvas");c.width=width;c.height=height;
    c.getContext("2d").putImageData(imageData,0,0);
    const link=document.createElement("a");
    link.download=(project.name||"無題")+".png";
    link.href=c.toDataURL("image/png");
    link.click();
}
async function loadImageFile(file){
    const bitmap=await createImageBitmap(file);
    const c=document.createElement("canvas");c.width=width;c.height=height;
    const ctx=c.getContext("2d");ctx.drawImage(bitmap,0,0,width,height);
    const data=ctx.getImageData(0,0,width,height).data;
    const layer=createDrawLayer(file.name.replace(/\.[^.]+$/,"")||"画像");
    for(let i=0;i<width*height*4;i++)layer.pixels[i]=floatToHalf(data[i]/255);
    activeLayer=layer;
    if(typeof renderLayers==="function")renderLayers();
    save();
}

async function exportProjectJSON(){
    const collect=async list=>{
        const out=[];
        for(const layer of list){
            if(layer.type==="draw")await readbackLayerPixels(layer);
            const copy={...layer};
            delete copy.texture;delete copy.backTexture;delete copy.thumbCanvas;delete copy.thumbContext;
            if(layer.pixels)copy.pixels=pixelsToBase64(layer.pixels);
            if(layer.children)copy.children=await collect(layer.children);
            out.push(copy);
        }
        return out;
    };
    const used=new Set();
    const findUsed=list=>list.forEach(l=>{if(l.source)used.add(l.source);if(l.children)findUsed(l.children);});
    findUsed(layers);
    const data={name:project.name,width,height,layers:await collect(layers),scripts:scripts.filter(s=>used.has(s.name))};
    const link=document.createElement("a");
    link.download=(project.name||"無題")+".json";
    link.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:"application/json"}));
    link.click();
    URL.revokeObjectURL(link.href);
}
async function loadProjectJSON(file){
    const data=JSON.parse(await file.text());
    if(!confirm("現在のプロジェクトを読み込んだ内容で置き換えますか？"))return;
    width=data.width||width;height=data.height||height;
    resizeGPUTextures();
    project.name=data.name||"無題";saveProjectInfo();
    layers=data.layers||[];
    const normalize=list=>list.forEach(l=>{
        l.texture=undefined;l.backTexture=undefined;
        if(typeof l.pixels==="string")l.pixels=base64ToPixels(l.pixels);
        l.const0=l.const0||[0,0];l.const1=l.const1||[0,0];l.const2=l.const2||[0,0];
        l.color0=l.color0||[0,0,0,1];l.color1=l.color1||[1,1,1,1];l.color2=l.color2||[1,0,0,1];
        l.float0=l.float0??0;l.float1=l.float1??0;l.float2=l.float2??0;
        if(l.children)normalize(l.children);
    });
    normalize(layers);
    for(const s of data.scripts||[]){
        if(!scripts.some(existing=>existing.name===s.name))scripts.push({...s,compiled:false});
    }
    activeLayer=layers[0]||null;
    await compileAll().catch(()=>{});
    if(typeof renderLayers==="function")renderLayers();
    if(typeof renderCodeFiles==="function")renderCodeFiles();
    if(typeof renderPenTools==="function")renderPenTools();
    save();
}

async function projectData(){
    const collect=async list=>{
        const out=[];
        for(const layer of list){
            if(layer.type==="draw")await readbackLayerPixels(layer);
            const copy={...layer};
            delete copy.texture;delete copy.backTexture;delete copy.thumbCanvas;delete copy.thumbContext;
            if(layer.pixels)copy.pixels=pixelsToBase64(layer.pixels);
            if(layer.children)copy.children=await collect(layer.children);
            out.push(copy);
        }
        return out;
    };
    const used=new Set();
    const findUsed=list=>list.forEach(l=>{if(l.source)used.add(l.source);if(l.children)findUsed(l.children);});
    findUsed(layers);
    await GPURENDER();
    const pc=document.createElement("canvas");pc.width=128;pc.height=128;
    const full=document.createElement("canvas");full.width=width;full.height=height;
    const bytesPerRow=Math.ceil(width*8/256)*256;
    const buffer=gpu.device.createBuffer({size:bytesPerRow*height,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const enc=gpu.device.createCommandEncoder();
    enc.copyTextureToBuffer({texture:finalTexture},{buffer,bytesPerRow,rowsPerImage:height},{width,height});
    gpu.device.queue.submit([enc.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const half=new Uint16Array(buffer.getMappedRange());
    const imageData=new ImageData(width,height);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        const si=y*(bytesPerRow/2)+x*4,di=(y*width+x)*4;
        for(let c=0;c<4;c++)imageData.data[di+c]=Math.max(0,Math.min(255,halfToFloat(half[si+c])*255));
    }
    buffer.unmap();buffer.destroy();
    full.getContext("2d").putImageData(imageData,0,0);
    pc.getContext("2d").drawImage(full,0,0,128,128);
    return {name:project.name,width,height,preview:pc.toDataURL("image/png"),layers:await collect(layers),scripts:scripts.filter(s=>used.has(s.name))};
}
async function saveProjectToBrowser(){
    const name=prompt("ブラウザ上に保存する名前",project.name||"無題");
    if(!name)return;
    const data=await projectData();
    const db=await openProjectDB();
    const keys=await new Promise((resolve,reject)=>{
        const req=db.transaction("project").objectStore("project").getAllKeys();
        req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    let saveName=name;
    for(let i=2;keys.includes("browser:"+saveName);i++)saveName=name+" ("+i+")";
    await new Promise((resolve,reject)=>{
        const tx=db.transaction("project","readwrite");
        tx.objectStore("project").put(data,"browser:"+saveName);
        tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
    });
    db.close();
}
async function loadProjectFromBrowser(){
    const db=await openProjectDB();
    const entries=await new Promise((resolve,reject)=>{
        const store=db.transaction("project").objectStore("project");
        const keysReq=store.getAllKeys();const valsReq=store.getAll();
        let keys,vals;
        keysReq.onsuccess=()=>{keys=keysReq.result;if(vals)resolve(keys.map((k,i)=>[k,vals[i]]));};
        valsReq.onsuccess=()=>{vals=valsReq.result;if(keys)resolve(keys.map((k,i)=>[k,vals[i]]));};
        keysReq.onerror=valsReq.onerror=()=>reject(keysReq.error||valsReq.error);
    });
    const projects=entries.filter(([k])=>typeof k==="string"&&k.startsWith("browser:")).map(([k,v])=>({name:k.slice(8),preview:v&&v.preview}));
    const names=projects.map(p=>p.name);
    db.close();
    const overlay=document.createElement("div");
    overlay.className="project-picker-overlay";
    const box=document.createElement("div");
    box.className="project-picker";
    box.innerHTML="<h3>ブラウザ上から読み込み</h3>";
    if(!names.length){
        const empty=document.createElement("p");
        empty.textContent="保存されたプロジェクトがないよ";
        box.appendChild(empty);
    }
    for(const name of names){
        const row=document.createElement("div");
        row.className="project-picker-row";
        const button=document.createElement("button");
        const proj=projects.find(p=>p.name===name);
        if(proj&&proj.preview){
            const img=document.createElement("img");
            img.src=proj.preview;img.className="project-picker-preview";
            button.appendChild(img);
        }
        button.appendChild(document.createTextNode(name));
        button.addEventListener("click",async()=>{
            overlay.remove();
            const db2=await openProjectDB();
            const data=await new Promise((resolve,reject)=>{
                const req=db2.transaction("project").objectStore("project").get("browser:"+name);
                req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
            });
            db2.close();
            if(data)await loadProjectData(data);
        });
        const del=document.createElement("button");
        del.textContent="削除";
        del.className="project-picker-delete";
        del.addEventListener("click",async()=>{
            if(!confirm(name+" をブラウザ上から削除しますか？"))return;
            const db3=await openProjectDB();
            await new Promise((resolve,reject)=>{
                const tx=db3.transaction("project","readwrite");
                tx.objectStore("project").delete("browser:"+name);
                tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
            });
            db3.close();
            row.remove();
        });
        row.appendChild(button);
        row.appendChild(del);
        box.appendChild(row);
    }
    const cancel=document.createElement("button");
    cancel.textContent="キャンセル";
    cancel.className="project-picker-cancel";
    cancel.addEventListener("click",()=>overlay.remove());
    box.appendChild(cancel);
    overlay.appendChild(box);
    overlay.addEventListener("click",e=>{if(e.target===overlay)overlay.remove();});
    document.body.appendChild(overlay);
}
async function loadProjectData(data){
    if(!confirm("現在のプロジェクトを読み込んだ内容で置き換えますか？"))return;
    width=data.width||width;height=data.height||height;
    resizeGPUTextures();
    project.name=data.name||"無題";saveProjectInfo();
    layers=data.layers||[];
    const normalize=list=>list.forEach(l=>{
        l.texture=undefined;l.backTexture=undefined;
        if(typeof l.pixels==="string")l.pixels=base64ToPixels(l.pixels);
        l.const0=l.const0||[0,0];l.const1=l.const1||[0,0];l.const2=l.const2||[0,0];
        l.color0=l.color0||[0,0,0,1];l.color1=l.color1||[1,1,1,1];l.color2=l.color2||[1,0,0,1];
        l.float0=l.float0??0;l.float1=l.float1??0;l.float2=l.float2??0;
        if(l.children)normalize(l.children);
    });
    normalize(layers);
    for(const s of data.scripts||[]){
        if(!scripts.some(existing=>existing.name===s.name))scripts.push({...s,compiled:false});
    }
    activeLayer=layers[0]||null;
    await compileAll().catch(()=>{});
    if(typeof renderLayers==="function")renderLayers();
    if(typeof renderCodeFiles==="function")renderCodeFiles();
    if(typeof renderPenTools==="function")renderPenTools();
    save();
}

initialize();
