const DRAW_WGSL=`
struct Uniforms{
  layerAlpha:f32,
  aspect:f32,
  width:f32,
  height:f32,
  zoom:f32,
}
@group(0) @binding(0) var<uniform> u:Uniforms;
@group(0) @binding(1) var splr:sampler;
@group(0) @binding(2) var source0:texture_2d<f32>;
@group(0) @binding(3) var source1:texture_2d<f32>;
struct VertexOutput{@builtin(position) Position:vec4f,@location(0) uv:vec2f}
fn blend(p:vec4f,q:vec4f,a:f32)->vec4f{return vec4f(mix(p.rgb,q.rgb,q.a*a),q.a*a+p.a*(1-q.a*a));}
@vertex fn main(@location(0) pos:vec2f)->VertexOutput{var res:VertexOutput;res.uv=pos;res.Position=vec4f(pos,0,1);return res;}
@fragment
fn fragmain(@location(0) uv:vec2f)->@location(0) vec4f{
    let q:vec2f=.5*uv*vec2f(1,-1)+.5;
    let bottom=textureSample(source0,splr,q);
    let top=textureSample(source1,splr,q);
    return blend(bottom,top,u.layerAlpha);
}`;
const VIEW_WGSL=`
struct Uniforms{
  aspect:vec2f,
  zoom:f32,
  backgroundType:f32,
  offset:vec2f
}
@group(0) @binding(0) var<uniform> u:Uniforms;
@group(0) @binding(1) var splr:sampler;
@group(0) @binding(2) var source0:texture_2d<f32>;
struct VertexOutput{@builtin(position) Position:vec4f,@location(0) uv:vec2f}
@vertex fn main(@location(0) pos:vec2f)->VertexOutput{var res:VertexOutput;res.uv=pos;res.Position=vec4f(pos,0,1);return res;}
@fragment fn fragmain(@location(0) uv:vec2f)->@location(0) vec4f{
    var p:vec2f=uv;
    p.y*=-1;
    p.x*=u.aspect.x;
    p*=exp(u.zoom);
    p+=u.offset;
    p.y*=u.aspect.y;
    var col=textureSample(source0,splr,.5*p+.5);
    if(abs(p.x)>1 || abs(p.y)>1){return vec4f(vec3f(.35),1);}
    if(u.backgroundType>.5){
        let grid=vec2f(floor((p.x*u.aspect.y+1)*16),floor((p.y+1)*16));
        let checker=f32(i32(grid.x+grid.y)%2);
        let bg=mix(vec3f(1.),vec3f(.7),checker);
        col=vec4f(mix(bg,col.rgb,col.a),1.);
    }
    return col;
}`;
const LIBRARY_WGSL=`
fn segmentDistance(p:vec2f,a:vec2f,b:vec2f)->f32{
  let ab=b-a;let t=clamp(dot(p-a,ab)/max(dot(ab,ab),0.0001),0.,1.);
  return distance(p,a+ab*t);
}
fn blend(p:vec4f,q:vec4f,a:f32)->vec4f{
return vec4f(mix(p.rgb,q.rgb,q.a*a),q.a*a+p.a*(1-q.a*a));
}
fn perlinHash(p:vec2i,seed:i32)->vec2f{
  var h=u32(p.x*374761393+p.y*668265263+seed*1442695041);
  h=(h^(h>>13u))*1274126177u;
  h=h^(h>>16u);
  let angle=f32(h%6283u)/1000.;
  return vec2f(cos(angle),sin(angle));
}
fn perlin(p:vec2f,seed:i32)->f32{
  let i=floor(p);
  let f=p-i;
  let u=f*f*(3.-2.*f);
  let a=dot(perlinHash(vec2i(i),seed),f);
  let b=dot(perlinHash(vec2i(i)+vec2i(1,0),seed),f-vec2f(1,0));
  let c=dot(perlinHash(vec2i(i)+vec2i(0,1),seed),f-vec2f(0,1));
  let d=dot(perlinHash(vec2i(i)+vec2i(1,1),seed),f-vec2f(1,1));
  return mix(mix(a,b,u.x),mix(c,d,u.x),u.y)*1.41421356;
}
fn perlinf(p:vec2f,seed:i32,times:i32)->f32{
  var res:f32;
  var scalar:f32=1;
  for(var k:i32;k<times;k++){
    res+=perlin(p*scalar,seed)/scalar;
    scalar*=2;
  }
  return res*.5;
}
fn abs4(p:vec4f)->vec4f{
return vec4f(abs(p.x),abs(p.y),abs(p.z),abs(p.w));
}
fn max3(p:vec3f)->f32{
return max(p.x,max(p.y,p.z));
}
fn max4(p:vec4f)->f32{
return max(max(p.x,p.y),max(p.z,p.w));
}
`;


