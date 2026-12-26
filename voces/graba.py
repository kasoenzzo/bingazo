"""Graba las frases de los seis presentadores con Gemini 2.5 Pro TTS (versión definitiva, apta para uso comercial).
   Lo ejecuta GitHub (Actions → Grabar las voces). La clave llega como secreto GOOGLE_KEY y no se escribe en ningún sitio.
   graba.py prueba  → una frase por presentador · graba.py todo → las que falten"""
import json, base64, os, subprocess, sys, time, threading, urllib.request, urllib.error, concurrent.futures as cf
AQUI=os.path.dirname(os.path.abspath(__file__)); SAL=os.environ.get('SAL','salida'); MODELO='gemini-2.5-pro-tts'
RAIZ=os.environ.get('RAIZ','https://aiplatform.googleapis.com'); CLAVE=os.environ.get('GOOGLE_KEY','').strip()
T=json.load(open(AQUI+'/textos.json')); modo=sys.argv[1] if len(sys.argv)>1 else 'prueba'
if not CLAVE: sys.exit('Falta el secreto GOOGLE_KEY: Settings → Secrets and variables → Actions → New repository secret')
paso=threading.Semaphore(6); hechas=[0,0.0]; cerrojo=threading.Lock(); parar=threading.Event()
def num(k): return k.lstrip('bp').isdigit() and k[0]=='b'
def pide(v,k,t):
    texto=T['estilo'][v]+(T['bola'] if num(k) else T['otra'])+t.replace('…. ','… ')
    c={"contents":[{"role":"user","parts":[{"text":texto}]}],"generationConfig":{"responseModalities":["AUDIO"],"speechConfig":{"languageCode":"es-ES","voiceConfig":{"prebuiltVoiceConfig":{"voiceName":T['voz'][v]}}}}}
    r=urllib.request.Request(f'{RAIZ}/v1/publishers/google/models/{MODELO}:generateContent',data=json.dumps(c).encode(),headers={'Content-Type':'application/json','x-goog-api-key':CLAVE})
    return base64.b64decode(json.load(urllib.request.urlopen(r,timeout=180))['candidates'][0]['content']['parts'][0]['inlineData']['data'])
def uno(j):
    v,k,t=j; f=f'{SAL}/{v}/{k}.mp3'
    if os.path.exists(f): return j,'ok'
    e=''
    for a in range(7):
        if parar.is_set(): return j,'parado'
        try:
            with paso: d=pide(v,k,t)
            s=len(d)/48000; w=len(t.split())
            if s<w*.17+.3 or s>w*.75+3.5: raise ValueError(f'duración rara: {s:.1f} s para {w} palabras')
            os.makedirs(os.path.dirname(f),exist_ok=True)
            subprocess.run(['ffmpeg','-y','-loglevel','error','-f','s16le','-ar','24000','-ac','1','-i','-','-b:a','128k',f],input=d,check=True)
            with cerrojo: hechas[0]+=1; hechas[1]+=s
            return j,'ok'
        except urllib.error.HTTPError as x:
            e=f'{x.code} '+x.read().decode('utf8','replace').replace(CLAVE,'***')[:400]
            if x.code in(400,401,403,404): parar.set(); return j,e   # la clave o el modelo no valen: no se insiste
        except Exception as x: e=f'{type(x).__name__} {str(x)[:200]}'.replace(CLAVE,'***')
        time.sleep(3+a*8)
    return j,e
J=[(v,k,t) for v in T['textos'] for k,t in T['textos'][v].items() if modo=='todo' or k=='b4']
J.sort(key=lambda j:list(T['textos'][j[0]]).index(j[1]))
with cf.ThreadPoolExecutor(6) as ex: R=list(ex.map(uno,J))
mal=[(f'{j[0]}/{j[1]}',e) for j,e in R if e!='ok']
os.makedirs(SAL,exist_ok=True)
json.dump({'modelo':MODELO,'modo':modo,'pedidas':len(J),'grabadas':hechas[0],'segundos':round(hechas[1]),'fallos':mal[:40]},open(SAL+'/informe.json','w'),ensure_ascii=False,indent=1)
print(open(SAL+"/informe.json").read())
if parar.is_set(): sys.exit("Google ha rechazado la clave o el modelo: mira el informe de arriba")
