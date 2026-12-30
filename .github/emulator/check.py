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
    for _ in range(20):
        if len(fields())>1: break
        time.sleep(3)
    f=fields(); tapb(f[0]['b']); sh('input text test.user@example.com'); hide()
    tapb(fields()[1]['b']); sh('input text password123'); hide(); tap('Sign in'); time.sleep(5)
    tap('Skip tutorial'); time.sleep(4); shot('home')

def api_get(path):
    return json.load(urllib.request.urlopen(urllib.request.Request(API+path,headers={'authorization':'Bearer '+t})))
def saved(): return [i['exercise']['name'] for i in api_get(f"/workouts/{w['id']}/exercises")]
def handles(): return sorted((n for n in nodes() if n['desc'].startswith('Move Exercise') and n['b'][3]-n['b'][1]>60),key=lambda n:n['b'][1])
def fixed(): return sorted((n['text'],n['b'][1]) for n in nodes() if n['text'] in ('Exercises','Add exercise') and 230<n['b'][1]<1700)
def mid(b): return (b[1]+b[3])//2
login(); tap('Edit Push'); time.sleep(3)
for _ in range(2): sh('input swipe 700 1400 700 1000 500')
time.sleep(2); shot('start')
count={}
for n in range(36):
    ms=[150,400,1000][n%3]; up=(n//3)%2==1
    hs=handles(); ref=fixed(); tops=[h['b'][1] for h in hs]; sh('logcat -c'); before=saved()
    h=min(hs,key=lambda h:abs(mid(h['b'])-1000)); name=h['desc'][5:]; y=mid(h['b']); x=(h['b'][0]+h['b'][2])//2
    row=tops[1]-tops[0]; i=before.index(name); to=i-1 if up else i+1
    if not 0<=to<len(before): up=not up; to=i-1 if up else i+1
    want=before[:]; want.insert(to,want.pop(i))
    sh(f'input swipe {x} {y} {x} {y+int(row*1.2)*(-1 if up else 1)} {ms}'); time.sleep(1.5)
    after=saved(); still=fixed()==ref; now=handles(); gaps=[b['b'][1]-a['b'][1] for a,b in zip(now,now[1:])]; neat=not gaps or max(gaps)-min(gaps)<12 and [h['desc'][5:] for h in now]==[x for x in after if x in [h['desc'][5:] for h in now]]
    c=count.setdefault(ms,dict(moved=0,wrong=0,unmoved=0,scrolled=0,messy=0))
    c['moved' if after==want else 'unmoved' if after==before else 'wrong']+=1; c['scrolled']+=not still; c['messy']+=not neat
    print(n,ms,'up' if up else 'down',name,'moved' if after==want else after,'' if still else f'SCREEN SCROLLED {ref} {fixed()}','' if neat else 'ROWS MISPLACED '+str([(h['desc'][-1],h['b'][1]) for h in now]),flush=True)
    if after!=want or not still or not neat: print('   y',y,'|'.join(l.split('ReactNativeJS: ')[-1].strip("'") for l in sh('logcat -d -s ReactNativeJS:*').splitlines() if 'DL ' in l),flush=True)
# To the bottom edge, held there: the screen should scroll along until the end of the list
for _ in range(3): sh('input swipe 700 600 700 1400 300')
time.sleep(1); [sh('input swipe 700 1400 700 1000 500') for _ in range(2)]; time.sleep(2)
h=handles()[0]; name=h['desc'][5:]; x=(h['b'][0]+h['b'][2])//2; y=mid(h['b'])
sh(f'input motionevent DOWN {x} {y}'); [sh(f'input motionevent MOVE {x} {y+(1770-y)*k//8}') for k in range(1,9)]
time.sleep(4); shot('edge'); sh(f'input motionevent UP {x} 1770'); time.sleep(2)
print('EDGE', name, 'from', y, saved())
# Outside the handles the list still scrolls
a=[(h['desc'],h['b'][1]) for h in handles()]; sh('input swipe 500 900 500 1200 400'); time.sleep(1.5)
print('SCROLL BESIDE HANDLE', 'works' if [(h['desc'],h['b'][1]) for h in handles()]!=a else 'BROKEN')
shot('end'); print(sh('logcat -d -s ReactNativeJS:* AndroidRuntime:E')[-2000:])
print('RESULT', json.dumps(count))

