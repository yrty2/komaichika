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
@vertex fn main(@location(0) pos:vec2f)->VertexOutput{var res:VertexOutput;res.uv=pos;res.Position=vec4f(pos,0,1);return res;}
@fragment
fn fragmain(@location(0) uv:vec2f)->@location(0) vec4f{
    let q:vec2f=.5*uv*vec2f(1,-1)+.5;
    let bottom=textureSample(source0,splr,q);
    let top=textureSample(source1,splr,q);
    return vec4f(mix(bottom.rgb,top.rgb,top.a*u.layerAlpha),top.a+bottom.a*(1.0-top.a*u.layerAlpha));
}`;
const VIEW_WGSL=`
struct Uniforms{
  layerAlpha:f32,
  aspect:f32,
  width:f32,
  height:f32,
  zoom:f32,
  pad:f32,
  offset:vec2f
}
@group(0) @binding(0) var<uniform> u:Uniforms;
@group(0) @binding(1) var splr:sampler;
@group(0) @binding(2) var source0:texture_2d<f32>;
@group(0) @binding(3) var source1:texture_2d<f32>;
struct VertexOutput{@builtin(position) Position:vec4f,@location(0) uv:vec2f}
@vertex fn main(@location(0) pos:vec2f)->VertexOutput{var res:VertexOutput;res.uv=pos;res.Position=vec4f(pos,0,1);return res;}
@fragment
fn fragmain(@location(0) uv:vec2f)->@location(0) vec4f{
    var p:vec2f=uv;
    p.y*=-1;
    p.x*=u.aspect;
    p=p*exp(u.zoom)+u.offset*vec2f(1,-1);
    let q:vec2f=.5*p+.5;
    let bottom=textureSample(source0,splr,q);
    let top=textureSample(source1,splr,q);
    if(abs(p.x)>1 || abs(p.y)>1){return vec4f(vec3f(.35),1);}
    var col=vec4f(mix(bottom.rgb,top.rgb,top.a),top.a+bottom.a*(1.0-top.a));
    return col;
}`;