// ペン／ギークペンのコンピュートシェーダー生成とdispatch、スポイト
const pen={color:[0,0,0],down:false,size:0,alpha:1,function:null};
const penPrelude=`
struct PenUniforms{
  penColor:vec4f,
  penFrom:vec2f,penTo:vec2f,origin:vec2f,
  size:f32,alpha:f32,width:f32,height:f32,
  const0:vec2f,const1:vec2f,const2:vec2f,
  mouse:vec2f,time:f32
}
@group(0) @binding(0) var<uniform> u:PenUniforms;
@group(0) @binding(1) var paintIn:texture_2d<f32>;
@group(0) @binding(2) var paintOut:texture_storage_2d<rgba16float,write>;`;
function createGeekPenCode(code){
    code=code.replace(/\bconst([012])\b/g,"u.const$1")
             .replace(/\bpenColor\b/g,"vec4f(u.penColor.rgb,u.penColor.a*u.alpha)");
    return `
${penPrelude}
var<private> penColor:vec4f;
fn blend(p:vec4f,q:vec4f)->vec4f{
  return vec4f(mix(p.rgb,q.rgb,q.a),q.a+p.a*(1-q.a));
}
fn segmentDistance(p:vec2f,a:vec2f,b:vec2f)->f32{
  let ab=b-a;let t=clamp(dot(p-a,ab)/max(dot(ab,ab),0.0001),0.,1.);
  return distance(p,a+ab*t);
}
${code}`;
}
function createPenCode(code){
    return `
${penPrelude}
var<private> penColor:vec4f;
fn blend(p:vec4f,q:vec4f)->vec4f{
  return vec4f(mix(p.rgb,q.rgb,q.a),q.a+p.a*(1-q.a));
}
${code}
fn segmentDistance(p:vec2f,a:vec2f,b:vec2f)->f32{
  let ab=b-a;let t=clamp(dot(p-a,ab)/max(dot(ab,ab),0.0001),0.,1.);
  return distance(p,a+ab*t);
}
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id:vec3u){
  let xy=vec2i(id.xy)+vec2i(u.origin);
  if(xy.x<0||xy.y<0||xy.x>=i32(u.width)||xy.y>=i32(u.height)){return;}
  let old=textureLoad(paintIn,xy,0);
  let center=vec2f(xy)+.5;
  let dist=segmentDistance(center,u.penFrom,u.penTo);
  var out=old;
  if(dist<=u.size){
    penColor=vec4f(u.penColor.rgb,u.penColor.a*u.alpha);
    let p=vec2f(center.x/u.width*2-1,1-center.y/u.height*2);
    out=penmain(old,p,dist/max(u.size,.5));
  }
  textureStore(paintOut,xy,out);
}`;
}
function dispatchPen(layer,from,to){
    const pipeline=penPipelines.get(pen.function);
    if(!pipeline||!layer||layer.type!=="draw")return;
    ensureLayerTextures(layer);
    pen.alpha=parseInt(document.getElementById("pen-alpha").value)/100;
    const size=Math.max(pen.size,.5);
    const script=scripts.find(s=>s.name===pen.function);
    const full=script&&script.code.includes("@full");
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
        ...(layer.const0||[0,0]),...(layer.const1||[0,0]),...(layer.const2||[0,0]),mousePos[0],mousePos[1],performance.now()/1000,0
    ]);
    if(!dispatchPen.uniformBuffer)dispatchPen.uniformBuffer=gpu.device.createBuffer({size:256,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
    const uniformBuffer=dispatchPen.uniformBuffer;
    gpu.device.queue.writeBuffer(uniformBuffer,0,uniform);
    const enc=gpu.device.createCommandEncoder();
    enc.copyTextureToTexture({texture:layer.texture},{texture:layer.backTexture},{width,height});
    const pass=enc.beginComputePass();
    pass.setPipeline(pipeline);
    if(!dispatchPen.bindGroups)dispatchPen.bindGroups=new WeakMap();
    let byBack=dispatchPen.bindGroups.get(layer.texture);
    if(!byBack){byBack=new WeakMap();dispatchPen.bindGroups.set(layer.texture,byBack);}
    let bindGroup=byBack.get(layer.backTexture);
    if(!bindGroup||bindGroup.pipeline!==pipeline){
        bindGroup={pipeline,group:gpu.device.createBindGroup({
            layout:pipeline.getBindGroupLayout(0),
            entries:[
                {binding:0,resource:{buffer:uniformBuffer}},
                {binding:1,resource:layer.texture.createView()},
                {binding:2,resource:layer.backTexture.createView()}
            ]
        })};
        byBack.set(layer.backTexture,bindGroup);
    }
    pass.setBindGroup(0,bindGroup.group);
    pass.dispatchWorkgroups(Math.ceil((maxX-minX+1)/8),Math.ceil((maxY-minY+1)/8));
    pass.end();
    gpu.device.queue.submit([enc.finish()]);
    const tmp=layer.texture;layer.texture=layer.backTexture;layer.backTexture=tmp;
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
    const buffer=gpu.device.createBuffer({size:256,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const enc=gpu.device.createCommandEncoder();
    enc.copyTextureToBuffer({texture:layer.texture,origin:[pos[0],pos[1],0]},{buffer,bytesPerRow:256,rowsPerImage:1},{width:1,height:1});
    gpu.device.queue.submit([enc.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const data=new Uint16Array(buffer.getMappedRange());
    const rgb=[halfToFloat(data[0]),halfToFloat(data[1]),halfToFloat(data[2])];
    buffer.unmap();buffer.destroy();
    if(typeof setColorFromRgb==="function")setColorFromRgb(rgb);
    return rgb;
}
