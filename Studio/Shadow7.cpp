// Isolated x86 Direct3D 7 shadow microbenchmark. Run beside dgVoodoo's
// DDraw.dll, D3DImm.dll and dgVoodoo.conf in a disposable directory.
#define NOMINMAX
#include <windows.h>
#include <d3d.h>
#include <cstdio>
#include <algorithm>
#include <cmath>
#include <chrono>
#include <vector>
using Surface=IDirectDrawSurface7;
using Clock=std::chrono::steady_clock;
#define OK(call) do { HRESULT hr=(call); if(FAILED(hr)){fprintf(stderr,"D3D7 line %d: %08lx\n",__LINE__,hr);exit(1);} } while(0)
static IDirectDraw7* dd;
static IDirect3DDevice7* gpu;
static Surface *screen,*z,*light[8],*mask[8];
constexpr int W=2560,H=1440;
static Surface* surface(int w,int h,DWORD caps,int bits){
    DDSURFACEDESC2 d={sizeof d};
    d.dwFlags=DDSD_CAPS|DDSD_WIDTH|DDSD_HEIGHT|DDSD_PIXELFORMAT;
    d.ddsCaps.dwCaps=caps|DDSCAPS_VIDEOMEMORY;
    d.dwWidth=w;d.dwHeight=h;
    if(bits==0)d.ddpfPixelFormat={sizeof(DDPIXELFORMAT),DDPF_ZBUFFER,0,16,0,0xffff};
    else if(bits==16)d.ddpfPixelFormat={sizeof(DDPIXELFORMAT),DDPF_RGB,0,16,0xf800,0x7e0,0x1f,0};
    else d.ddpfPixelFormat={sizeof(DDPIXELFORMAT),DDPF_RGB,0,32,0xff0000,0xff00,0xff,0};
    Surface* s;OK(dd->CreateSurface(&d,&s,nullptr));return s;
}
static void setup(){
    HWND window=CreateWindowA("STATIC","Studio Direct3D 7 benchmark",WS_POPUP,0,0,W,H,0,0,GetModuleHandleA(0),0);
    auto create=(decltype(&DirectDrawCreateEx))GetProcAddress(LoadLibraryW(L".\\DDraw.dll"),"DirectDrawCreateEx");
    if(!window||!create)exit(2);
    OK(create(0,(void**)&dd,IID_IDirectDraw7,0));
    OK(dd->SetCooperativeLevel(window,DDSCL_NORMAL));
    IDirect3D7* d3d;OK(dd->QueryInterface(IID_IDirect3D7,(void**)&d3d));
    screen=surface(W,H,DDSCAPS_OFFSCREENPLAIN|DDSCAPS_3DDEVICE,32);
    z=surface(W,H,DDSCAPS_ZBUFFER,0);
    OK(screen->AddAttachedSurface(z));
    OK(d3d->CreateDevice(IID_IDirect3DHALDevice,screen,&gpu));d3d->Release();
    OK(gpu->SetRenderState(D3DRENDERSTATE_LIGHTING,FALSE));
    OK(gpu->SetRenderState(D3DRENDERSTATE_CULLMODE,D3DCULL_NONE));
    OK(gpu->SetRenderState(D3DRENDERSTATE_ZWRITEENABLE,FALSE));
    OK(gpu->SetRenderState(D3DRENDERSTATE_SRCBLEND,D3DBLEND_ZERO));
    OK(gpu->SetRenderState(D3DRENDERSTATE_DESTBLEND,D3DBLEND_INVSRCCOLOR));
    OK(gpu->SetTextureStageState(0,D3DTSS_MAGFILTER,D3DTFG_LINEAR));
    OK(gpu->SetTextureStageState(0,D3DTSS_MINFILTER,D3DTFN_LINEAR));
}
static void target(Surface* s,int w,int h){
    OK(gpu->SetRenderTarget(s,0));
    D3DVIEWPORT7 vp={0,0,DWORD(w),DWORD(h),0,1};
    OK(gpu->SetViewport(&vp));
}
// Synthetic orthographic caster. Green encodes height above the receiver
// (0..2 units). Hard baseline draws a constant silhouette instead.
static void caster(int i,int size,bool depth,int frame){
    target(light[i],size,size);
    OK(gpu->Clear(0,nullptr,D3DCLEAR_TARGET,0,1,0));
    struct V{float x,y,z,w;DWORD c;};
    auto rect=[&](float x,float y,float a,float b){
        auto color=[&](float v){
            int k=depth?std::clamp(int((.93f-v)*320),8,255):128;
            return 0xff000000u|DWORD(k*0x010101);
        };
        float move=.012f*sinf(.15f*frame+i);
        x=(x+move)*size;a=(a+move)*size;
        V v[]={{x,y*size,.5f,1,color(y)},{a,y*size,.5f,1,color(y)},
               {x,b*size,.5f,1,color(b)},{a,b*size,.5f,1,color(b)}};
        OK(gpu->DrawPrimitive(D3DPT_TRIANGLESTRIP,D3DFVF_XYZRHW|D3DFVF_DIFFUSE,v,4,0));
    };
    rect(.43f,.12f,.57f,.30f);rect(.39f,.30f,.61f,.60f);
    rect(.27f,.32f,.73f,.45f);rect(.40f,.60f,.48f,.92f);rect(.52f,.60f,.60f,.92f);
}
static double ms(Clock::time_point t){return std::chrono::duration<double,std::milli>(Clock::now()-t).count();}
struct Timing{double total=0,read=0,filter=0,upload=0,sync=0;};
static BYTE heights[256*256];
static WORD colors[256*256];
static void filter(int n,int taps){
    // Precompute disk offsets in texels for the available penumbra radii.
    static int delta[14][32][2];static bool ready=false;
    if(!ready){
        for(int r=0;r<=13;r++)for(int k=0;k<32;k++){
            float a=k*2.399963f,len=k?r*sqrtf(((k*11)%32)/31.f):0;
            delta[r][k][0]=int(roundf(cosf(a)*len));
            delta[r][k][1]=int(roundf(sinf(a)*len));
        }
        ready=true;
    }
    const int search=n==128?6:13;
    std::fill_n(colors,n*n,0);
    // The test geometry stays farther than the search radius from the edge.
    for(int y=search;y<n-search;y++)for(int x=search;x<n-search;x++){
        int pos=y*n+x,sum=0,count=0;
        auto sample=[&](int radius,int k){
            auto& d=delta[radius][k];return heights[pos+d[0]+n*d[1]];
        };
        for(int k=0;k<taps;k++){int h=sample(search,k);sum+=h;count+=h>0;}
        if(!count)continue;
        int r=(sum*search+31*count)/(63*count),hits=0;
        for(int k=0;k<2*taps;k++)hits+=sample(r,k)>0;
        int c=(hits*16+taps)/(2*taps);
        colors[pos]=WORD((c<<11)|(c<<6)|c);
    }
}
static void transfer(int i,int n,int taps,Timing& time){
    DDSURFACEDESC2 d={sizeof d};
    auto t=Clock::now();
    OK(light[i]->Lock(nullptr,&d,DDLOCK_WAIT|DDLOCK_READONLY,nullptr));
    for(int y=0;y<n;y++){
        WORD* row=(WORD*)((BYTE*)d.lpSurface+y*d.lPitch);
        for(int x=0;x<n;x++)heights[y*n+x]=(row[x]>>5)&63;
    }
    OK(light[i]->Unlock(nullptr));time.read+=ms(t);
    t=Clock::now();filter(n,taps);time.filter+=ms(t);
    t=Clock::now();
    OK(mask[i]->Lock(nullptr,&d,DDLOCK_WAIT|DDLOCK_WRITEONLY,nullptr));
    for(int y=0;y<n;y++)memcpy((BYTE*)d.lpSurface+y*d.lPitch,colors+y*n,2*n);
    OK(mask[i]->Unlock(nullptr));time.upload+=ms(t);
}
static Timing run(int actors,int size,int taps,int frame){
    Timing time;
    auto start=Clock::now();
    OK(gpu->BeginScene());
    OK(gpu->SetRenderState(D3DRENDERSTATE_ZENABLE,FALSE));
    OK(gpu->SetRenderState(D3DRENDERSTATE_ALPHABLENDENABLE,FALSE));
    OK(gpu->SetTextureStageState(0,D3DTSS_COLOROP,D3DTOP_SELECTARG1));
    OK(gpu->SetTextureStageState(0,D3DTSS_COLORARG1,D3DTA_DIFFUSE));
    for(int i=0;i<actors;i++)caster(i,size,taps!=0,frame);
    target(screen,W,H);
    OK(gpu->Clear(0,nullptr,D3DCLEAR_TARGET|D3DCLEAR_ZBUFFER,0xb0b0b0,1,0));
    if(taps)for(int i=0;i<actors;i++)transfer(i,size,taps,time);
    OK(gpu->SetRenderState(D3DRENDERSTATE_ZENABLE,TRUE));
    OK(gpu->SetRenderState(D3DRENDERSTATE_ALPHABLENDENABLE,TRUE));
    OK(gpu->SetTextureStageState(0,D3DTSS_COLORARG1,D3DTA_TEXTURE));
    for(int i=0;i<actors;i++){
        OK(gpu->SetTexture(0,taps?mask[i]:light[i]));
        struct P{float x,y,z,nx,ny,nz;DWORD c;float u,v,s,t;};
        float x=-.95f+(i%4)*.5f,y=.9f-(i/4)*.95f;
        P p[]={{x,y,.5f,0,0,1,~0u,0,0},{x+.4f,y,.5f,0,0,1,~0u,1,0},
            {x+.04f,y-.7f,.5f,0,0,1,~0u,0,1},{x+.44f,y-.7f,.5f,0,0,1,~0u,1,1}};
        OK(gpu->DrawPrimitive(D3DPT_TRIANGLESTRIP,0x252,p,4,0));
    }
    OK(gpu->SetTexture(0,nullptr));
    OK(gpu->EndScene());
    auto sync=Clock::now();
    RECT r={340,255,356,271};DDSURFACEDESC2 d={sizeof d};
    OK(screen->Lock(&r,&d,DDLOCK_WAIT|DDLOCK_READONLY,nullptr));
    int value=(*(DWORD*)d.lpSurface)&255;
    OK(screen->Unlock(&r));
    time.sync=ms(sync);time.total=ms(start);
    if(value<45 || value>135){fprintf(stderr,"Shadow readback %d\n",value);exit(3);}
    return time;
}
int main(){
    setup();
    puts("size,actors,search,filter,p50_ms,p95_ms,read_ms,cpu_ms,upload_ms,sync_ms");
    for(int n:{128,256}){
        for(int i=0;i<8;i++){
            light[i]=surface(n,n,DDSCAPS_TEXTURE|DDSCAPS_3DDEVICE,16);
            mask[i]=surface(n,n,DDSCAPS_TEXTURE,16);
        }
        for(int actors:{1,4,8})for(int taps:{0,8,16}){
            std::vector<Timing> results;
            for(int f=-12;f<60;f++){
                auto t=run(actors,n,taps,f);
                if(f>=0)results.push_back(t);
            }
            auto q=[&](double Timing::*field,int index=29){
                std::vector<double> v;for(auto t:results)v.push_back(t.*field);
                std::sort(v.begin(),v.end());return v[index];
            };
            printf("%d,%d,%d,%d,%.4f,%.4f,%.4f,%.4f,%.4f,%.4f\n",n,actors,taps,2*taps,
                q(&Timing::total),q(&Timing::total,56),q(&Timing::read),q(&Timing::filter),q(&Timing::upload),q(&Timing::sync));
            fflush(stdout);
        }
        for(int i=0;i<8;i++){light[i]->Release();mask[i]->Release();}
    }
    gpu->Release();screen->Release();z->Release();dd->Release();
}
