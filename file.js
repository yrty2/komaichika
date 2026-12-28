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
    if(!confirm("現在のプロジェクトを消して新規作成しますか？"))return;
    layers=[];
    project.name="無題";saveProjectInfo();
    createDrawLayer("通常レイヤー 1");
    if(!scripts.length){
        createScript("通常","fn penmain(color:vec4f,p:vec2f,dist:f32)->vec4f{\n    return blend(color,penColor);\n}\n","pen");
        createScript("消しゴム","fn penmain(color:vec4f,p:vec2f,dist:f32)->vec4f{\n    return vec4f(0);\n}\n","pen");
    }
    activeLayer=layers[0];
    compileAll();
    if(typeof renderLayers==="function")renderLayers();
    if(typeof renderCodeFiles==="function")renderCodeFiles();
    save();
}

async function exportPNG(){
    await GPURENDER();
    const link=document.createElement("a");
    link.download=(project.name||"無題")+".png";
    const c=document.createElement("canvas");c.width=width;c.height=height;
    const side=Math.min(canvas.width,canvas.height);
    c.getContext("2d").drawImage(canvas,(canvas.width-side)/2,(canvas.height-side)/2,side,side,0,0,width,height);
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

initialize();
