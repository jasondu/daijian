// DAIJIAN | Aurum Nude. Original procedural sculpture, articulated rig and studio renderer.
// Millimetres, right handed coordinates (dorsum toward camera). No footage inputs.
#include <vector>
#include <array>
#include <cstdio>
#include <algorithm>
#include <cmath>
#include <cstring>
#include <cstdint>
#include <cstdlib>
#include <chrono>
using namespace std;
const float PI=3.14159265359f, tau=2*PI, deg=PI/180;
float sq(float v){return v*v;}
float sat(float v){return max(0.f,min(1.f,v));}
float rise(float a,float b,float x){float t=sat((x-a)/(b-a));return t*t*(3-2*t);}
float bell(float v){return expf(-v*v);}
float smin(float a,float b,float r){float k=max(r-fabsf(a-b),0.f);return min(a,b)-.25f*k*k/r;}
struct V {
 float x,y,z;
 V(float x=0,float y=0,float z=0):x(x),y(y),z(z){}
 V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
 V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
 V operator*(float f)const{return {x*f,y*f,z*f};}
 V operator*(V b)const{return {x*b.x,y*b.y,z*b.z};}
 V operator/(float f)const{return (*this)*(1/f);}
 V &operator+=(V b){return *this=*this+b;}
 V rx(float a)const{return {x,y*cosf(a)-z*sinf(a),z*cosf(a)+y*sinf(a)};}
 V ry(float a)const{return {x*cosf(a)+z*sinf(a),y,z*cosf(a)-x*sinf(a)};}
 V rz(float a)const{return {x*cosf(a)-y*sinf(a),x*sinf(a)+y*cosf(a),z};}
};
const V X(1,0,0),Y(0,1,0),Z(0,0,1),one(1,1,1);
template<class T>T mix(T a,T b,float f){return a+(b-a)*f;}
float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
float len(V p){return sqrtf(dot(p,p));}
V unit(V p){return p/sqrtf(max(dot(p,p),1e-14f));}
struct Frame {
 V o,x=X,y=Y,z=Z;
 V d(V p)const{return x*p.x+y*p.y+z*p.z;}
 V p(V v)const{return o+d(v);}
 Frame rx(float a)const{return {o,x,y*cosf(a)+z*sinf(a),z*cosf(a)-y*sinf(a)};}
 Frame ry(float a)const{return {o,x*cosf(a)-z*sinf(a),y,x*sinf(a)+z*cosf(a)};}
 Frame rz(float a)const{return {o,x*cosf(a)+y*sinf(a),y*cosf(a)-x*sinf(a),z};}
 Frame off(V u)const{return {p(u),x,y,z};}
};
template<class T>T spline(T a,T b,T c,T d,float t){
 return b+((c-a)+((a*2-b*5+c*4-d)+(b*3-c*3+d-a)*t)*t)*(.5f*t);
}
template<size_t K>float curve(const float(&f)[K][2],float t){
 int j=0;while(j<(int)K-2&&t>f[j+1][0])j++;
 return spline(f[max(0,j-1)][1],f[j][1],f[j+1][1],f[min((int)K-1,j+2)][1],sat((t-f[j][0])/(f[j+1][0]-f[j][0])));
}
enum Material{Skin=1,Polish,Tip,Gold,Steel,Dial,Marker,Black,Diamond,Glass,Groove,Silk,Ink};
struct Vertex{V p,n,q;};
struct Face{int a,b,c,m;};
vector<Vertex> verts;
vector<Face> tris;
int vertex(V p,V n,V q={}){int i=verts.size();verts.push_back({p,n,q});return i;}
void quad(int a,int b,int c,int d,int m){tris.push_back({a,b,c,m});tris.push_back({a,c,d,m});}
struct Digit{V base;float a,b,c,r,spread;
 float L()const{return a+b+c;}
 V point(float t)const{return base+Y*t+X*(t*spread);}
};
Digit digits[]={
 {{-25.1f,91,1.5f},32,21.8f,19.3f,8.45f,-.108f},
 {{-6.7f,95,2.2f},35.5f,24,20.3f,8.65f,-.014f},
 {{11.7f,89.7f,1.25f},32.7f,22.3f,19,8.0f,.081f},
 {{28.1f,78.2f,-1.3f},27,17.2f,16.9f,6.9f,.19f},
 {{-24,36,-6},36,26,22,9.7f,0}
};
Frame thumbBase=Frame{digits[4].base}.rz(.48f).rx(-.31f).ry(-.91f);
V toThumb(V p){V q=p-thumbBase.o;return {dot(q,thumbBase.x),dot(q,thumbBase.y),dot(q,thumbBase.z)};}
V digitLocal(V p,int i){
 if(i==4)return toThumb(p);
 auto &f=digits[i];float t=p.y-f.base.y;
 return {p.x-f.base.x-t*f.spread,t,p.z-f.base.z};
}
float finger(V p,int i){
 auto &f=digits[i];V a=digitLocal(p,i);
 float t=a.y,u=t/f.L(),r=f.r;
 float width[][2]={{-.24,1.18},{-.07,1.13},{.04,1.04},{.22,.948},{.36,.917},{.435,.965},{.5,.87},{.62,.784},{.714,.791},{.8,.744},{.89,.707},{.934,.679},{1,.64}};
 float depth[][2]={{-.24,1.39},{-.1,1.28},{.02,1.19},{.14,1.01},{.28,.97},{.43,1.033},{.55,.898},{.66,.805},{.735,.815},{.82,.73},{.905,.702},{.95,.62},{1,.56}};
 float rx=r*curve(width,u),rz=r*curve(depth,u);
 float z=a.z+.36f*rise(.25f,.95f,u)+.05f*bell((u-.94f)/.09f)-.45f*bell((u-.42f)/.06f);
 float l=sq(a.x/rx)+sq(z/rz)+sq(max(0.f,u-.929f)/.071f)+sq(max(0.f,-.18f-u)*7);
 float d=(sqrtf(l)-1)*rx;
 float nail=r*(.585f-.16f*sq(a.x/(r*.62f))-.029f*sq((u-.887f)*10));
 if(a.z>0&&u>.75f) d=max(d,mix(d,a.z-nail,rise(.745f,.795f,u)));
 return d;
}
// The palm is a loft with a convex metacarpal arch, individual knuckles and a soft thumb web.
float field(V p){
 float x=p.x,y=p.y,z=p.z;
 float ww[][2]={{-205,43},{-145,36.5},{-93,32},{-38,26.2},{-9,24.6},{6,24.4},{18,24},{34,27.7},{56,33.6},{71,35.7},{86,35.1},{103,34}};
 float dd[][2]={{-205,36},{-145,30.3},{-93,24},{-38,19},{-9,16.85},{8,16.05},{23,15.3},{39,15.1},{60,14.4},{75,12.8},{91,10.6},{101,10}};
 float width=curve(ww,y),height=curve(dd,y);
 float dx=x-1.7f*bell((y-40)/27);
 float u=dx/width;
 float end=90-11.3f*sq((x+10)*.029f)+1.85f*cosf(x*.081f);
 float top=height-.6f-2.3f*rise(17,85,y);
 float bulge=1.08f*(bell((x-17.7f)/4.2f)+.45f*bell((x+18)/5))*bell((y-11)/9);
 if(y>0&&y<110){
   for(int i=0;i<4;i++){
     const auto &d=digits[i];
     float a=rise(-5,106,y);
     float vx=dx-d.base.x*(.45f+.55f*a);
     bulge+=.47f*bell(vx/3.75f)*bell((y-54)/34)*rise(0,22,y);
     bulge+=1.86f*bell((x-d.base.x)/6.8f)*bell((y-d.base.y+4.5f)/7.7f);
   }
 }
 float v=(z+1.35f*rise(16,68,y))/(mix(height+1.15f,top+bulge,rise(-4,4,z)));
 float dist=(sqrtf(sq(u)+sq(v)-.48f*sq(u*v)*rise(5,62,y)*rise(1.36f,.94f,fabsf(u))+sq(max(0.f,y-end+7)*.066f))-1)*height;
 if(y>54){
   for(int i=0;i<4;i++){
    auto &d=digits[i];
    if(fabsf(x-d.base.x-d.spread*(y-d.base.y))>23)continue;
    float blend=1.2f+5.6f*rise(12,-8,y-d.base.y);
    dist=smin(dist,finger(p,i),blend);
   }
 }
 if(x<-3&&y>8&&y<128){
   float forearm=dist;
   V th=toThumb(p);
   float base=(sqrtf(sq((th.x+1)/13.5f)+sq((th.y-10)/32.f)+sq((th.z+1)/12.3f))-1)*12;
   float web=(sqrtf(sq((x+32+.32f*(y-65))/12)+sq((y-59)/21)+sq((z+6)/8))-1)*8;
   dist=smin(dist,base,9);dist=smin(dist,web,8);
   dist=smin(dist,finger(p,4),9);
   dist=mix(forearm,dist,rise(8,29,y)*rise(-3,-16,x));
 }
 return dist;
}
struct Bind{V q,n;int id;};vector<Bind> bindmesh;int skinfaces;
void sculpt(){
 const float h=.64f; const int A=218,B=620,C=131;
 const V start(-83,-209,-42);
 vector<float> val(A*B*C);
 #pragma omp parallel for schedule(dynamic,2)
 for(int k=0;k<C;k++)for(int j=0;j<B;j++)for(int i=0;i<A;i++){
   int t=i+j*A+k*A*B;V p=start+V(i,j,k)*h;
   val[t]=field(p);
 }
 vector<int> idx(A*B*C,-1);
 int m[]={0,1,A,A+1,A*B,A*B+1,A*B+A,A*B+A+1};
 for(int k=0;k<C-1;k++)for(int j=0;j<B-1;j++)for(int i=0;i<A-1;i++){
   int t=i+j*A+k*A*B;
   if(fabsf(val[t])>3.5f)continue;
   V sum;int count=0;
   for(int a=0;a<8;a++)for(int e=1;e<=4;e*=2)if(!(a&e)){
     float v=val[t+m[a]],w=val[t+m[a+e]];
     if((v<0)==(w<0))continue;
     V d(a&1,(a>>1)&1,a>>2),dir(e==1,e==2,e==4);
     sum+=d+dir*(v/(v-w));count++;
   }
   if(count){
     V p=start+(V(i,j,k)+sum/float(count))*h;
     int curr=idx[t]=vertex(p,{},p);
     for(int a=0;a<3;a++){
       int e=1<<a,du=m[1<<((a+1)%3)],dv=m[1<<((a+2)%3)];
       if((val[t]<0)==(val[t+m[e]]<0)||t-du-dv<0)continue;
       int u=idx[t-du],v=idx[t-dv],r=idx[t-du-dv];
       if(min({u,v,r})>=0)quad(curr,u,r,v,Skin);
     }
   }
 }
 vector<V> smooth(verts.size());
 vector<int> counts(verts.size());
 for(int k=0;k<5;k++){
   fill(smooth.begin(),smooth.end(),V());fill(counts.begin(),counts.end(),0);
   for(auto [a,b,c,m]:tris){
     smooth[a]+=verts[b].p+verts[c].p;smooth[b]+=verts[a].p+verts[c].p;smooth[c]+=verts[a].p+verts[b].p;
     counts[a]+=2;counts[b]+=2;counts[c]+=2;
   }
   for(int i=0;i<(int)verts.size();i++)if(counts[i])verts[i].p=mix(verts[i].p,smooth[i]/counts[i],.49f);
 }
 bindmesh.resize(verts.size());
 #pragma omp parallel for
 for(size_t i=0;i<verts.size();i++){
   V p=verts[i].p;
   auto dv=[&](V a){return field(p+a*.56f)-field(p-a*.56f);};
   V n=unit({dv(X),dv(Y),dv(Z)});
   int id=-1;float mn=1e3;
   if(p.y>52)for(int j=0;j<4;j++){
     V l=digitLocal(p,j);
     float d=fabsf(l.x)/digits[j].r;
     if(d<mn){id=j;mn=d;}
   }
   if(p.x<-21&&p.y>28&&p.y<135&&finger(p,4)<3.8f&&toThumb(p).y>7)id=4;
   bindmesh[i]={p,n,id};
 }
 skinfaces=tris.size();
 fprintf(stderr,"skin: %zu vertices / %d faces\n",bindmesh.size(),skinfaces);
}
float phase;
struct Art{
 Frame bone[3]; float a,b,c;
 Frame at(float s)const{
   float f=rise(a-5,a+5,s),g=rise(a+b-4,a+b+4,s);
   const Frame &A=bone[0],&B=bone[1],&C=bone[2];
   return {mix(mix(A.p(Y*s),B.p(Y*(s-a)),f),C.p(Y*(s-a-b)),g),
     mix(mix(A.x,B.x,f),C.x,g),mix(mix(A.y,B.y,f),C.y,g),mix(mix(A.z,B.z,f),C.z,g)};
 }
} rig[5];
Frame palm;
void moveSkin(){
 float t=phase;
 float open=.5f+.5f*cosf(t*2-1.7f);
 palm=Frame{V(0,17,0)}.rz((3+5*sinf(t-.6))*deg).rx((5+7*cosf(t-.6))*deg).ry(.075f*sinf(t*2));
 for(int i=0;i<5;i++){
   auto &f=digits[i];
   float flex=.50f+.39f*cosf(t*2+i*.48f+.4f)+.11f*sinf(t*3+i*.9f);
   float lift=7+3*i+flex*(14+4*i)-5*cosf(t+i);
   float bend=10+3*i+flex*(24+3*i);
   float tip=5+1.8f*i+flex*13;
   float fan=-(f.spread*(.68f+.72f*open))+.024f*cosf(t*3+i)+.012f;
   auto &r=rig[i];r.a=f.a;r.b=f.b;r.c=f.c;
   if(i==4){
     r.bone[0]=thumbBase.rz(.069f*sinf(t*2)).rx(.13f*sinf(t-.8f)-.09f*cosf(t));
     bend=2+15*flex;tip=-10+13*flex;
   }else{
     r.bone[0]=Frame{f.base}.rz(fan).rx(-lift*deg).ry((i-1.35f)*.082f);
   }
   r.bone[1]=r.bone[0].off(Y*f.a).rx(-bend*deg).rz(.012f*(i-1));
   r.bone[2]=r.bone[1].off(Y*f.b).rx(-tip*deg).rz(.028f*(i-1));
 }
 verts.resize(bindmesh.size());tris.resize(skinfaces);
 #pragma omp parallel for
 for(size_t j=0;j<bindmesh.size();j++){
   auto [p,n,i]=bindmesh[j];V q=p;
   if(i>=0){
     V l=digitLocal(p,i);
     Frame a=rig[i].at(l.y);
     float w=rise(-8,10,l.y);
     if(i==4)w=rise(12,45,l.y)*rise(-27,-41,p.x);
     else w*=rise(1.66f,1.f,fabsf(l.x)/digits[i].r);
     p=mix(p,a.p({l.x,0,l.z}),w);
     V nn=i==4?V(dot(n,thumbBase.x),dot(n,thumbBase.y),dot(n,thumbBase.z)):n.rz(atanf(digits[i].spread));
     n=unit(mix(n,a.d(nn),w));
   }
   float w=rise(6,35,p.y);
   verts[j]={mix(p,palm.p(p-Y*17),w),unit(mix(n,palm.d(n),w)),q};
 }
}
Frame worldBone(int i,float y){
 Frame b=rig[i].at(y);
 return {palm.p(b.o-Y*17),unit(palm.d(b.x)),unit(palm.d(b.y)),unit(palm.d(b.z))};
}
// General parametric surface. Position, normal and intrinsic surface coordinates
// stay attached to the moving bone even as the camera rolls.
template<class F>void grid(int nx,int ny,int mat,F func){
 int ix=verts.size();
 for(int j=0;j<=ny;j++)for(int i=0;i<=nx;i++){
  float u=float(i)/nx,v=float(j)/ny;
  auto [p,n,q]=func(u,v);
  vertex(p,n,q);
  if(i&&j){int a=ix+j*(nx+1)+i;quad(a-nx-2,a-nx-1,a,a-1,mat);}
 }
}
void manicure(int i){
 const auto f=digits[i];
 const Frame b=worldBone(i,f.L());
 float length=i==4?17.95f:i==3?14.4f:16.85f;
 auto surf=[&](float u,float v){
   float x=u*2-1,s=sqrtf(max(.0001f,1.f-x*x));
   float w=.602f*f.r*(1-.052f*cosf(PI*v)-.35f*rise(.48f,1.08f,v));
   float y=-(length-1.5f)+length*v+(1-s)*mix(4.05f,-3.1f,v);
   float z=f.r*(.635f-.036f*sq((v-.36f)*2.5f)-(.142f+.013f*sinf(v*PI))*x*x)-.2f*(1-s)-.34f*rise(.9f,1,v)-.11f*rise(.165f,0,v);
   return V(x*w,y,z);
 };
 grid(48,52,Polish,[&](float u,float v){
  V p=surf(u,v),dx=surf(u+.0005,v)-surf(u-.0005,v),dy=surf(u,v+.0005)-surf(u,v-.0005);
  return Vertex{b.p(p),b.d(unit(cross(dx,dy))),{u,v,float(i)}};
 });
 for(int edge=0;edge<3;edge++)grid(52,2,Tip,[&](float u,float v){
   V p=edge==0?surf(u,1):surf(edge-1,u);
   V n=edge==0?unit(V((u-.5f)*1.1f,1,.13f)):V(edge==1?-1:1,0,.14f);
   return Vertex{b.p(p-Z*(.8f*v)-n*(.14f*v)),b.d(n),{u,v,0}};
 });
}
void sphere(Frame f,V r,int m,int count=24){
 grid(count,count/2,m,[&](float u,float v){
    float a=u*tau,b=(v-.5f)*PI; V n=V(cosf(a)*cosf(b),sinf(a)*cosf(b),sinf(b));
    return Vertex{f.p(n*r),f.d(unit({n.x/r.x,n.y/r.y,n.z/r.z})),{u,v,0}};
 });
}
void torus(Frame f,float w,float h,float r,int m,int n=72,int seg=12){
 grid(n,seg,m,[&](float u,float v){
   float a=tau*u,b=tau*v;V out=unit(V(h*cosf(a),w*sinf(a),0));
   V normal=out*cosf(b)+Z*sinf(b);
   return Vertex{f.p({w*cosf(a)+r*normal.x,h*sinf(a)+r*normal.y,r*normal.z}),f.d(normal),{u,v,0}};
 });
}
void disc(Frame f,float r,float thick,int mat){
 grid(128,1,mat,[&](float u,float v){V n=V(cosf(u*tau),sinf(u*tau),0);return Vertex{f.p(n*(v*r)+Z*thick),f.z,n*v};});
 grid(128,1,mat,[&](float u,float v){V n=V(cosf(u*tau),sinf(u*tau),0);return Vertex{f.p(n*r+Z*(v*thick)),f.d(n),{u,v,2}};});
}
void block(Frame f,V a,float bevel,int mat){
 for(int face=0;face<6;face++){
   V axis[]={X,Y,Z};int k=face%3;
   V n=axis[k]*(face<3?1:-1),x=axis[(k+1)%3],y=axis[(k+2)%3];
   auto dd=[&](float s,float size){return (s-.5f)*2*(s==0||s==1?size:(size-bevel)*2);};
   grid(4,4,mat,[&](float u,float v){
     auto part=[&](float t,V ax){
       return ax*dd(t,dot(ax,a));};
     V p=n*a+part(u,x)+part(v,y);
     V m=unit(n+x*((u==1)-(u==0))+y*((v==1)-(v==0)));
     V b=p+(m-(n+x*((u==1)-(u==0))+y*((v==1)-(v==0))))*bevel;
     if(mat==Gold && k==2)m=unit(m+x*((u-.5f)*.194f)+y*((v-.5f)*.135f));
     return Vertex{f.p(b),f.d(m),{u,v,0}};
   });
 }
}
void gem(Frame f,float r,int n=12){
 auto point=[&](float a,float d,float z){return f.p(V(d*cosf(a),d*sinf(a),z)*r);};
 auto facet=[&](V a,V b,V c,float seed){
   V n=unit(cross(b-a,c-a));if(dot(n,f.z)<0)n=n*-1;
   int k=vertex(a,n,{seed,0,0});vertex(b,n,{seed,0,0});vertex(c,n,{seed,0,0});
   tris.push_back({k,k+1,k+2,Diamond});
 };
 for(int i=0;i<n;i++){
   float a=tau*i/n,b=tau*(i+1)/n;
   V l=point(a,1,0),h=point(b,1,0),m=point((a+b)*.5,.61,.34),q=point((3*a-b)*.5,.61,.34);
   facet(l,h,m,i*7.2f+1);facet(q,m,l,i*11.7f);facet(q,m,f.p(Z*(r*.372f)),i*3.78f);
 }
}
void ring(int i,float pos,float r,int style){
 Frame b=worldBone(i,pos);b={b.o,b.x,b.z,b.y*-1};
 float h=digits[i].r*.952f,w=digits[i].r*.925f;
 torus(b,w,h,r,Gold,96,18);
 if(style==1)for(int k=-10;k<=10;k++){
   float a=k*.154f;
   gem(b.rz(a).off(Y*(h+r*.94f)).rx(-PI/2),.63f,8);
 }
 if(style==2){
   Frame t=b.off(Y*(h+r+.04f)).rx(-PI*.5f);
   torus(t,2.42,2.42,.53f,Gold);
   gem(t.off(Z*.49f),2.78f,16);
   for(int j=0;j<4;j++)sphere(t.rz(j*PI*.5+.75).off({2.58,0,.66}),{.35,.35,.58},Gold,12);
 }
}
void jewels(){
 for(int i=0;i<5;i++)manicure(i);
 ring(2,14,.84f,1);ring(2,16.8f,.79f,2);
 ring(0,20,.72f,0);
 // Curved gold links and tapered lugs sit on the elliptical wrist.
 Frame band=Frame{{0,-7,0}}.ry(-.135f).rz(-.045f);
 for(int side:{-1,1})for(int k=0;k<14;k++){
   float a=side*(.615f+.173f*k);
   Frame f=band.off({25.4f*sinf(a),0,18.05f*cosf(a)}).ry(atan2f(18.05f*sinf(a),25.4f*cosf(a)));
   float len=.0865f*sqrtf(sq(25.4f*cosf(a))+sq(18.05f*sinf(a)));
   block(f,{len-.08f,6.15f,.83f},.25f,Groove);
   for(int j=-2;j<=2;j++){
     float w=j==0?1.9f:abs(j)==2?1.48f:.86f;
     Frame p=f.off({abs(j)==1?len*.3f*side:0,j==0?0:(j>0?1.f:-1.f)*(abs(j)==1?2.79f:5.21f),.46f});
     block(p,{len-.068f,w,.88f},.285f,Gold);
   }
 }
 Frame w=band.off({0,0,16.45});
 for(int s:{-1,1}){
   for(int k:{-1,1})block(w.off({s*13.6f,k*5.9f,.44f}).ry(s*.38f),{3.4f,1.17f,1.72f},.5f,Gold);
   block(w.off({s*13.6f,0,.31f}).ry(s*.32f),{2,5.7f,1.23f},.35f,Gold);
 }
 disc(w,13.91f,3.6f,Gold);
 torus(w.off(Z*.6f),13.55f,13.55f,.56f,Gold,128);
 torus(w.off(Z*3.4f),13.12f,13.12f,1.08f,Gold,160,24);
 torus(w.off(Z*3.91f),12,12,.33,Gold,160);
 disc(w.off(Z*3.62f),11.87f,.17f,Dial);
 for(int j=0;j<60;j++){
   float a=tau*j/60;
   auto f=w.rz(-a-PI*.5f);
   gem(f.off({0,13.17f,4.33f}),.52f,8);
   if(j%5==0){
     block(f.off({0,9.45f,3.92f}),{.26f,1.32f,.115f},.062f,Marker);
     if(j==0)block(f.off({-.79f,9.45f,3.92f}),{.2f,1.32f,.115f},.05f,Marker);
   }else sphere(f.off({0,10.9,3.91}),{.08,.08,.055},Ink,8);
 }
 for(int j=0;j<2;j++){
   float a=j==0?53*deg:-58*deg;
   block(w.rz(a-PI*.5f).off({0,3.52f+j*.99f,4.13f+.23f*j}),{j?.155f:.262f,3.7f+j*.98f,.092f},.06f,Marker);
 }
 sphere(w.off({0,0,4.56}),{.48,.48,.235},Gold);
 Frame cr=w.off({0,-14,1.97}).rx(PI/2);
 disc(cr,1.5,2,Gold);for(int i=0;i<5;i++)torus(cr.off(Z*(.35f*i+.3f)),1.52,1.52,.14,Gold,32,8);
 sphere(cr.off(Z*1.99f),{1.36,1.36,.62},Black);
}
int W,H;
float mm,turn,tilt,roll,focalZ;
V focus;
V rotate(V v){return v.rx(tilt).ry(roll).rz(turn);}
struct Sample{float z;int index;float a,b;};
int SS=1600;float scaleL;
V key,lr,lu;
vector<float>shadow;
vector<Sample> depth;
vector<V> screen,lightpos,normals;
vector<V> color;
float track(float a,float b,float c,float d,float e){
 float f[]={a,b,c,d,e,a,b,c};float x=5*phase/tau;int i=int(x);
 return spline(f[(i+4)%5],f[i],f[i+1],f[i+2],x-i);
}
void camera(){
 turn=deg*track(-45,-33,-54,-31,-61);
 tilt=deg*track(8,15,12,23,7);
 roll=deg*track(-21,12,-41,-11,18);
 float width=track(196,134,193,187,97);
 mm=W/width;
 V center=V(0,track(62,116,92,90,34),0);
 V ext=rotate(worldBone(1,digits[1].L()).o);
 V root=rotate({0,-7,21});
 V point=mix(root,ext,track(.42,.824,.54,.56,.064));
 focus=mix(point,rotate(center),.14f)+X*track(0,-7,0,0,-4);
 // Follow the near diamond, the manicure and the dial as they come into view.
 V stone=rotate(worldBone(2,16.8f).p({0,0,10.1f}));
 focalZ=mix(mix(stone.z,ext.z,track(0,.92f,0,.4f,0)),root.z,track(.39f,0,0,.15f,1))-focus.z;
 key=unit({-.54f+.17f*sinf(phase),.56f,.71f});
 lr=unit(cross(Y,key));lu=cross(key,lr);scaleL=SS/315.f;
 screen.resize(verts.size());lightpos.resize(verts.size());normals.resize(verts.size());
 #pragma omp parallel for
 for(size_t i=0;i<verts.size();i++){
   V p=rotate(verts[i].p)-focus;
   float s=mm*585.f/(585.f-p.z);
   screen[i]=V(W*.5f+p.x*s,H*.399f-p.y*s,p.z);
   lightpos[i]=V(SS*.5f+dot(p,lr)*scaleL,SS*.5f+dot(p,lu)*scaleL,dot(p,key));
   normals[i]=rotate(verts[i].n);
 }
}
template<bool lighting> void raster(){
 int wid=lighting?SS:W,hei=lighting?SS:H;
 auto &pts=lighting?lightpos:screen;
 if(lighting)shadow.assign(wid*hei,-500);
 else depth.assign(wid*hei,Sample{-500,-1,0,0});
 for(int j=0;j<(int)tris.size();j++){
   auto f=tris[j]; V a=pts[f.a],b=pts[f.b],c=pts[f.c];
   int l=max(0,int(ceilf(min({a.x,b.x,c.x})))),r=min(wid-1,int(max({a.x,b.x,c.x})));
   int d=max(0,int(ceilf(min({a.y,b.y,c.y})))),u=min(hei-1,int(max({a.y,b.y,c.y})));
   if(d>u||l>r)continue;
   V e=b-a,g=c-a;
   float det=e.x*g.y-e.y*g.x;
   if(fabsf(det)<.00001f)continue;
   float by=-g.x/det,bx=g.y/det,cy=e.x/det,cx=-e.y/det;
   for(int y=d;y<=u;y++){
     float lambda=(l-a.x)*bx+(y-a.y)*by,mu=(l-a.x)*cx+(y-a.y)*cy;
     int off=y*wid+l;
     for(int x=l;x<=r;x++,lambda+=bx,mu+=cx,off++){
      if(lambda<-.0001f||mu<-.0001f||mu+lambda>1.0001f)continue;
      float z=a.z+lambda*e.z+mu*g.z;
      if(lighting){if(z>shadow[off])shadow[off]=z;}
      else if(z>depth[off].z)depth[off]={z,j,lambda,mu};
     }
   }
 }
}
float randomHash(int a){
 uint32_t v=a;
 v^=v>>16;v*=0x7feb352dU;v^=v>>15;v*=0x846ca68bU;v^=v>>16;
 return (int32_t)v*(1.f/2147483648.f);
}
float noise(float x,float y){
 int u=int(floorf(x)),v=int(floorf(y));float s=x-u,t=y-v;
 s*=s*(3-2*s);t*=t*(3-2*t);int n=u+v*3851;
 return mix(mix(randomHash(n),randomHash(n+1),s),mix(randomHash(n+3851),randomHash(n+3852),s),t);
}
const V soft(1,.785f,.61f),amber(1,.58f,.25f);
V backdrop(float x,float y){
 float ax=x+.03f*cosf(phase),ay=y+.026f*sinf(phase);
 float v=ax*.89f+ay*.55f+.145f*cosf(ay*8+ax*3);
 float band=.92f*bell((v-.54f)*4.3f)+.45f*bell((v-.97f)*11);
 float shaft=bell((ax-.64f+ay*.5f)*7.5f);
 float h=1.3f*bell((ay-.34f)*3.7f)*(.13f+.67f*band+.14f*shaft);
 float strip=.36f*bell((ax+ay*1.33f-1.41f)*10);
 V bg=V(.063f,.025f,.017f)+V(.37f,.21f,.112f)*(h+strip);
 bg=bg+V(.2f,.082f,.032f)*(.3f*bell((ax-.18f)*6)*bell((ay-.6f)*6));
 return bg;
}
V studio(V r,float rough=0){
 float s=r.x*.87f+r.z*.47f+r.y*.22f,l=.03f+rough;
 float panel=rise(-.42f-l,-.42f+l,s)*rise(.14f+l,.14f-l,s);
 float window=rise(.61f-l,.61f+l,s)*rise(.72f+l,.72f-l,s);
 float base=.046f+.74f*rise(-.33f,.84f,r.y)+.45f*rise(.0f,-.67f,r.x);
 float black=rise(.05f+l,.05f-l,fabsf(r.y+.24f*r.x-.38f));
 float line=rise(.084f+l,.084f-l,fabsf(r.x-.18f*r.y+.76f));
 V env=V(1,.84f,.71f)*(base*(1-black*.97f)) +one*(panel*(r.y>.0f?2.85f:.52f)+line*5.f);
 env+=V(1,.925f,.81f)*(window*6.5f+5.5f*rise(.6f,.9f,r.y)+.92f*rise(-.12f,-.8f,r.z));
 return env*(1-.84f*rise(.17f+l,.17f-l,fabsf(r.y+.7f*r.x+.37f)));
}
float shadowAmount(V a,V n,int mat){
 if(a.x<20||a.y<20||a.x>=SS-20||a.y>=SS-20)return 1;
 float bias=mat==Skin?.27f:.13f;
 float oc=0;
 float span=1;
 if(mat==Skin){
   float d=shadow[int(a.y+.5f)*SS+int(a.x+.5f)]-a.z;
   span=1.6f+2.1f*rise(1,8,d);
 }
 for(int j=0;j<12;j++){
  float s=(j+.3f)*2.4f,r=sqrtf(j+.5f)*.83f*span;
  float u=cosf(s)*r,v=sinf(s)*r;
  float z=shadow[int(a.y+v+.5f)*SS+int(a.x+u+.5f)]-a.z;
  float f=dot(key,n);
  z+=(u*dot(lr,n)+v*dot(lu,n))/(scaleL*max(.12f,f));
  oc+=rise(bias,bias+.515f,z);
 }
 return 1-rise(-.08f,.38f,dot(n,key))*oc/12;
}
float ambient(int x,int y,V n,float z){
 float occ=0;
 for(int a=0;a<14;a++){
   float b=2.4f*a,r=(.32f+float(a*a)*.055f)*mm;
   int u=roundf(r*cosf(b)),v=roundf(r*sinf(b)),ix=x+u,iy=y+v;
   if(ix<0||ix>=W||iy<0||iy>=H)continue;
   float d=depth[iy*W+ix].z-z;
   V q=V(u/mm,-v/mm,d);
   float len2=dot(q,q);
   occ+=sat((dot(n,q)-.08f)*1.f/sqrtf(.003f+len2)-.035f)/(1.f+len2*.012f);
 }
 return 1-sat(occ*.098f);
}
float fres(float v){float k=1-sat(v);return k*k*k*k*k;}
V skin(V n,V view,V q,float sh,float ao){
 float x=q.x+.51f*q.z,y=q.y+.37f*q.z;
 float macro=noise(x*.104f,y*.1f),spots=noise(x*.39f,y*.37f),pores=noise(x*3.08f,y*3.23f),micro=noise(x*6.75f,y*8.f);
 float wrinkles=0,red=0,lines=0;
 if(q.y>54){
  for(int k=0;k<5;k++){
    V a=digitLocal(q,k);auto &d=digits[k];
    if(a.y<-18||a.y>d.L()+2||fabsf(a.x)>11)continue;
    float r=a.x/d.r,d1=a.y-d.a,d2=a.y-d.a-d.b;
    float back=rise(0,6,a.z);
    red+=bell(r/1.12f)*(.62f*bell(a.y/8)+.9f*bell(d1/6)+.58f*bell(d2/5)+rise(.77f,1,a.y/d.L()));
    float dist=fabsf(d1)<fabsf(d2)?d1:d2;
    float tt=dist+sq(r)*1.8f+.21f*sinf(a.x*1.2f)+.18f*spots;
    float mask=bell(tt/4.2f)*bell(r/.71f)*back;
    float fine=tt*3.92f+.78f*noise(a.x*.49f,a.y*.83f);
    lines+=mask*(.23f*bell(tt/.41f)+.23f*bell((tt-1.3f)/.28f)+.28f*bell((tt+1.5f)/.4f)+.16f*max(0.f,cosf(fine)));
    wrinkles+=mask*sinf(fine);
  }
 }
 float m=1+.055f*macro+.047f*spots+.071f*pores+.049f*micro-.56f*lines;
 V albedo=mix(V(.605f,.261f,.151f),V(.64f,.172f,.114f),sat(red*.84f));
 float vein=y>5&&y<85?bell((x-8-sinf(y*.125f)*2-.13f*y)*.7f)*bell((y-42)*.045f):0;
 albedo=albedo*V(1-.083f*vein,1-.02f*vein,1.f);
 V nb=unit(n+V(.061f*pores,.036f*micro+.067f*wrinkles,.013f*spots));
 float diffuse=dot(key,nb),shade=.51f+.49f*sh;
 float light=sat(.73f*diffuse+.27f);
 float side=sat(dot(n,unit({.78f,.26f,-.59f})));
 float facing=sat(dot(n,view)),rim=fres(facing);
 V subsurface=V(.221f,.033f,.008f)*(sq(1-facing)*(.55f+.62f*side)+.36f*(1-sh));
 V amb=V(.195f,.148f,.122f)*(.84f+.34f*nb.y)+V(.12f,.06f,.025f)*sat(-nb.x);
 V direct=V(1.076f,.92f,.842f)*(light*shade)+V(1,.58f,.29f)*(2.25f*side*side);
 float h=sat(dot(nb,unit(view+key)));
 float spec=(.088f*powf(h,27)+.094f*powf(h,107))*(.78f+.22f*spots);
 float edge=sat(dot(nb,unit({.91f,.33f,.11f})));
 float f=.043f+.28f*rim;
 return (albedo*(amb+direct)*m+subsurface)*(.23f+.77f*ao)+
        (V(.94f,.89f,.855f)*(spec*sh)+V(1,.78f,.5f)*(.91f*powf(edge,18))+soft*(f*.63f))*ao;
}
V shade(int x,int y,Sample p){
 auto f=tris[p.index];
 float a=1-p.a-p.b;
 V n=unit(normals[f.a]*a+normals[f.b]*p.a+normals[f.c]*p.b);
 V q=verts[f.a].q*a+verts[f.b].q*p.a+verts[f.c].q*p.b;
 V l=lightpos[f.a]*a+lightpos[f.b]*p.a+lightpos[f.c]*p.b;
 V view=unit({(W*.50f-x)/mm,(y-H*.399f)/mm,585});
 if(dot(n,view)<0)n=n*-1;
 float sh=shadowAmount(l,n,f.m),ao=ambient(x,y,n,p.z);
 if(f.m==Skin)return skin(n,view,q,sh,ao);
 V r=n*(2*dot(n,view))-view;
 float glint=fres(dot(n,view));
 V s=studio(r,.018f);
 float lambert=sat(dot(n,key));
 if(f.m==Polish||f.m==Tip){
   float border=rise(.80f,1,q.y+.08f*sq(q.x*2-1)),edge=rise(.41f,.5f,fabsf(q.x-.5f));
   float rose=.25f*bell((q.y-.16f)/.19f);
   V tone=mix(V(.74f,.229f,.196f),V(.965f,.682f,.58f),.65f*border+rose);
   if(f.m==Tip)tone=V(.9f,.571f,.436f);
   V sheen=studio(r,.051f)*(.037f+.177f*glint);
   float strip=bell((r.x+.43f*r.y-.175f)/.088f)*rise(-.48f,.48f,r.y);
   return ((tone*(.27f+lambert*.84f*sh))*(1-.26f*edge)+sheen+one*(.56f*strip*sh))*(.17f+.83f*ao);
 }
 if(f.m==Dial){
   float a=atan2f(q.y,q.x),d=len(q);
   float brush=.9f+.12f*randomHash(int(a*700));
   float radial=.56f+.34f*cosf(2*a+phase*2)+.095f*noise(11*q.x,11*q.y);
   V c=V(.97f,.784f,.544f)*brush*(.4f+radial*.97f);
   if(d>.92f&&d<.936f)c=c*.53f;
   if(d<.067f)c=c*.33f;
   return (c+studio(r,.26f)*.065f)*(.67f+.33f*sh)*ao;
 }
 if(f.m==Diamond){
   float f=sin(q.x+dot(r,{17.5f,11.5f,1.8f}));
   return (V(1,.962f,.913f)*(.064f+sq(f+.5f)*2.7f)+s*.205f+V(.12f,.212f,.27f)*(1.f-f))*(.4f+.6f*sh);
 }
 if(f.m==Black||f.m==Ink)return V(.025f,.01f,.002f)+s*.037f;
 float darken=f.m==Groove?.086f:f.m==Marker?.235f:1.f;
 V gold=mix(V(1,.653f,.245f),V(1,.91f,.68f),glint);
 V c=gold*s*(.72f*darken)+gold*(.056f*lambert);
 return c*((.28f+.72f*ao)*(.36f+.64f*sh));
}
// Linear-light highlight diffusion, then a small focus falloff outside the focal plane.
vector<V> halo,pass;
const int sub=6;
int sw,sh;
void diffuseHighlights(){
 sw=(W+sub-1)/sub;sh=(H+sub-1)/sub;
 pass.assign(sw*sh,{});halo.assign(sw*sh,{});
 #pragma omp parallel for
 for(int y=0;y<sh;y++)for(int x=0;x<sw;x++){
   V a;
   for(int j=y*sub;j<min(H,y*sub+sub);j++)for(int i=x*sub;i<min(W,x*sub+sub);i++){
     auto c=color[j*W+i];a+=c*rise(.7f,2.35f,c.y);
   }
   halo[y*sw+x]=a*(.092f/(sub*sub));
 }
 for(int k=0;k<2;k++){
   auto &src=k==0?halo:pass;auto &dst=k==0?pass:halo;
   #pragma omp parallel for
   for(int y=0;y<sh;y++)for(int x=0;x<sw;x++){
     V sum;float norm=0;
     for(int i=-6;i<=6;i++){
       float w=bell(i/2.95f);
       sum+=src[clamp(y+k*i,0,sh-1)*sw+clamp(x+(1-k)*i,0,sw-1)]*w;norm+=w;
     }
     dst[y*sw+x]=sum/norm;
   }
 }
}
V lens(int k){
 int x=k%W,y=k/W;
 V c=color[k];
 if(depth[k].index>=0){
  float r=rise(7,57,fabsf(depth[k].z-focalZ))*W*.00375f;
  if(r>.45f){
   V sum=c*2;
   for(int j=0;j<12;j++){
     float a=j*2.4f,d=sqrtf((j+.5f)/12)*r;
     int p=clamp(y+(int)roundf(sinf(a)*d),0,H-1)*W+clamp(x+(int)roundf(cosf(a)*d),0,W-1);
     sum+=color[p];
   }
   c=mix(c,sum/14,rise(.45f,1.4f,r));
  }
 }
 float u=max(0.f,(x+.5f)/sub-.5f),v=max(0.f,(y+.5f)/sub-.5f);
 int i=min(sw-2,int(u)),j=min(sh-2,int(v)),z=j*sw+i;
 return c+mix(mix(halo[z],halo[z+1],sat(u-i)),mix(halo[z+sw],halo[z+sw+1],sat(u-i)),sat(v-j));
}
float tone(float v){v=max(0.f,v);return sat((v*(2.51f*v+.03f))/(v*(2.43f*v+.59f)+.14f));}
void render(int frame,int count){
 phase=tau*(frame%count)/count;
 moveSkin();jewels();camera();
 raster<true>();raster<false>();
 #pragma omp parallel for schedule(dynamic,8)
 for(int y=0;y<H;y++)for(int x=0;x<W;x++){
   int j=y*W+x;
   float u=(float)x/W,v=(float)y/H;
   Sample sample=depth[j];V c=sample.index<0?backdrop(u,v):shade(x,y,sample);
   float vig=.93f-.49f*(sq(u-.5f)+sq(v-.39f));
   float shade=.76f*rise(.59f,.79f,v)+.62f*rise(.22f,-.03f,v);
   color[j]=mix(c*vig,V(.041f,.0145f,.009f),shade);
 }
 diffuseHighlights();
 vector<unsigned char> bytes(W*H*3);
 #pragma omp parallel for
 for(int k=0;k<W*H;k++){
   V c=lens(k);
   float noise=randomHash(k)*1.57f+.5f;
   auto lut=[&](float l){return (unsigned char)(min(255.f,max(0.f,255*sqrtf(tone(l))+noise)));};
   bytes[3*k]=lut(c.x);bytes[3*k+1]=lut(c.y);bytes[3*k+2]=lut(c.z);
 }
 fwrite(bytes.data(),1,bytes.size(),stdout);
}
int main(int argc,char**argv){
 if(argc!=5){fprintf(stderr,"usage: aurum width start frames loopLength > output.rgb\n");return 1;}
 W=atoi(argv[1]);H=W*16/9;int start=atoi(argv[2]),n=atoi(argv[3]),period=atoi(argv[4]);
 if(W<90||W>2700||n<=0||period<=0)return 2;
 color.resize(W*H);sculpt();
 for(int i=0;i<n;i++){
   auto t=chrono::steady_clock::now();
   render(start+i,period);
   if(i%15==0)fprintf(stderr,"%d: %.3fs\n",start+i,chrono::duration<double>(chrono::steady_clock::now()-t).count());
 }
}