function createShaderCode(code){
    return `struct Uniforms{
  layerAlpha:f32,
  aspect:f32,
  width:f32,
  height:f32,
  zoom:f32,
  const0:vec2f,
  const1:vec2f,
  const2:vec2f,
  mouse:vec2f,
  time:f32,
  color0:vec4f,
  color1:vec4f,
  color2:vec4f,
  float0:f32,
  float1:f32,
  float2:f32,
  random:f32
}
@group(0) @binding(0) var<uniform> u:Uniforms;
@group(0) @binding(1) var splr:sampler;
@group(0) @binding(2) var source0:texture_2d<f32>;
@group(0) @binding(3) var source1:texture_2d<f32>;
struct VertexOutput{@builtin(position) Position:vec4f,@location(0) uv:vec2f}
fn getcolor(p:vec2f)->vec4f{return textureSample(source0,splr,.5*p+.5);}
fn getpaint(p:vec2f)->vec4f{return textureSample(source1,splr,.5*p+.5);}
fn getsource(source:texture_2d<f32>,p:vec2f)->vec4f{return textureSample(source,splr,.5*p+.5);}
${LIBRARY_WGSL}
@vertex fn main(@location(0) pos:vec2f)->VertexOutput{var res:VertexOutput;res.uv=pos;res.Position=vec4f(pos,0,1);return res;}
${code}`;
}
function geeker_replace(code){
  const res=code;
  return res;
}
function createPenCode(code,geek){
  const regulation=/(?:@[^\n]*\bgeekest\b|@G|^\s*G[FIf]*(?:\s|$))/m.test(code)?"geekest":/(?:@[^\n]*\bgeeker\b|@g)/.test(code)?"geeker":"default";
  const D=regulation!="default";
  let res="";
  code=code.replace(/^\s*(?:G[FIf]*|@[Gg][FIf]*|@(?:(?:iterate|flash|full|geeker|geekest|G|g|F|I|f)(?:\s*,\s*(?:iterate|flash|full|geeker|geekest|G|g|F|I|f))*|shortcut\([^)]*\)))\s*/gm,"");
  if(D){
  res+=`struct PenUniforms{
  C:vec4f,
  O:vec2f,D:vec2f,o:vec2f,
  s:f32,a:f32,W:f32,H:f32,
  CP:vec2f,
  m:vec2f,t:f32,
  c0:vec4f,c1:vec4f,c2:vec4f,color3:vec4f,color4:vec4f,
  f0:f32,f1:f32,f2:f32,step:f32,r:f32
}
@group(0) @binding(0) var<uniform> u:PenUniforms;
@group(0) @binding(1) var PI:texture_2d<f32>;
@group(0) @binding(2) var PO:texture_storage_2d<rgba16float,write>;
@group(0) @binding(3) var FT:texture_2d<f32>;
@group(0) @binding(4) var ST:texture_2d<f32>;
@group(0) @binding(5) var SO:texture_storage_2d<rgba16float,write>;`;
  }else{
  res+=`struct PenUniforms{
  penColor:vec4f,
  penFrom:vec2f,penTo:vec2f,origin:vec2f,
  size:f32,alpha:f32,width:f32,height:f32,
  CP:vec2f,
  mouse:vec2f,time:f32,
  color0:vec4f,color1:vec4f,color2:vec4f,color3:vec4f,color4:vec4f,
  float0:f32,float1:f32,float2:f32,step:f32,random:f32
}
@group(0) @binding(0) var<uniform> u:PenUniforms;
@group(0) @binding(1) var paintIn:texture_2d<f32>;
@group(0) @binding(2) var paintOut:texture_storage_2d<rgba16float,write>;
@group(0) @binding(3) var finalTexture:texture_2d<f32>;
@group(0) @binding(4) var strokeTexture:texture_2d<f32>;
@group(0) @binding(5) var strokeOut:texture_storage_2d<rgba16float,write>;
var<private> penColor:vec4f;
var<private> stroke:f32;`;
  }
  res+="\n"+LIBRARY_WGSL+"\n";
  if(regulation=="geekest"){
  res+=`
  fn load(tex:texture_2d<f32>,p:vec2i)->vec4f{
    return textureLoad(tex,p,0);
  }
  fn store(tex:texture_storage_2d<rgba16float,write>,p:vec2i,out:vec4f){
    textureStore(tex,p,out);
  }
  @compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id:vec3u){
  let C:vec4f=u.C;let D:vec2i=vec2i(u.D);let O:vec2i=vec2i(u.O);
  let p:vec2i=vec2i(id.xy)+vec2i(u.o);
  if(p.x<0||p.y<0||p.x>=i32(u.W)||p.y>=i32(u.H)){return;}
  ${code}}`;
  }else{
  res+=code;
  }
  if(!geek){
    res+=`
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id:vec3u){
  let xy=vec2i(id.xy)+vec2i(u.origin);
  if(xy.x<0||xy.y<0||xy.x>=i32(u.width)||xy.y>=i32(u.height)){return;}
  let old=textureLoad(paintIn,xy,0);
  let center=vec2f(xy)+.5;
  let dist=segmentDistance(center,u.penFrom,u.penTo);
  var out=old;
  stroke=textureLoad(strokeTexture,xy,0).r;
  if(dist<=u.size){
    let p=vec2f(center.x/u.width*2-1,1-center.y/u.height*2);
    out=penmain(old,p,dist/max(u.size,.5));
  }
  textureStore(paintOut,xy,out);
  var strokeMask=textureLoad(strokeTexture,xy,0);
  if(dist<=u.size){strokeMask=vec4f(1,0,0,1);}
  textureStore(strokeOut,xy,strokeMask);
}`;
  }
  return res;
}
function tokenizeWGSL(str){
  const pattern=/(\s+)|(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|(@[Gg][FIf]*(?![A-Za-z0-9_])|^[Gg][FIf]*(?![A-Za-z0-9_])|@(?:iterate|flash|full|geeker|geekest|G|g|F|I|f)(?:\s*,\s*(?:iterate|flash|full|geeker|geekest|G|g|F|I|f))*(?![A-Za-z0-9_])|@shortcut\([^)]*\))|(@\w+)|(\b(?:fn|function|return|var|let|const|if|else|for|while|struct|true|false|null|undefined|new|typeof|break|continue|switch|case|default)\b)|(\b(?:vec2f|vec3f|vec4f|vec2i|vec3i|vec4i|vec2u|vec3u|vec4u|vec2|vec3|vec4|f32|i32|u32|bool|texture_2d|texture_storage_2d|sampler|array|mat2x2f|mat3x3f|mat4x4f)\b)|(\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|\.\d+\b)|(\b[A-Za-z_]\w*(?=\s*\())|(\b[A-Za-z_]\w*\b)|(->|==|!=|<=|>=|&&|\|\||\+=|-=|\*=|\/=|%=|\+\+|--|<<|>>|[+\-*\/%<>=!&|^~?:])|([()\[\]{},.;])/gm;
  const types=["whitespace","comment","string","marker","attr","keyword","type","number","function","identifier","operator","punctuation"];
  const tokens=[];
  let m,last=0;
  while((m=pattern.exec(str))){
    if(m.index>last)tokens.push({type:"identifier",value:str.slice(last,m.index),index:last});
    const i=m.slice(1).findIndex(v=>v!==undefined);
    tokens.push({type:types[i],value:m[0],index:m.index});
    last=m.index+m[0].length;
  }
  if(last<str.length)tokens.push({type:"identifier",value:str.slice(last),index:last});
  return tokens;
}
