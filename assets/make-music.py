# Faheem AI Studio ka apna bana hua CC0 loop (math se, kisi aur ki recording nahi)
import wave, math, struct, random
SR=22050; BPM=96; beat=60/BPM; bars=8; L=int(SR*beat*4*bars)
buf=[0.0]*L
def note(t0,f,dur,amp,kind):
    s=int(t0*SR); n=int(dur*SR)
    for i in range(n):
        if s+i>=L: break
        t=i/SR
        if kind=='mallet': v=(math.sin(2*math.pi*f*t)+0.3*math.sin(2*math.pi*f*4*t)*math.exp(-t*20))*math.exp(-t*5)
        else: v=math.sin(2*math.pi*f*t)*min(1,t*4)*min(1,(dur-t)*4)
        buf[s+i]+=amp*v
C=261.63
def hz(semi): return C*2**(semi/12)
chords=[[0,4,7],[9,12,16],[5,9,12],[7,11,14]]  # C Am F G
mel=[0,4,7,4, 9,7,4,2, 0,2,4,7, 5,4,2,0]
random.seed(7)
for bar in range(bars):
    ch=chords[bar%4]
    for k in ch: note(bar*4*beat,hz(k-12),4*beat,0.05,'pad')
    for b in range(4):
        idx=(bar*4+b)%len(mel)
        note((bar*4+b)*beat,hz(mel[idx]+12),beat*1.5,0.18,'mallet')
        if b%2==1: note((bar*4+b+0.5)*beat,hz(ch[(b//2)%3]+12),beat,0.08,'mallet')
m=max(abs(x) for x in buf)
w=wave.open('loop.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
w.writeframes(b''.join(struct.pack('<h',int(x/m*0.8*32767)) for x in buf)); w.close()
