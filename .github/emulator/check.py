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
ex=[call('/exercises',{'name':f'Exercise {i}','muscle_target':'Chest'},t) for i in range(1,5)]
w=call('/workouts',{'name':'Push','color':'blue','rest_timer_enabled':True,'rest_timer_seconds':90},t)
for i,e in enumerate(ex): call(f"/workouts/{w['id']}/exercises",{'exercise_id':e['id'],'position':i,'target_sets':3},t)

sh('settings put secure show_ime_with_hard_keyboard 1')
print(adb('install','-r',sys.argv[1])); sh(f'monkey -p {PKG} -c android.intent.category.LAUNCHER 1'); time.sleep(12)

def login():
    f=fields(); tapb(f[0]['b']); sh('input text test.user@example.com'); hide()
    tapb(fields()[1]['b']); verify('login-password'); sh('input text password123'); hide(); tap('Sign in'); time.sleep(5)
    tap('Skip tutorial'); time.sleep(4); shot('home')
def lowest(name):
    tapb(max(fields(),key=lambda n:n['b'][3])['b']); verify(name)
def edit():
    tap('Edit Push'); time.sleep(3); down(); lowest('edit-workout-rest-timer'); hide()
    sh('input swipe 540 450 540 1450 200'); sh('input swipe 540 450 540 1450 200'); down(1)
    tap('Add exercise'); time.sleep(3)
    lowest('picker-new-exercise'); sh('input text curl'); verify('picker-while-typing'); hide()
    tap('Done'); sh('input keyevent 4'); time.sleep(3)
def session():
    tap('Begin'); time.sleep(5); down(); shot('session-bottom')
    lowest('session-last-set'); sh('input text 12'); verify('session-while-typing')
    # Move to a field that is higher up while the keyboard stays open, then hide it
    top=ime(); f=[n for n in fields() if not n['focus'] and n['b'][3]<(top or 9999)]
    if f: tapb(f[0]['b']); verify('session-next-field')
    hide(); shot('session-keyboard-gone'); sh('input keyevent 4'); time.sleep(3)
def profile():
    tap('Profile'); time.sleep(2); tap('Friends'); tap('Find by code'); lowest('profile-friend-code'); hide()
for n,f in [('login',login),('edit',edit),('session',session),('profile',profile)]: step(n,f)
print('\nRESULTS'); [print(*r,sep=' | ') for r in results]
