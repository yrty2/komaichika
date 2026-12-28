//任意曲率にチェンジ
const geometryConstant={
    infinity:5,
    pointInfinity(p){
        return vectormul(vectornormalize(p),this.infinity);
    },
    constantInfinity:()=>[Infinity,Infinity],
    infinHash:1145141919810n,
    rect(n){
        let res=[];
        for(let k=0; k<2**n; ++k){
            res.push(Array(n).fill(0));
            const D=k.toString(2).split("").map(x=>parseInt(x));
            for(let i=0; i<D.length; ++i){
                res[k][n-D.length+i]+=D[i];
            }
        }
        return res;
    }
};
const geometricMat2Functions={
    one(K){
        return new geometricMat2([1,0],[0,0],K);
    },
    const(p,K){
        const a=1/Math.sqrt(1+K*vectorsdot(p));
        return new geometricMat2([a,0],vectormul(p,a),K);
    },
    mobius(c,m){
        return c128.quot(vectorsum(c128.mul(m.p,c),m.q),vectorsum(vectormul(c128.mul(c128.conjugate(m.q),c),-m.curvature),c128.conjugate(m.p)));
    }
}
class geometricMat2{
    constructor(p,q,K){
        this.p=p;
        this.q=q;
        this.curvature=K;
    }
    create(p,q){
        return new geometricMat2(p,q,this.curvature);
    }
    get inverse(){
        return this.create(c128.conjugate(this.p),vectorneg(this.q));
    }
    get origin(){
        return c128.quot(this.q,c128.conjugate(this.p));
    }
    rotation(t){
		return this.create(c128.mul(this.p,c128.polar(1,t/2)),c128.mul(this.q,c128.polar(1,t/2)));
	}
	rotation2(t){
		return this.create(c128.mul(this.p,c128.polar(1,t/2)),c128.mul(this.q,c128.polar(1,-t/2)));
	}
    sum(a){
        return this.create(vectorsum(this.p,a.p),vectorsum(this.q,a.q));
    }
    sub(a){
        return this.create(vectorsub(this.p,a.p),vectorsub(this.q,a.q));
    }
    mul(a){
        return this.create(vectorsub(c128.mul(this.p,a.p),vectormul(c128.mul(this.q,c128.conjugate(a.q)),this.curvature)),vectorsum(c128.mul(this.p,a.q),c128.mul(this.q,c128.conjugate(a.p))));
    }
    prod(a){
        return this.create(vectormul(this.p,a),vectormul(this.q,a));
    }
}
class geometry{
    constructor(curvature,dim){
        this.tiling=[];
        this.curvature=curvature;
        this.dim=dim;
        this.radius=this.curvature==0?1:1/Math.sqrt(Math.abs(curvature));
    }
    Key(p,eps=1e4){
        if(this.curvature==1 && vectorlength(p)>=geometryConstant.infinity-1){
            return geometryConstant.infinHash;
        }
        return this.dim==3?Hash.Array3(this.curvature<0?geo.equidist(p):p,eps):Hash.Array2(this.curvature<0?geo.equidist(p):p,eps);
    }
    atan=(x)=>this.curvature>0?Math.atan(x):Math.atanh(x);
    tan=(x)=>this.curvature>0?Math.tan(x):Math.tanh(x);
    sin=(x)=>this.curvature>0?Math.sin(x):Math.sinh(x);
    asin=(x)=>this.curvature>0?Math.asin(x):Math.asinh(x);
    cos=(x)=>this.curvature>0?Math.cos(x):Math.cosh(x);
    acos=(x)=>this.curvature>0?Math.acos(x):Math.acosh(x);
    length=p=>this.apd(vectorlength(p));
    distance=(p,q)=>this.length(this.translate(p,vectorneg(q)));
    equidist=p=>vectormul(vectornormalize(p),this.apd(vectorlength(p)));
    unequidist=p=>vectormul(vectornormalize(p),this.pd(vectorlength(p)));
    translate(p,q){
        if(this.curvature==0)return vectorsum(p,q);
        if(Math.abs(p[0])==Infinity)return vectordiv(q,-vectorsdot(q));
        if(Math.abs(q[0])==Infinity){
            const v=c128.polar(1,this.args(p,q));
            return vectordiv(vectorsub(vectormul(v,2*vectordot(p,v)),p),-vectorsdot(p));
        }
        const qq=vectordot(q,q);const pq2=2*vectordot(p,q);const pp=vectordot(p,p);
        return vectormul(vectorsum(vectormul(p,1+this.curvature*qq),vectormul(q,1-this.curvature*(pp+pq2))),1/(1+this.curvature*(this.curvature*pp*qq-pq2)));
    }
    translateMatrix(p){
        //何かをp移動させるための行列
        if(this.curvature==0){
            if(this.dim==2){
                return [
                    [1,0,p[0]],
                    [0,1,p[1]],
                    [0,0,1]
                ];
            }
            if(this.dim==3){
                return [
                    [1,0,0,p[0]],
                    [0,1,0,p[1]],
                    [0,0,1,p[2]],
                    [0,0,0,1]];
            }
        }
        const pp=vectordot(p,p);
        const c=1/(1+this.curvature*pp);
        const qw=c*(1-this.curvature*pp);
        const u=vectormul(p,2*c);
        const K=this.curvature/(1+qw);
        if(this.dim==2){
            return [
                [1-K*u[0]*u[0],-K*u[0]*u[1],u[0]],
                [-K*u[1]*u[0],1-K*u[1]*u[1],u[1]],
                [-this.curvature*u[0],-this.curvature*u[1],qw]
            ];
        }
        if(this.dim==3){
            return [
                [1-K*u[0]*u[0],-K*u[0]*u[1],-K*u[0]*u[2],u[0]],
                [-K*u[1]*u[0],1-K*u[1]*u[1],-K*u[1]*u[2],u[1]],
                [-K*u[2]*u[0],-K*u[2]*u[1],1-K*u[2]*u[2],u[2]],
                [-this.curvature*u[0],-this.curvature*u[1],-this.curvature*u[2],qw]
            ]
        }
    }
    scale(p,s){
        if(this.curvature==0){
            return vectormul(p,s);
        }
        const t=vectorlength(p);
        return vectormul(p,this.pd(s*this.apd(t))/t);
    }
    pd=d=>this.curvature==0?d:this.radius*(this.curvature<0?Math.tanh(d/(2*this.radius)):Math.tan(d/(2*this.radius)));
    apd=d=>this.curvature==0?d:2*this.radius*(this.curvature<0?Math.atanh(d/this.radius):Math.atan(d/this.radius));
    midpoint(P){
        if(this.curvature==0){
            let p=Array(this.dim).fill(0);
            for(let k=0; k<P.length; ++k){
                p=vectorsum(p,P[k]);
            }
            return vectormul(p,1/P.length);
        }
        //Pのネイティブの和の正規化を射影
        let v=Array(this.dim+1).fill(0);
        for(const p of P){
            v=vectorsum(v,this.native(p));
        }
        if(this.curvature<0){
            v=vectormul(v,this.radius/Math.sqrt(-vectormot(v,v)));
        }else{
        v=vectormul(vectornormalize(v),this.radius);
        }
        return this.projected(v);
    }
    geodesic(p,q,d,twiced){
        if(this.curvature==0)return [p,q];
        const res=[p];
        if(!d){
            d=8;
        }
        const pq=this.translate(p,vectorneg(q));
        const t=vectorlength(pq);
        if(twiced){
            for(let k=d; k>=1; --k){
                res.push(this.translate(vectormul(pq,this.pd(k/d*this.apd(t))/t),q));
                res.push(this.translate(vectormul(pq,this.pd((k-1)/d*this.apd(t))/t),q));
            }
        }else{
            for(let k=d-1; k>=1; --k){
                res.push(this.translate(vectormul(pq,this.pd(k/d*this.apd(t))/t),q));
            }
        }
        res.push(q);
        return res;
    }
    dot(p,q){
        return this.curvature<0?-vectormot(p,q):vectordot(p,q);
    }
    normalize(p){
        return this.curvature<0?vectordiv(p,Math.sqrt(-vectormot(p,p))):vectornormalize(p);
    }
    geodesice(p,q,d){
        //偽等分！
        if(d==0)return [p];
        const res=[];
        if(this.curvature==0){
            const t=vectorsub(q,p);
            for(let k=d; k>=0; --k)res.push(vectorsum(p,vectormul(t,k/d)));
            return res;
        }
        const P=this.native(p);
        const Q=this.native(q);
        for(let k=d; k>=0; --k){
            const J=k/d;
            const X=vectorsum(vectormul(P,J),vectormul(Q,1-J));
            res.push(this.projected(vectormul(this.normalize(X),this.radius)));
        }
        return res;
    }
    refrection(p,q,c){
        if(!c)c=Array(this.dim).fill(0);
        const nec=vectorneg(c);
        const pc=this.translate(p,nec);
        const qc=this.translate(q,nec);
        const mirror=vectorsub(pc,vectormul(qc,2*vectordot(pc,qc)/vectordot(qc,qc)));
        return this.translate(this.translate(mirror,nec),this.scale(q,2));
    }
    refrectionGroup(P,q,m){
        if(!m){
            m=this.midpoint(P);
        }
        const res=[];
        for(const p of P)res.push(this.refrection(p,q,m));
        return res;
    }
    refrectionMesh(m,q,C){
        if(!C){C=m.center;}
        const res=[];//resは頂点群
        for(const v of m.vertex){res.push(this.refrection(v,q,C));}
        return this.createMesh(res);
    }
    refrectionCell(c,q){
        const res=[];//meshGroup
        for(const m of c.faces){res.push(this.refrectionMesh(m,q,c.center))};
        const C=this.createCell(res);
        C.ref=!c.ref;
        return C;
    }
    projected=p=>vectormul(p.slice(0,p.length-1),1/(1-Math.sign(this.curvature)*p[p.length-1]/this.radius));
    native(p){
        if(Math.abs(p[0])==Infinity){
            const res=Array(p.length+1).fill(0);
            res[res.length-1]=1;
            return res;
        }
        const pp=vectorsdot(p);
        let res=vectormul(p,2);
        res.push(pp-this.curvature);
        return vectordiv(res,(1+this.curvature*pp));
    }
    honeycombcurvature(p,q){
        const d=(p-2)*(q-2);
        if(d==4){
            return 0;
        }
        if(d>4){
            return -1;
        }
        return 1;
    }
    arg(p){
        return Math.atan2(p[1],p[0]);
    }
    generalizedHoneycomb(poly,level,limit){
        if(!level){level=3;}
        //有限コクセター群
        const base=poly;
        const old=new Map();
        old.set(0n,true);
        let stk=[base];
        let pdata=[base];
        const create=()=>{
            const newdata=[];
            for(const p of pdata){
                for(let k=0; k<p.gon; ++k){
                    const n=p.normal[k];
                    let safe=true;
                    let cent=this.refrection(p.center,n,p.center);
                    if(isNaN(cent[0])){
                        break;
                    }
                    const hash=this.Key(cent);
                    if(hash==geometryConstant.infinHash){
                        cent=geometryConstant.constantInfinity();
                    }
                    if(old.has(hash)){
                        safe=false;
                    }
                    if(safe){
                        old.set(hash,true);
                        newdata.push(this.createMeshCenterNormal(cent,this.refrectionGroup(p.vertex,n,p.center),this.refrectionGroup(p.normal,n,p.center)));
                    }
                }
            }
            stk.push(...newdata);
            pdata=newdata;
        }
        if(!limit){
            for(let k=0; k<level-1; ++k){
                create();
            }
        }else{
            while(stk.length<limit){
                const prev=stk.slice();
                create();
                if(stk.length==prev.length){
                    stk=prev;
                    break;
                }
            }
        }
        this.attachneighbor(stk);
        return stk;
    }
    generalizedHoneycomb3(poly,level){
        if(!level){level=3;}
        //有限コクセター群
        const base=poly;
        base.ref=false;
        const old=new Map();
        old.set(0n,true);
        let stk=[base];
        let pd=stk.slice();
        const create=()=>{
            const newdata=[];
            for(const p of pd){
                for(let k=0; k<p.faces.length;++k){
                    const c=this.refrectionCell(p,p.faces[k].center);
                    const val=this.Key(c.center);
                    if(!old.has(val)){
                        old.set(val,true);
                        newdata.push(c);
                    }
                }
            }
            stk.push(...newdata);
            pd=newdata;
        }
        for(let k=0; k<level-1; ++k){
            create();
        }
        this.attachneighbor(stk);
        /*for(const s of stk){
            if(s.ref){
                const hold=[];
                for(let k=0; k<s.normal.length; ++k){
                    hold.push(s.neigh[s.normal.length-k-1]);
                }
                s.neigh=hold.slice();
            }
        }*/
        return stk;
    }
    apeirohedra(p,q){
        const sphere=new geometry(0,2);
        const poly=sphere.honeycomb(p,q,2);
        let m=[];
        for(const p of poly){
            let V=[];
            for(const v of p.vertex){
                V.push(vectormul(vectorsum(geometries2D.spherical.native(vectormul(v,1)),[0,0,1]),.5));
            }
            m.push(this.createMesh(V));
        }
        return this.createCell(m);
    }
    attachNoiseInfo(map){
        for(const m of map){
            m.noiseInfo=[m.center,m.vertex.slice()];
        }
    }
    honeycomb(p,q,level,limit){
        this.curvature=this.honeycombcurvature(p,q);
        if(!level){
            level=3;
        }
        //{p,q}
        let R=1;
        if(this.curvature!=0){
            const tan=Math.tan(Math.PI/p)*Math.tan(Math.PI/q);
            R=Math.sqrt(Math.abs(tan-1)/(tan+1));
        }
        const vert=[];
        const segm=[];
        const norm=[];
        for(let k=0; k<p; ++k){
            vert.push(c128.poler(R,2*Math.PI*k/p));
            norm.push(this.midpoint([c128.poler(R,2*Math.PI*k/p),c128.poler(R,2*Math.PI*(k+1)/p)]));
            segm.push([k,(k+1)%p]);
        }
        //鏡映
        this.tiling=[p,q];
        return this.generalizedHoneycomb(this.createMeshCenterNormal([0,0],vert,norm),level,limit);
    }
    hcc3(p,q,r){
        //グラム行列の符号で判定
        const cp=Math.cos(Math.PI/p);
        const cq=Math.cos(Math.PI/q);
        const cr=Math.cos(Math.PI/r);
        const v=1-cp*cp-cq*cq-cr*cr+cp*cp*cr*cr;
        return Math.abs(v-0.001)<0.002?0:(v>0?1:-1);
    }
    hcc4(p,q,r,s){
        //グラム行列の符号で判定
        const cp=Math.cos(Math.PI/p);
        const cq=Math.cos(Math.PI/q);
        const cr=Math.cos(Math.PI/r);
        const cs=Math.cos(Math.PI/s);
        const v=1-cp*cp-cq*cq-cr*cr-cs*cs+cp*cp*cs*cs;
        return Math.abs(v-0.001)<0.002?0:(v>0?1:-1);
    }
    honeycomb3(p,q,r,level,limit){
        const curve=this.hcc3(p,q,r);
        this.curvature=curve;
        let R=1;
        if(this.curvature!=0){
            const a=Math.cos(Math.PI/p);
            const b=Math.cos(Math.PI/q);
            const c=Math.cos(Math.PI/r);
            let A=(1-b*b-c*c)*(1-a*a-b*b);
            if(Math.abs(A)<0.001){
                console.log("パラコンパクト");
                A=0;
            }else if(A<0){
                console.log("ノンコンパクト");
            }
            if(A<0 || r<3){
                console.log(`不可能な充填{${p},${q},${r}}`);
                return [];
            }
            let K=a*b*c/Math.sqrt(A);
            if(A==0){
                K=1000;
            }
            R=Math.sqrt(Math.abs((K-1)/(K+1)));
        }
        const base=this.polyhedra(p,q,R,curve);
        return this.generalizedHoneycomb3(base,level);
    }
    attachneighbor(map){
        const ed=new Map();
        for(let i=0; i<map.length; ++i){
            let t=map[i];
            t.index=i;
            for(let k=0;k<t.normal.length;k++){
                let key=this.Key(t.normal[k]);
                if(!ed.get(key)){
                    ed.set(key,[]);
                }
                //kはノーマルのインデックス
                ed.get(key).push([i,k]);
            }
        }
        ed.forEach((pair,key)=>{
            //2つ存在するなら
            if(pair.length==2){
                map[pair[0][0]].neigh[pair[0][1]]=pair[1][0];
                map[pair[1][0]].neigh[pair[1][1]]=pair[0][0];
            }
        });
    }
    clockPerm(map){
        for(const m of map){
            radialPerm(m.center,m.vertex.slice());
        }
    }
    truncate(map){
        const m=this.length(map[0].normal[0]);
        const r=this.length(map[0].vertex[0]);
        const t=Math.PI/(2*map[0].gon);
        const cost=Math.cos(t);
        let d;
        if(this.curvature==0){
            d=Math.sqrt((r-m)*(r-m)+Math.pow(Math.tan(t)*m,2));
        }else if(this.curvature>0){
            d=Math.acos(cost*Math.cos(r-m)/Math.sqrt(cost*cost+Math.pow(Math.sin(t)*Math.sin(m),2)));
        }else{
            d=Math.acosh(cost*Math.cosh(r-m)/Math.sqrt(cost*cost-Math.pow(Math.sin(t)*Math.sinh(m),2)));

        }
        return this.truncator(map,d);
    }
    rectify(map){return this.truncator(map,this.distance(map[0].normal[0],map[0].vertex[0]),true);}
    alternate(map){return this.alternator(map,2*this.distance(map[0].normal[0],map[0].vertex[0]));}
    truncator(map,depth,rect){
        let res=[];
        let tri=[];
        let tr=[];
        for(const t of map){
            tr.push(...this.trunc(t,depth,rect));
        }
        for(const t of tr){
            if(t.truncated){
                tri.push(t);
            }else{
                res.push(t);
            }
        }
        this.attachneighbor(tri);
        res.push(...this.multimelt(tri));
        this.attachneighbor(res);
        return res;
    }
    alternator(map,depth){
        let res=[];
        let tri=[];
        let tr=[];
        for(const t of map){
            tr.push(...this.altrunc(t,depth));
        }
        for(const t of tr){
            if(t.truncated){
                tri.push(t);
            }else{
                res.push(t);
            }
        }
        this.attachneighbor(tri);
        res.push(...this.multimelt(tri));
        this.attachneighbor(res);
        return res;
    }
    bitruncate(map,q2=2*this.tiling[1]){
        const visited=new Map();
        const res=[];
        const theta=Math.PI/q2;
        const tant=Math.tan(theta);
        const revcost=1/Math.cos(theta);
        const sint=tant/revcost;
        const sin=Math.sin(Math.PI/2-theta);
        for(const m of map){
            const md=this.distance(m.vertex[0],m.normal[0]);
            const radius=this.curvature==0?md/sin:this.pd(this.atan(this.tan(md)*revcost));
            const radac=this.curvature==0?sint*radius:this.atan(this.sin(md)*tant);
            const key1=this.Key(m.center);
            if(!visited.has(key1)){
                visited.set(key1,true);
                res.push(this.unipolygon(this.pd(this.distance(m.center,m.normal[0])-radac),m.gon,m.center,this.args(m.center,m.vertex[0])+Math.PI/m.gon));
            }
            for(let k=0; k<m.gon; ++k){
                let center=m.vertex[k];
                const key=this.Key(center);
                if(!visited.has(key)){
                    visited.set(key,true);
                    const argv=this.args(center,m.normal[k])+Math.PI/(q2);
                    //補完多角形を作る場所
                    res.push(this.unipolygon(radius,q2,center,argv));
                }
            }
        }
        this.attachneighbor(res);
        return res;
    }
    culling(map,eps){
        //heavy
        const ignore=new Map();
        let res=[];
        for(let k=0; k<map.length; ++k){
            if(!ignore.has(k))res.push(map[k]);
            for(const m of map){
                if(this.distance(m.center,map[k].center)<eps && map[k].index!=m.index){
                    ignore.set(m.index,true);
                }
            }
        }
        this.attachneighbor(res);
        return res;
    }
    args(p,q){
        if(Math.abs(p)==Infinity){
            return -this.arg(q);
        }
        if(Math.abs(q)==Infinity){
            return this.arg(p);
        }
        return this.arg(this.translate(q,vectorneg(p)));
    }
    poler(radius,theta){
        return [radius*Math.cos(theta),radius*Math.sin(theta)];
    }
    unipolygon(radius,gon,center,offset){
        const vert=[];
        for(let i=0; i<gon; ++i){
            vert.push(this.translate(this.poler(radius,2*i*Math.PI/gon+offset),center));
        }
        return this.createMeshCenter(center,vert);
    }
    direction(p,q){
        return vectornormalize(this.translate(p,vectorneg(q)));
    }
    createMesh(vert){
        return this.createMeshCenter(this.midpoint(vert),vert);
    }
    createMeshNI(vert,ni){
        if(!ni){return this.createMesh(vert);}
        const p=this.createMeshCenter(this.midpoint(vert),vert);
        p.noiseInfo=ni.slice();
        return p;
    }
    createMeshCenter(center,vert){
        let normal=new Array(vert.length);
        for(let k=0; k<normal.length; ++k){
            normal[k]=this.midpoint([vert[k],vert[(k+1)%normal.length]]);
        }
        return this.createMeshCenterNormal(center,vert,normal);
    }
    createMeshCenterNormal(center,vert,normal){
        const d={
            center:center,
            vertex:vert.slice(),
            normal:normal,
            neigh:new Array(vert.length).fill(-1),
            gon:vert.length,
            index:-1,
            truncated:false,
            pathed:false
        }
        return d;
    }
    trunc(t,depth,rect){
        let res=[];
        let vertex=[];
        for(let k=0; k<t.gon; k++){
            let v0=this.translate(vectormul(this.direction(t.vertex[(t.gon+k-1)%t.gon],t.vertex[k]),this.pd(depth)),t.vertex[k]);
            let v1=t.vertex[k];
            let v2=this.translate(vectormul(this.direction(t.vertex[(t.gon+k+1)%t.gon],t.vertex[k]),this.pd(depth)),t.vertex[k]);
            vertex.push(v0);
            //vertex+=v1;
            vertex.push(v2);
            let tI=this.createMesh([v0,v1,v2]);
            tI.oldcenter=t.center;
            tI.truncated=true;
            res.push(tI);
        }
        if(rect){
            const vs=[];
            for(let k=0; k<vertex.length; k+=2){
                vs.push(vertex[k]);
            }
            res.push(this.createMeshCenter(t.center,vs));
        }else{
            res.push(this.createMeshCenter(t.center,vertex));
        }
        return res;
    }
    altrunc(t,depth){
        let res=[];
        let vertex=[];
        for(let k=0; k<t.gon; k+=2){
            let v0=this.translate(vectormul(this.direction(t.vertex[(t.gon+k-1)%t.gon],t.vertex[k]),this.pd(depth)),t.vertex[k]);
            let v1=t.vertex[k];
            let v2=this.translate(vectormul(this.direction(t.vertex[(t.gon+k+1)%t.gon],t.vertex[k]),this.pd(depth)),t.vertex[k]);
            vertex.push(v0);
            //vertex+=v1;
            vertex.push(v2);
            let tI=this.createMesh([v0,v1,v2]);
            tI.truncated=true;
            res.push(tI);
        }
        res.push(this.createMeshCenter(t.center,vertex));
        return res;
    }
    multimelt(map){
        let res=[];
        let groups=[];//arrayarray
        for(const m of map){
            if(!m.pathed){
                m.pathed=true;
                let group=[m];
                let now=[m];
                let ne=[];
                //幅優先探索
                while(true){
                    ne=[];
                    for(const n of now){
                        for(const nn of n.neigh){
                            if(nn!=-1){
                                //近傍インデックスnn
                            if(!map[nn].pathed){
                                map[nn].pathed=true;
                                ne.push(map[nn]);
                            }
                            }
                        }
                    }
                    now=ne;
                    if(now.length==0){
                        break;
                    }
                    group.push(...ne);
                }
                groups.push(group);
            }
        }
        for(const g of groups){
            res.push(this.constructPolygon(g));
        }
        this.attachneighbor(res);
        return res;
    }
    constructPolygon(map){
        let dupl=[];
        let vert=[];
        let table=new Map();
        for(let k=0; k<map.length; ++k){
            for(let i=0; i<map[k].gon; ++i){
                const key=this.Key(map[k].vertex[i]);
                if(!table.has(key)){
                    table.set(key,vert.length);
                    vert.push(map[k].vertex[i]);
                    dupl.push(1);
                }else{
                    dupl[table.get(key)]++;
                }
            }
        }
        //重複配列を生成。ただ一つ、重複が3以上の頂点が存在する。
        const cind=dupl.findIndex(e=>e>2);
        if(cind!=-1){
            const center=vert[cind];
            vert=deleteIndex(vert,cind);
            this.radialPerm(center,vert);
            return this.createMeshCenter(center,vert);
        }
        return this.createMesh(vert);
    }
    radialPerm(center,vertex){
        let rad=[];
        function perm(i,j){
            const hold=vertex[i];
            const hr=rad[i];
            vertex[i]=vertex[j];
            vertex[j]=hold;
            rad[i]=rad[j];
            rad[j]=hr;
        }
        for(const v of vertex){
            rad.push(this.arg(this.translate(v,vectorneg(center))));
        }
        for(let k=0; k<rad.length-1; ++k){
            if(k>=0 && rad[k]>rad[k+1]){
                perm(k,k+1);
                k-=2;
            }
        }
    }
    melter(poly){
        let vertex=[];
        let dupl=[];
        for(const t of poly){
            for(const pos of t.vertex){
                //O(n^2)
                let index=vertex.findIndex(e=>geo2.distance(e,pos)<0.001);
                if(index==-1){
                    vertex+=pos;
                    dupl+=0;
                }else{
                    dupl[index]++;
                }
            }
        }
        for(let k=0; k<vertex.length; ++k){
            if(dupl[k]>2){
                vertex=deleteIndex(vertex,k);
            }
        }
        return new Tile(vertex);
    }
    polyhedra(p,q,scale=1,curve=0){
        const geo=new geometry(curve,3);
        let res;
        const K=this.honeycombcurvature(p,q);
        if(K==0){
            return this.apeirohedra(p,q,scale);
        }
        if(K==1){
            const sphere=new geometry(1,2);
            const poly=sphere.honeycomb(p,q,20);//while ending
            //点をネイティブに変換するだけ
            const meshs=[];
            for(const p of poly){
                const vert=[];
                for(let k=0;k<p.vertex.length;++k){
                    vert.push(vectormul(sphere.native(p.vertex[k]),scale));
                }
                meshs.push(geo.createMesh(vert));
            }
            res=geo.createCell(meshs);
            res.center=[0,0,0];
        }
        return res;
    }
    meshellation(map,f){
        const res=[];
        for(const m of map){
            if(m.gon==3){
                res.push(...this.trissel(m,f))
            }else if(m.gon==4){
                res.push(...this.tetrassel(m,f));
            }else{
                res.push(m);
            }
        }
        return res;
    }
    trissel(m,f){
        const res=[];
        let vert=[this.geodesice(m.vertex[0],m.vertex[1],f),this.geodesice(m.vertex[0],m.vertex[2],f)];
            let layer=[];
            for(let k=0; k<=f; ++k){
                layer.push(this.geodesice(vert[0][k],vert[1][k],k));
            }
            for(let k=0; k<f; ++k){
                for(let i=0;i<layer[k].length;++i){
                    res.push(this.createMesh([layer[k][i],layer[k+1][i],layer[k+1][i+1]]));
                }
            }
            for(let k=1; k<f; ++k){
                for(let i=0;i<layer[k].length-1;++i){
                    res.push(this.createMesh([layer[k][i],layer[k+1][i+1],layer[k][i+1]]));
                }
            }
        return res;
    }
    tetrassel(m,f){
        const res=[];
        let vert=[this.geodesice(m.vertex[2],m.vertex[3],f),this.geodesice(m.vertex[1],m.vertex[0],f)];
            let layer=[];
            for(let k=0; k<=f; ++k)layer.push(this.geodesice(vert[0][k],vert[1][k],f));
            for(let k=0; k<f; ++k)for(let i=0;i<f;++i)res.push(this.createMeshNI([layer[k][i],layer[k][i+1],layer[k+1][i+1],layer[k+1][i]],m.noiseInfo));
        return res;
    }
    trissellation(map,f){
        const res=[];
        for(const m of map){
            //3角分割
            let vert=[this.geodesice(m.vertex[0],m.vertex[1],f),this.geodesice(m.vertex[0],m.vertex[2],f)];
            let layer=[];
            for(let k=0; k<=f; ++k){
                layer.push(this.geodesice(vert[0][k],vert[1][k],k));
            }
            for(let k=0; k<f; ++k){
                for(let i=0;i<layer[k].length;++i){
                    res.push(this.createMesh([layer[k][i],layer[k+1][i],layer[k+1][i+1]]));
                }
            }
            for(let k=1; k<f; ++k){
                for(let i=0;i<layer[k].length-1;++i){
                    res.push(this.createMesh([layer[k][i],layer[k+1][i+1],layer[k][i+1]]));
                }
            }
        }
        this.attachneighbor(res);
        return res;
    }
    tetrassellation(map,f){
        const res=[];
        for(const m of map){
            let vert=[this.geodesice(m.vertex[2],m.vertex[3],f),this.geodesice(m.vertex[1],m.vertex[0],f)];
            let layer=[];
            for(let k=0; k<=f; ++k)layer.push(this.geodesice(vert[0][k],vert[1][k],f));
            for(let k=0; k<f; ++k)for(let i=0;i<f;++i)res.push(this.createMesh([layer[k][i],layer[k][i+1],layer[k+1][i+1],layer[k+1][i]]));
        }
        this.attachneighbor(res);
        return res;
    }
    dual(map){
        const res=[];
        const cent=new Map();
        const faces=new Map();
        for(const m of map){
            for(const v of m.vertex){
                //vを持つすべての面を得ればよい。
                const key=this.Key(v);
                if(!faces.has(key)){
                    faces.set(key,[]);
                }
                //indexを得て、その面の中点がresの頂点になる。
                faces.get(key).push(m.center);
                cent.set(key,v);
            }
        }
        for(const [key,m] of faces){
            if(m.length>2){
                const center=cent.get(key);
                this.radialPerm(center,m);
                res.push(this.createMeshCenter(center,m));
            }
        }
        this.attachneighbor(res);
        return res;
    }
    goldberg(map,f){
        return this.dual(this.trissellation(map,f));
    }
    createCell(meshGroups){
        const n=[];
        for(const m of meshGroups){
            n.push(m.center);
        }
        return {
            faces:meshGroups.slice(),
            normal:n,
            neigh:Array(meshGroups.length).fill(-1),
            center:this.midpoint(n),
            hedra:meshGroups.length
        }
    }
}
const Hash={
    Array2(p,r){
        return (BigInt(Math.round(p[0]*r))<<64n)^BigInt(Math.round(p[1]*r));
    },
    Array3(p,r){
        const q=p.map(v=>{
        const n=Math.round(v*r);
        return BigInt.asUintN(64, BigInt(n));
        });
        return (q[0] << 128n) |
           (q[1] << 64n) |
            q[2];
    },
    Array2other(p,seed){
        let h=(Math.imul(p[0],0x8da6b343)^Math.imul(p[1],0xd8163841)^(seed|0))>>>0;
        h^=h>>>16;
        h=Math.imul(h,0x7feb352d);
        h^=h>>>15;
        h=Math.imul(h,0x846ca68b);
        h^=h>>>16;
        return h>>>0;
    }
}
const geometries2D={
    spherical:new geometry(1,2),
    euclidean:new geometry(0,2),
    hyperbolic:new geometry(-1,2)
}
const geometricNoise={
    grad2(pos,seed){
        const v=16;
        const rand=Hash.Array2other(pos,seed);
        const val=parseInt(rand%v)/v;
        return c128.polar(1,2*Math.PI*val);
    },
    fade:t=>t*t*t*(t*(t*6-15)+10),
    vectorfade:v=>v.map(t=>t*t*t*(t*(t*6-15)+10)),
    euclideanNoise(pos,seed){
        const dim=pos.length;
        const D=vectorfloor(pos);
        const S=this.vectorfade(vectorsub(pos,D));
        const C=geometryConstant.rect(dim);
        const grid=C.map(x=>vectorsum(x,D));
        let noise=0;
        for(let k=0; k<2**dim; ++k){
            const grad=this.grad2(grid[k],seed);
            const p=vectorsub(pos,grid[k]);
            let weight=1;
            for(let j=0; j<dim; ++j){
                weight*=C[k][j]?S[j]:1-S[j];
            }
            noise+=vectordot(grad,p)*weight;
        }
        return noise;
    },
    uniformNoise:x=>x*.5+.5,
    fbm(pos,seed,n){
        let v=0;
        let A=1;
        for(let k=0; k<n; ++k){
            v+=this.euclideanNoise(vectormul(pos,A),seed)/A;
            A*=2;
        }
        return v/2;
    },
    spherefbm(pos,seed,n){
        let v=0;
        let A=1;
        for(let k=0; k<n; ++k){
            v+=this.sphericalNoise(vectormul(pos,A),seed)/A;
            A*=2;
        }
        return v/2;
    },
    sphericalNoise(pos,seed,scale=1){
        return this.euclideanNoise(vectormul(geometries2D.spherical.native(pos),scale),seed);
    },
    testNoise(mesh,seed){
        const grid=mesh.noiseInfo;
        const r=1;//vectordistance(grid[0],grid[1][0]);
        const pos=mesh.center;
        let noise=0;
        for(let k=0; k<grid[1].length; ++k){
            const v=grid[1][k];
            const grad=this.grad2(v,seed);
            const p=vectorsub(pos,v);
            const L=vectorlength(p);
            const t=Math.max(r*r-L*L,0);
            noise+=vectordot(grad,vectornormalize(p));
        }
        return noise;
    },
    testNoise2(m,seed){
        const pos=m.center;
        const grid=m.noiseInfo[1];
        const H=grid.map(x=>vectorsub(x,m.noiseInfo[0]));
        const S=this.vectorfade(vectorsub(pos,grid[0]));
        //const C=geometryConstant.rect(dim);
        let noise=0;
        for(let k=0; k<4; ++k){
            const grad=this.grad2(grid[k],seed);
            const p=vectorsub(pos,grid[k]);
            let weight=1;
            for(let j=0; j<2; ++j){
                //weight*=vectordot(H[k],S);//gridは菱形
            }
            noise+=vectordot(grad,p)*weight;
        }
        return noise;
    },
    hyperbolicMeshNoise(mesh,seed){
        const grid=mesh.noiseInfo;
        const r=1;//geometries2D.hyperbolic.distance(grid.center,grid.vertex[0]);
        const pos=mesh.center;
        let noise=0;
        for(let k=0; k<grid[1].length; ++k){
            const v=grid[1][k];
            const grad=this.grad2(v,seed);
            const p=geometries2D.hyperbolic.translate(pos,vectorneg(v));
            const L=geometries2D.hyperbolic.length(p);
            const t=Math.max(r*r-L*L,0);
            noise+=t*vectordot(grad,vectornormalize(p));
        }
        return noise;
    }
}
const vectorfloor=(v)=>v.map(x=>Math.floor(x));
const vectormod=(v,a)=>v.map(x=>x%a);
const vectormid=V=>vectormul(V.reduce((a,b)=>vectorsum(a,b),Array(V[0].length).fill(0)),1/V.length);
const vectormul=(v,a)=>v.map(x=>x*a);
const vectordiv=(v,a)=>v.map(x=>x/a);
const vectormulv=(u,v)=>u.map((x,k)=>x*v[k]);
const vectorneg=v=>v.map(x=>-x);
const vectorsum=(u,v)=>u.map((x,k)=>x+v[k]);
const vectorsdot=p=>p.reduce((a,b)=>a+b*b,0);
const vectorsub=(u,v)=>u.map((x,k)=>x-v[k]);
const vectorlength=a=>Math.sqrt(a.reduce((a,b)=>a+b*b,0));
const vectordot=(a,b)=>a.reduce((a,d,k)=>a+d*b[k],0);
const vectormot=(a,b)=>a.slice(0,a.length-1).reduce((c,d,k)=>c+d*b[k],0)-a[a.length-1]*b[b.length-1];
const vectornormalize=a=>vectorsdot(a)==0?Array(a.length).fill(0):vectordiv(a,vectorlength(a));
const vectordistance=(a,b)=>vectorlength(vectorsub(a,b));
const projection={
    //射影
    orthogonal(v){
        if(v && v[v.length-1]>0){
        return v.slice(0,v.length-1);
        }
    },
    multiOrthogonal(v){
        let res=v.slice();
        for(let k=0; k<v.length-2; ++k){
            res=this.orthogonal(res);
        }
        return res;
    },
    perspective(v,factor){
        if(!factor){
            factor=0;
        }
        if(v && v[v.length-1]+factor>0){
            return vectormul(v.slice(0,v.length-1),1.8/(factor+v[v.length-1]));
        }
    },
    persp(v){
        if(v.length==4){
            const p=vectormul(v.slice(0,3),10/(4-v[3]));
            return vectormul(p.slice(0,2),1.8/(2+p[2]));
            //return this.perspective(this.perspective(v,-1),1);
        }
        return this.multiPerspective(v,1);
    },
    multiPerspective(v,f){
        let res=v.slice();
        for(let k=0; k<v.length-2; ++k){
            res=this.perspective(res,f*k);
        }
        return res;
    },
    spherical(p,r){
        if(!r){
            r=1;
        }
        const len2=vectordot(p,p);
        const v=vectormul(p,2);
        v.push(len2-1);
        return vectormul(v,1/(len2+1));
    },
    stereographic(p,r){
        if(!r){
            r=1;
        }
        return vectormul(p.slice(0,p.length-1),1/(1-p[p.length-1]/r));
    },
    poincareDisk(hyp){
        return hyp;
    },
    klein(hyp){
        //ベルトラミ・クラインモデル
        const abs=c128.abs(hyp);
        return c128.prod(c128.prod(hyp,2),1/(1+abs*abs));
    },
    upperhalf(hyp){
        //上半平面
        const z=[hyp[1],-hyp[0]];   
        return c128.sum(c128.mul(c128.quot(c128.sum([1,0],z),c128.sub([1,0],z)),[0,-1]),[0,1]);
    },
    disk(hyp,f){
        //0でクライン、1でポアンカレ
        const abs=c32.abs(hyp)[0];
        return c32.prod(c32.prod(hyp,2),1/(1+f+abs*abs*(1-f)));
    }
}
function Cl(hyperbolic,imaginary){
    let V=Array(hyperbolic).fill(1);
    V.push(...Array(imaginary).fill(-1));
    //v is like [1,1,-1] [-1,-1,-1]
    const n=hyperbolic+imaginary;
    let cl=Array(n);
    for(let k=0; k<n; k++){
        cl[k]=k;
    }
    cl=maths.power(cl);
    //返すのは数式
    function Clmul(u,v){
        //u,v->[0,1,2] これは基底の積。最終的に昇順に。
        let a=[...u,...v];//[0,1,1,2],[1]^2は？
        let h=1;
        //入れ替えソート(符号反転が行われる。)
        while(true){
            let zyun=true;
            let hold=0;
            for(let k=0; k<a.length; ++k){
                if(hold<=a[k]){
                }else{
                    zyun=false;
                    break;
                }
                hold=a[k];
            }
            if(zyun){
                break;
            }
            //ここに処理
            for(let k=1; k<a.length; ++k){
                if(a[k-1]>a[k]){
                    const holder=a[k-1];
                    a[k-1]=a[k];
                    a[k]=holder;
                    h*=(-1);
                }
            }
        }
        //2乗項を探す。(場合によっては符号反転が行われる)
        for(let k=1; k<a.length; ++k){
            if(a[k-1]==a[k]){
                h*=V[a[k]];
                a=[...a.slice(0,k-1),...a.slice(k+1,a.ength)]
                k--;
            }
        }
        return [a,h];
    }
    const tapes=Array(cl.length).fill("");
    //冪集合の積
    let tape="return [";
    for(let i=0; i<cl.length; ++i){
    for(let j=0; j<cl.length; ++j){
        const a=Clmul(cl[i],cl[j]);
        const id=cl.findIndex(e=>e.join()==a[0].join());
        if(id!=-1){
            let hugou="+";
            if(a[1]==-1){
                hugou="-";
            }else if(tapes[id].length==0){
                hugou="";
            }
            tapes[id]+=`${hugou}p[${i}]*q[${j}]`;
        }else{
            console.warn("おい！おかしいぞ！");
        }
    }
    }
    for(let k=0; k<tapes.length; ++k){
        tape+=tapes[k];
        if(k+1<tapes.length){
            tape+=",";
        }
    }
    return tape+"]";
}
const q256={
    const(a,b,c,d){
        return [a,b,c,d];
    },
    mul(p,q){
        return [
            p[0]*q[0]-p[1]*q[1]-p[2]*q[2]-p[3]*q[3],
            p[0]*q[1]+p[1]*q[0]+p[2]*q[3]-p[3]*q[2],
            p[0]*q[2]+p[2]*q[0]+p[3]*q[1]-p[1]*q[3],
            p[0]*q[3]+p[3]*q[0]+p[1]*q[2]-p[2]*q[1]
        ]
    },
    conj(p){
        return [p[0],-p[1],-p[2],-p[3]];
    },
    camrot(v){
        const t=vectorlength(v);
        if(t==0){
            return [1,0,0,0];
        }
        return [Math.cos(t),-v[1]*Math.sin(t)/t,-v[0]*Math.sin(t)/t,0];
    },
    rotate(v,r){
        const q=this.mul(this.mul(r,[0,...v]),this.conj(r));
        return q.slice(1,4);
    }
}
const c128={
    const(a,b){
        return [a,b];
    },
    one:[1,0],
    real(a){
        return [a,0];
    },
    imag(a){
        return [0,a];
    },
    i:[0,1],
    zero:[0,0],
    neg(z){
        return [-z[0],-z[1]];
    },
    polar:(radius,theta)=>[radius*Math.cos(theta),radius*Math.sin(theta)],
    poler(radius,theta){
        return [radius*Math.cos(theta),radius*Math.sin(theta)];
    },
    prod(z,x){
        return [z[0]*x,z[1]*x];
    },
    exp(z){
        const r=Math.exp(z[0]);
        return [r*Math.cos(z[1]),r*Math.sin(z[1])];
    },
    mul(z,w){
        return [z[0]*w[0]-z[1]*w[1],z[0]*w[1]+z[1]*w[0]]
    },
    sum(z,w){
        return [z[0]+w[0],z[1]+w[1]];
    },
    sub(z,w){
        return [z[0]-w[0],z[1]-w[1]];
    },
    abs(z){
        return Math.sqrt(z[0]*z[0]+z[1]*z[1]);
    },
    normalize(z){
        return this.prod(z,1/Math.sqrt(z[0]*z[0]+z[1]*z[1]));
    },
    conjugate(z){
        return [z[0],-z[1]];
    },
    quot(z,w){
        if(w[1]==0){
            return [z[0]/w[0],z[1]/w[0]];
        }
        return this.prod(this.mul(z,this.conjugate(w)),1/(w[0]*w[0]+w[1]*w[1]));
    },
    arg(z){
        return Math.atan2(z[1],z[0]);
    },
    log(z){
        return [Math.log(z[0]*z[0]+z[1]*z[1])/2,Math.atan2(z[1],z[0])];
    },
    pow(z,w){
        if(w[1]==0){
            const theta=w[0]*Math.atan2(z[1],z[0]);
            const r=Math.pow(z[0]*z[0]+z[1]*z[1],w[0]/2);
            return [r*Math.cos(theta),r*Math.sin(theta)];
        }else{
            const theta=Math.atan2(z[1],z[0]);
            const lnr=Math.log(z[0]*z[0]+z[1]*z[1])/2;
            const r=Math.exp(w[0]*lnr-w[1]*theta);
            const phi=w[0]*theta+w[1]*lnr;
            return [r*Math.cos(phi),r*Math.sin(phi)];
        }
    }
}
//!for rendering
const GPUworkflow=[];
class WGPU{
    constructor(geometry,method){
        this.method=method;
        if(["instance","point","segment","fragment","mesh"].indexOf(this.method)==-1){
            console.warn(`methodはinstance,fragment,point,segment,meshのいずれかである必要があります。\n'${this.method}'が見つかりました。`);
            this.method="instance";
        }
        if(this.method=="instance" || this.method=="mesh"){
            this.webGPUtopology="triangle-list";
        }
        if(this.method=="fragment"){
            this.webGPUtopology="triangle-strip";
        }
        if(this.method=="point"){
            this.webGPUtopology="point-list";
        }
        if(this.method=="segment"){
            this.webGPUtopology="line-list";
        }
        this.magFilter="nearest";
        this.minFilter="nearest";
        this.wgsl="";
        this.inst=[];
        this.geometry=geometry;
        this.inst=new Float32Array(1);
        this.vertex=new Float32Array(1);
        if(this.method=="fragment"){
            this.bindvertex([-1,-1,-1,1,1,-1,1,1]);
        }
        this.index=new Uint16Array(1);
        this.webGPUprimitives={topology:this.webGPUtopology};
    }
    bindvertex(v){
        this.vertex=new Float32Array(v);
        if(this.device){
            this.verticesBuffer=this.device.createBuffer({size:4*Math.ceil(this.vertex.byteLength/4),usage:GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST});
        }
    }
    bindindex(u){
        this.index=new Uint16Array(u);
        if(this.device){
            this.indicesBuffer=this.device.createBuffer({
            size:4*Math.ceil(this.index.byteLength/4),usage:GPUBufferUsage.INDEX,mappedAtCreation:true});
            new Uint16Array(this.indicesBuffer.getMappedRange()).set(this.index);
            this.indicesBuffer.unmap();
        }
    }
    async initialize(canvas,vertexconfig,instanceconfig){
        canvas.width=window.innerWidth;
        canvas.height=window.innerHeight;
        await this.initializegeek(canvas,vertexconfig,instanceconfig);
    }
    async initializegeek(canvas,vertconfig,instanceconfig){
        this.canvas=canvas;
        this.background=[1,1,1];
        this.context=canvas.getContext('webgpu');
        this.adapter=await navigator.gpu.requestAdapter();
        this.device=await this.adapter.requestDevice();
        this.presentationFormat=navigator.gpu.getPreferredCanvasFormat();
        this.context.configure({
            device: this.device,
            format: this.presentationFormat,
            alphaMode: 'opaque'
        });
        this.depthTexture=this.device.createTexture({
            size: [this.canvas.width,this.canvas.height],
            format: 'depth24plus',
            usage: GPUTextureUsage.RENDER_ATTACHMENT,
        });
        //ランタイムで内容を変化させたい。
        this.pipeline=this.generatePipeline(this.wgsl,vertconfig,instanceconfig);
        this.verticesBuffer=this.device.createBuffer({size:4*Math.ceil(this.vertex.byteLength/4),usage:GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST});
        if(this.method=="instance" || this.method=="mesh"){
        this.indicesBuffer=this.device.createBuffer({
            size:4*Math.ceil(this.index.byteLength/4),
            usage: GPUBufferUsage.INDEX,
            mappedAtCreation: true,
        });
        new Uint16Array(this.indicesBuffer.getMappedRange()).set(this.index);
        this.indicesBuffer.unmap();
        if(this.method=="instance"){
        this.instanceBuffer=this.device.createBuffer({size:268435456/10,usage:GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST});
        }
        }
    }
    generatePipeline(wgsl,vertconfig,instanceconfig,layout=null,format=null){
        let bufferposition=0;
        let shaderLocations=0;
        const pipelinebuffers={vertex:{arrayStride:0,attributes:[]},instance:{arrayStride:0,stepMode:"instance",attributes:[]}}
        for(let k=0; k<vertconfig.length; ++k){
            pipelinebuffers.vertex.attributes.push({shaderLocation:shaderLocations,offset:bufferposition,format:vertconfig[k]});
            switch (vertconfig[k]){
                case "float32":
                    bufferposition+=4;
                    break;
                case "float32x2":
                    bufferposition+=8;
                    break;
                case "float32x3":
                    bufferposition+=12;
                    break;
                case "float32x4":
                    bufferposition+=16;
                    break;
            }
            shaderLocations++;
        }
        pipelinebuffers.vertex.arrayStride=bufferposition;
        bufferposition=0;
        if(this.method=="instance"){
        for(let k=0; k<instanceconfig.length; ++k){
            pipelinebuffers.instance.attributes.push({shaderLocation:shaderLocations,offset:bufferposition,format:instanceconfig[k]});
            switch (instanceconfig[k]){
                case "float32":
                    bufferposition+=4;
                    break;
                case "float32x2":
                    bufferposition+=8;
                    break;
                case "float32x3":
                    bufferposition+=12;
                    break;
                case "float32x4":
                    bufferposition+=16;
                    break;
            }
            shaderLocations++;
        }
        pipelinebuffers.instance.arrayStride=bufferposition;
        }
        let bufferstructure;
        if(this.method=="instance"){
            bufferstructure=[pipelinebuffers.vertex,pipelinebuffers.instance];
        }else{
            bufferstructure=[pipelinebuffers.vertex];
        }
        this.inststructurecount=pipelinebuffers.instance.arrayStride/4;
        this.vertstructurecount=pipelinebuffers.vertex.arrayStride/4;
        return this.device.createRenderPipeline({
            layout:layout?this.device.createPipelineLayout({bindGroupLayouts:[layout]}):'auto',
            vertex:{
                module:this.device.createShaderModule({code:wgsl}),
                entryPoint:'main',
                buffers:bufferstructure,
            },
            fragment:{
                module:this.device.createShaderModule({code:wgsl}),
                entryPoint:'fragmain',
                targets:[
                    {
                        format:format||this.presentationFormat,
                        blend:{
                            color:{
                                srcFactor:'one',
                                dstFactor:'one-minus-src-alpha'
                            },
                            alpha:{
                                srcFactor: 'one',
                                dstFactor: 'one-minus-src-alpha'
                            }
                        }
                    }
                ]
            },
            primitive:this.webGPUprimitives,
            depthStencil:{
                depthWriteEnabled:true,
                depthCompare:'less',
                format:'depth24plus',
            }
        });
    }
    //描画結果を保持するGPUTextureを返す。
    getGPUTexture(){
        const width=Math.max(1,this.canvas.width);
        const height=Math.max(1,this.canvas.height);
        if(!this.gpuTexture || this.gpuTexture.width!==width || this.gpuTexture.height!==height){
            if(this.gpuTexture)this.gpuTexture.destroy();
            this.gpuTexture=this.device.createTexture({
                size:[width,height],
                format:this.presentationFormat,
                usage:GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST,
            });
        }
        return this.gpuTexture;
    }
    getDepthTexture(width,height){
        if(!this.depthTextures)this.depthTextures=new Map();
        const key=width+"x"+height;
        if(!this.depthTextures.has(key)){
            this.depthTextures.set(key,this.device.createTexture({
                size:[width,height],format:'depth24plus',usage:GPUTextureUsage.RENDER_ATTACHMENT
            }));
        }
        return this.depthTextures.get(key);
    }
    setRenderTarget(texture){
        this.renderTarget=texture||null;
        return this.renderTarget;
    }
    setGPUTexture(index,texture){
        if(!this.inputTextures)this.inputTextures=[];
        this.inputTextures[index]=texture;
        if(this.device && !this.inputSampler){
            this.inputSampler=this.device.createSampler({
                magFilter:this.magFilter,
                minFilter:this.minFilter,
            });
        }
        return texture;
    }
    async loadPNGTexture(url){
        const response=await fetch(url);
        const blob=await response.blob();
        const bitmap=await createImageBitmap(blob);
        const texture=this.device.createTexture({
            size:[bitmap.width,bitmap.height],
            format:'rgba8unorm',
            usage:
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.RENDER_ATTACHMENT |
            GPUTextureUsage.COPY_DST
        });
        this.device.queue.copyExternalImageToTexture(
            {source:bitmap},
            {texture},
            [bitmap.width,bitmap.height]
        );
        bitmap.close();
        return texture;
    }
    //毎フレーム呼び出される。
    render(inst){
        const uniformBuffer=this.device.createBuffer({
            size:4*this.uniform.length,
            usage:GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
        });
        const p=new Float32Array(this.uniform);
        this.device.queue.writeBuffer(uniformBuffer,0,p.buffer,p.byteOffset,p.byteLength);
        let instp;
        if(this.method=="instance"){
            instp=new Float32Array(inst);
            this.device.queue.writeBuffer(this.instanceBuffer,0,instp);
        }
        this.device.queue.writeBuffer(this.verticesBuffer,0,this.vertex);
        const bindGroupEntries=[{binding:0,resource:{buffer:uniformBuffer}}];
        if(this.inputTextures && this.inputTextures.some(texture=>texture)){
            this.inputTextures.forEach((texture,index)=>{
                if(!texture)return;
                bindGroupEntries.push({
                    binding:index+2,
                    resource:texture.createView()
                });
            });
            bindGroupEntries.push({binding:1,resource:this.inputSampler});
        }
        const bindGroup=this.device.createBindGroup({
            layout: this.pipeline.getBindGroupLayout(0),
            entries: bindGroupEntries
        });
        const commandEncoder=this.device.createCommandEncoder();
        const currentTexture=this.context.getCurrentTexture();
        const targetTexture=this.renderTarget || (this.renderToGPUTexture ? this.getGPUTexture() : currentTexture);
        const renderPassDescriptor={
            colorAttachments: [
                {
                    view:targetTexture.createView(),
                    clearValue:{r:this.background[0],g:this.background[1],b:this.background[2],a:1},loadOp:'clear',storeOp:'store'
                }
            ],
            depthStencilAttachment:{view: this.getDepthTexture(targetTexture.width,targetTexture.height).createView(),depthClearValue: 1,depthLoadOp: 'clear',depthStoreOp: 'store'}
        };
        const passEncoder=commandEncoder.beginRenderPass(renderPassDescriptor);
        passEncoder.setPipeline(this.pipeline);
        passEncoder.setBindGroup(0, bindGroup);
        passEncoder.setVertexBuffer(0,this.verticesBuffer);
        if(this.method=="instance"){
            passEncoder.setIndexBuffer(this.indicesBuffer,"uint16");
            passEncoder.setVertexBuffer(1,this.instanceBuffer);
            passEncoder.drawIndexed(this.index.length,instp.length/this.inststructurecount);
        }
        if(this.method=="mesh"){
            passEncoder.setIndexBuffer(this.indicesBuffer,"uint16");
            passEncoder.drawIndexed(this.index.length);
        }
        if(this.method=="segment" || this.method=="fragment"){
            passEncoder.draw(this.vertex.length/this.vertstructurecount);
        }
        passEncoder.end();
        if(!this.renderTarget && this.renderToGPUTexture){
            commandEncoder.copyTextureToTexture(
                {texture:targetTexture},
                {texture:currentTexture},
                [targetTexture.width,targetTexture.height]
            );
        }
        this.device.queue.submit([commandEncoder.finish()]);
    }
    library(geometry){
        if(geometry.type[0]=="E"){
            if(geometry.dim==2){
            }
            if(geometry.dim==3){
            }
        }
    }
}
class easyKey{
    constructor(src){
        this.key={};
        src.addEventListener("keydown",e=>{
            this.key[e.code]=true;
        });
        src.addEventListener("keyup",e=>{
            this.key[e.code]=false;
        });
    }
    get wasdvector(){
        const v=[0,0];
        if(this.key.KeyW){
            v[1]++;
        }
        if(this.key.KeyA){
            v[0]--;
        }
        if(this.key.KeyS){
            v[1]--;
        }
        if(this.key.KeyD){
            v[0]++;
        }
        if(v[0]==0 && v[1]==0){
            return [0,0];
        }
        return vectornormalize(v);
    }
    get wasdssvector(){
        const v=[0,0,0];
        if(this.key.KeyW){
            v[2]++;
        }
        if(this.key.KeyA){
            v[0]--;
        }
        if(this.key.KeyS){
            v[2]--;
        }
        if(this.key.KeyD){
            v[0]++;
        }
        if(this.key.ShiftLeft){
            v[1]--;
        }
        if(this.key.Space){
            v[1]++;
        }
        if(v[0]==0 && v[1]==0 && v[2]==0){
            return [0,0,0];
        }
        return vectornormalize(v);
    }
    get wasdsseqvector(){
        const v=[0,0,0,0];
        if(this.key.KeyW){
            v[2]++;
        }
        if(this.key.KeyA){
            v[0]--;
        }
        if(this.key.KeyS){
            v[2]--;
        }
        if(this.key.KeyD){
            v[0]++;
        }
        if(this.key.KeyE){
            v[3]++;
        }
        if(this.key.KeyQ){
            v[3]--;
        }
        if(this.key.ShiftLeft){
            v[1]--;
        }
        if(this.key.Space){
            v[1]++;
        }
        if(v[0]==0 && v[1]==0 && v[2]==0 && v[3]==0){
            return [0,0,0,0];
        }
        return vectornormalize(v);
    }
}
class easyViz{
    constructor(canvas,geometry){
        this.canvas=canvas;
        this.camera=Array(geometry.dim).fill(0);
        this.ctx=canvas.getContext("2d");
        this.geo=geometry;
        this.scaler=Math.min(canvas.width,canvas.height)/2;
        this.clipRadius=1;
        this.perspectivefactor=0;
        this.lineQuality=8;
    }
    clip(p){
        const q=projection.persp(vectorsub(p,this.camera));
        if(q){
        const v=vectormul(q,this.scaler/this.clipRadius);
        return [v[0]+this.canvas.width/2,this.canvas.height/2-v[1]];
        }else{
            return [undefined,undefined];
        }
    }
    point(p,radius){
        if(!radius){
            radius=10;
        }
        const v=this.clip(p);
        this.ctx.beginPath();
        this.ctx.arc(v[0],v[1],radius,0,2*Math.PI);
        this.ctx.fill();
        this.ctx.beginPath();
    }
    line(p,q,onlypath){
        if(!onlypath){
        this.ctx.beginPath();
        }
        const path=this.geo.geodesic(p,q,this.lineQuality);
        for(const p of path){
            const cp=this.clip(p);
            this.ctx.lineTo(cp[0],cp[1]);
        }
        if(!onlypath){
        this.ctx.stroke();
        this.ctx.closePath();
        }
    }
    arcStroke(center,radius,d){
        if(!d){
            d=32;
        }
        let past;
        for(let k=0; k<=d; ++k){
            const n=this.geo.translate(c128.poler(this.geo.pd(radius),2*Math.PI*k/d),center);
            if(past){
                this.line(past,n);
            }
            past=n;
        }
    }
    get width(){
        return this.canvas.width;
    }
    get height(){
        return this.canvas.height;
    }
    clear(){
        this.ctx.clearRect(0,0,this.width,this.height);
    }
    strokeObject(poly){
        for(const s of poly.segment){
            this.line(poly.vertex[s[0]],poly.vertex[s[1]]);
        }
    }
    strokeStruct(str){
        for(const s of str){
            this.strokeObject(s);
        }
    }
    pastelcolor(){
        return `hsla(${math.rand(0,360)},75%,75%)`;
    }
    fillObject(poly,stared){
        this.polygon(poly.vertex,poly.segment,poly.color,stared);
    }
    polygon(vert,segm,color,stared){
        if(!color){
            color="#ffffff";
        }
        const bl=(this.geo.curvature>0) && this.geo.length(this.geo.midpoint(vert))>Math.PI*0.8;
        if(bl){
            stared=false;
        }
        this.ctx.fillStyle=color;
        this.ctx.beginPath();
        for(const s of segm){
            const path=this.geo.geodesic(vert[s[0^stared]],vert[s[1^stared]],8);
            for(const p of path){
                const cp=this.clip(p);
                this.ctx.lineTo(cp[0],cp[1]);
            }
        }
        if(bl){
            this.ctx.rect(0, 0, this.width, this.height);
            this.ctx.fill("evenodd");
        }else{
            this.ctx.fill();
        }
        this.ctx.closePath();
    }
    fillStruct(str,stared){
        for(const s of str){
            this.pastelcolor();
            this.fillObject(s,stared);
        }
    }
    paint(poly,color){
        poly.color=color;
    }
    pastelpaint(polylist){
        for(const poly of polylist){
            this.paint(poly,this.pastelcolor());
        }
    }
}