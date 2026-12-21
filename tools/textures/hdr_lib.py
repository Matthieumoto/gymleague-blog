import numpy as np
def lire_hdr(chemin):
    """Lit un .hdr RGBE (RLE neuf ou plat) en tableau float32 h x l x 3."""
    b=open(chemin,'rb').read(); fin=b.index(b'\n\n')+2; nl=b.index(b'\n',fin)
    t=b[fin:nl].split(); assert t[0]==b'-Y' and t[2]==b'+X'
    h,l=int(t[1]),int(t[3]); assert 0<h<=4096 and 0<l<=8192
    p=nl+1; im=np.zeros((h,l,4),np.uint8)
    for y in range(h):
        assert b[p]==2 and b[p+1]==2 and (b[p+2]<<8|b[p+3])==l; p+=4
        for c in range(4):
            x=0
            while x<l:
                n=b[p]; p+=1
                if n>128: n-=128; im[y,x:x+n,c]=b[p]; p+=1
                else: im[y,x:x+n,c]=np.frombuffer(b,np.uint8,n,p); p+=n
                x+=n
    e=im[...,3].astype(np.int32)
    f=np.where(e>0,np.ldexp(1.0,e-136),0.0)
    return (im[...,:3].astype(np.float32)*f[...,None]).astype(np.float32)
def srgb(x): x=np.clip(x,0,1); return np.where(x<=.0031308,12.92*x,1.055*x**(1/2.4)-.055)
def lin(v): return np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4)
def ecrire_ppm(chemin,u8): h,l,_=u8.shape; open(chemin,'wb').write(b'P6\n%d %d\n255\n'%(l,h)+u8.tobytes())
def moyenne_sphere(a):
    """Moyenne pondérée par l'angle solide."""
    h=a.shape[0]; w=np.sin((np.arange(h)+.5)/h*np.pi); return (a*w[:,None,None]).sum((0,1))/(w.sum()*a.shape[1])
