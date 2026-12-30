import json, os, re, subprocess, sys, time, traceback, urllib.request
import xml.etree.ElementTree as ET
API='http://127.0.0.1:3000/api'; PKG='com.maximtomilin.workoutlogger'
os.makedirs('shots',exist_ok=True)
def adb(*a):
    return subprocess.run(['adb',*a],capture_output=True,text=True,timeout=90).stdout
def sh(c): return adb('shell',c)
def call(path,body,token=None):
    r=urllib.request.Request(API+path,json.dumps(body).encode(),{'content-type':'application/json',**({'authorization':'Bearer '+token} if token else {})})
    return json.load(urllib.request.urlopen(r))
def shot(n): open(f'shots/{n}.png','wb').write(subprocess.run(['adb','exec-out','screencap','-p'],capture_output=True).stdout)
def nodes():
    for _ in range(5):
        sh('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml'); x=sh('cat /sdcard/u.xml')
        if x.startswith('<?xml'):
            out=[]
            for n in ET.fromstring(x.strip()).iter('node'):
                b=list(map(int,re.findall(r'-?\d+',n.get('bounds'))))
                out.append(dict(cls=n.get('class'),text=n.get('text') or '',desc=n.get('content-desc') or '',b=b,focus=n.get('focused')=='true',pkg=n.get('package')))
            return out
        time.sleep(1)
    raise RuntimeError('no ui dump')
def tapb(b): sh(f'input tap {(b[0]+b[2])//2} {(b[1]+b[3])//2}'); time.sleep(2)
def find(t,last=False,tries=8):
    for _ in range(tries):
        m=[n for n in nodes() if n['text']==t or n['desc']==t]
        if m: return m[-1 if last else 0]
        time.sleep(2)
    raise RuntimeError('not on screen: '+t)
def tap(t,last=False): tapb(find(t,last)['b'])
def fields(): return [n for n in nodes() if n['cls'].endswith('EditText') and n['b'][3]>n['b'][1]]
def ime():
    d=sh('dumpsys window'); m=re.search(r'type=ime[^\n]*?frame=\[(\d+),(\d+)\]\[(\d+),(\d+)\][^\n]*?visible=true',d)
    return int(m.group(2)) if m else None
def hide():
    if ime(): sh('input keyevent 4'); time.sleep(1.5)
def down(n=5):
    for _ in range(n): sh('input swipe 540 1450 540 450 250')
    time.sleep(2)
results=[]
def verify(name):
    time.sleep(1.5); shot(name); top=ime(); f=[n for n in fields() if n['focus']]
    if not top or not f: results.append((name,'UNKNOWN',f'keyboard={top} focused={f}'))
    else:
        b=f[0]['b']; results.append((name,'visible' if b[3]<=top and b[1]>0 and b[3]-b[1]>60 else 'COVERED',f'field {b[1]}-{b[3]}, keyboard from {top}'))
    print(*results[-1],flush=True)
def step(name,fn):
    try: fn()
    except Exception as e:
        traceback.print_exc(); shot('error-'+name); results.append((name,'ERROR',str(e)))
        print(*results[-1],flush=True)

a=call('/auth/register',{'email':'test.user@example.com','password':'password123'}); t=a['access_token']
ex=[call('/exercises',{'name':f'Exercise {i}','muscle_target':'Chest'},t) for i in range(1,9)]
w=call('/workouts',{'name':'Push','color':'blue','rest_timer_enabled':True,'rest_timer_seconds':90},t)
for i,e in enumerate(ex): call(f"/workouts/{w['id']}/exercises",{'exercise_id':e['id'],'position':i,'target_sets':3},t)

sh('settings put secure show_ime_with_hard_keyboard 1')
print(adb('install','-r',sys.argv[1])); sh(f'pm grant {PKG} android.permission.POST_NOTIFICATIONS'); sh(f'monkey -p {PKG} -c android.intent.category.LAUNCHER 1'); time.sleep(12)


def ready(tries):
    for _ in range(tries):
        if len(fields())>1: return True
        time.sleep(3)
    return False
bad=0
for n in range(12):
    ok=ready(20 if n==0 else 8)
    print('START',n,'ok' if ok else 'NO LOGIN SCREEN',flush=True)
    if not ok:
        bad+=1; print([ (x['pkg'],x['text'] or x['desc']) for x in nodes() if x['text'] or x['desc']])
        print('pid',sh('pidof '+PKG)); print(sh('dumpsys activity activities | grep -E "ResumedActivity|mCurrentFocus"'))
        print(sh('logcat -d -b crash')[-3000:]); print(sh('logcat -d *:W | grep -iE "am_anr|ANR in|FATAL|workoutlogger|ReactNative|draghandle" | tail -40')[-5000:],flush=True)
    sh('am force-stop '+PKG); time.sleep(1); sh('logcat -c'); sh(f'monkey -p {PKG} -c android.intent.category.LAUNCHER 1'); time.sleep(5)
print('RESULT bad starts',bad)
