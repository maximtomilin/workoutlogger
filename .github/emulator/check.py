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

def login():
    f=fields(); tapb(f[0]['b']); sh('input text test.user@example.com'); hide()
    tapb(fields()[1]['b']); verify('login-password'); sh('input text password123'); hide(); tap('Sign in'); time.sleep(5)
    tap('Skip tutorial'); time.sleep(4); shot('home')
def lowest(name):
    tapb(max(fields(),key=lambda n:n['b'][3])['b']); verify(name)
def order():
    return [n['text'] for n in sorted((n for n in nodes() if re.fullmatch(r'Exercise \d',n['text'])),key=lambda n:n['b'][1])]
def check(name,ok,info): results.append((name,'ok' if ok else 'WRONG',info)); print(*results[-1],flush=True)
def handles(): return [n for n in nodes() if n['desc'].startswith('Move Exercise')]
def mid(b): return (b[1]+b[3])//2
def drag(b,y,hold):
    x=(b[0]+b[2])//2; y0=mid(b); sh(f'input motionevent DOWN {x} {y0}')
    for i in range(1,11): sh(f'input motionevent MOVE {x} {y0+(y-y0)*i//10}')
    time.sleep(hold); held=order(); sh(f'input motionevent UP {x} {y}'); time.sleep(3); return held
def edit():
    tap('Edit Push'); time.sleep(3)
    for i in range(10):
        down(9 if i==0 else 2); lowest(f'rest-timer-{i+1}'); hide(); time.sleep(1); print('  after hiding:',[n['b'] for n in fields()][-1:],flush=True)
    for _ in range(9): sh('input swipe 540 450 540 1450 200')
    time.sleep(2); down(1); time.sleep(1)
    for y,hold in [(None,0),(1500,0),(1700,4),(1780,4)]:
        before=order(); h=handles(); name=h[0]['desc'][5:]; hb=h[0]['b']
        step=h[1]['b'][1]-hb[1]; to=y or mid(hb)+step*3//2
        held=drag(hb,to,hold); a=order()
        print(f'drag {name} {mid(hb)}->{to} hold {hold}: before {before} held {held} after {a}',flush=True)
        print('  api:',subprocess.run('grep -c exercise-order /tmp/api.log',shell=True,capture_output=True,text=True).stdout.strip(),flush=True)
        shot('drag')
    print(sh('logcat -d -s ReactNativeJS:* AndroidRuntime:E')[-3000:],flush=True)
    sh('input keyevent 4'); time.sleep(2); tap('Edit Push'); time.sleep(3)
    down(9); tap('Add exercise'); time.sleep(3)
    lowest('picker-new-exercise'); sh('input text curl'); verify('picker-while-typing'); hide()
    tap('Done'); sh('input keyevent 4'); time.sleep(3)
def dialogs():
    tap('New folder'); time.sleep(2); lowest('folder-name'); hide(); tap('Cancel'); time.sleep(2)
    tap('New workout'); time.sleep(3); tap('Custom color'); time.sleep(2); lowest('color-code'); hide(); tap('Cancel'); time.sleep(2)
    sh('input keyevent 4'); time.sleep(3)
    tap('Exercises'); time.sleep(3); tap('Edit Exercise 1'); time.sleep(2); lowest('edit-exercise-name'); hide(); tap('Cancel'); time.sleep(2)
def session():
    tap('Begin'); time.sleep(5); down(12); shot('session-bottom')
    lowest('session-last-set'); sh('input text 12'); verify('session-while-typing')
    # Move to a field that is higher up while the keyboard stays open, then hide it
    top=ime(); f=[n for n in fields() if not n['focus'] and n['b'][3]<(top or 9999)]
    if f: tapb(f[0]['b']); verify('session-next-field')
    hide(); shot('session-keyboard-gone'); sh('input keyevent 4'); time.sleep(3)
def profile():
    tap('Profile'); time.sleep(2); tap('Friends'); tap('Find by code'); lowest('profile-friend-code'); hide()
for n,f in [('login',login),('edit',edit),('session',session),('dialogs',dialogs),('profile',profile)]: step(n,f)
print('\nRESULTS'); [print(*r,sep=' | ') for r in results]
