// プロジェクト保存・読込（IndexedDB）
function openProjectDB(){
    return new Promise((resolve,reject)=>{
        const req=indexedDB.open("komaichika",1);
        req.onupgradeneeded=()=>req.result.createObjectStore("project");
        req.onsuccess=()=>resolve(req.result);
        req.onerror=()=>reject(req.error);
    });
}
function serializeLayers(list){
    return list.map(layer=>{
        const copy={...layer};
        delete copy.texture;delete copy.backTexture;
        delete copy.thumbCanvas;delete copy.thumbContext;
        if(layer.pixels)copy.pixels=layer.pixels.buffer.slice(layer.pixels.byteOffset,layer.pixels.byteOffset+layer.pixels.byteLength);
        if(layer.children)copy.children=serializeLayers(layer.children);
        return copy;
    });
}
let saveTimer=null;
let saveDisabled=false;
function save(){
    if(saveDisabled)return;
    clearTimeout(saveTimer);
    saveTimer=setTimeout(async()=>{
        try{
            const db=await openProjectDB();
            const savedProject={width,height,pen:{...pen},layers:serializeLayers(layers),scripts};
            await new Promise((resolve,reject)=>{
                const tx=db.transaction("project","readwrite");
                tx.objectStore("project").put(savedProject,"current");
                tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
            });
            db.close();
        }catch(e){console.warn("IndexedDBへ保存できませんでした",e);}
    },300);
}
async function load(){
    try{
        const db=await openProjectDB();
        const savedProject=await new Promise((resolve,reject)=>{
            const req=db.transaction("project").objectStore("project").get("current");
            req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
        });
        db.close();
        if(savedProject){
            width=savedProject.width||width;height=savedProject.height||height;
            layers=savedProject.layers||[];scripts=savedProject.scripts||[];
            const normalize=list=>list.forEach(l=>{
                l.texture=undefined;l.backTexture=undefined;
                if(l.pixels instanceof ArrayBuffer)l.pixels=new Uint16Array(l.pixels);
                l.const0=l.const0||[0,0];l.const1=l.const1||[0,0];l.const2=l.const2||[0,0];l.color0=l.color0||[0,0,0,1];l.color1=l.color1||[1,1,1,1];l.color2=l.color2||[1,0,0,1];l.float0=l.float0??0;l.float1=l.float1??0;l.float2=l.float2??0;
                if(l.children)normalize(l.children);
            });
            normalize(layers);
            for(const s of scripts)s.compiled=false;
            return;
        }
    }catch(e){console.warn("IndexedDBから読み込めませんでした",e);}
    if(localStorage[storageName+"status"]=="saved"){
        layers=JSON.parse(localStorage[storageName+"layers"]);
        scripts=JSON.parse(localStorage[storageName+"scripts"]);
        const normalize=list=>list.forEach(l=>{
            l.texture=undefined;l.backTexture=undefined;
            if(typeof l.pixels==="string")l.pixels=base64ToPixels(l.pixels);
            if(l.map){
                l.pixels=new Uint16Array(width*height*4);
                l.map.forEach((cell,k)=>{
                    const x=Math.floor(k/height),y=k%height,i=(y*width+x)*4;
                    const c=Array.isArray(cell.color)||ArrayBuffer.isView(cell.color)?cell.color:Object.values(cell.color);
                    l.pixels[i]=floatToHalf(c[0]);l.pixels[i+1]=floatToHalf(c[1]);l.pixels[i+2]=floatToHalf(c[2]);l.pixels[i+3]=floatToHalf(c[3]);
                });
                delete l.map;
            }
            l.const0=l.const0||[0,0];l.const1=l.const1||[0,0];l.const2=l.const2||[0,0];l.color0=l.color0||[0,0,0,1];l.color1=l.color1||[1,1,1,1];l.color2=l.color2||[1,0,0,1];l.float0=l.float0??0;l.float1=l.float1??0;l.float2=l.float2??0;
            if(l.children)normalize(l.children);
        });
        normalize(layers);
        for(const s of scripts)s.compiled=false;
    }
}
addEventListener('beforeunload',e=>{
    save();
});

// デバッグ用: セーブデータをすべて消して再読み込みする
async function clearAllSaveData(){
    saveDisabled=true;
    clearTimeout(saveTimer);
    for(const key of Object.keys(localStorage))if(key.startsWith("komaichika"))localStorage.removeItem(key);
    for(const key of Object.keys(sessionStorage))if(key.startsWith("komaichika"))sessionStorage.removeItem(key);
    await new Promise(resolve=>{
        const req=indexedDB.deleteDatabase("komaichika");
        req.onsuccess=req.onerror=req.onblocked=()=>resolve();
    });
    location.reload();
}
