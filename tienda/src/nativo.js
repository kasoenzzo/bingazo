/* Lo que hace el móvil y no una web: vibración, compartir, pantalla encendida y botón atrás.
   Se compila a www/lib/nativo.js. En un navegador normal no hace nada: window.NATIVO queda sin definir. */
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { KeepAwake } from '@capacitor-community/keep-awake';

const nada = () => {};
const espera = ms => new Promise(r => setTimeout(r, ms));
const golpe = style => Haptics.impact({ style }).catch(nada);
const aviso = type => Haptics.notification({ type }).catch(nada);

const VIBRA = {
  bola: () => golpe(ImpactStyle.Medium),
  marca: () => golpe(ImpactStyle.Light),
  mia: async () => { golpe(ImpactStyle.Medium); await espera(110); golpe(ImpactStyle.Heavy); },
  una: async () => { for (let i = 0; i < 3; i++) { golpe(ImpactStyle.Heavy); await espera(150); } },
  premio: async () => { aviso(NotificationType.Success); for (let i = 0; i < 4; i++) { await espera(170); golpe(ImpactStyle.Heavy); } },
  falso: () => aviso(NotificationType.Error)
};

const base64 = blob => new Promise((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1]);
  r.onerror = () => no(r.error);
  r.readAsDataURL(blob);
});

let encendida = false;

if (Capacitor.isNativePlatform()) {
  window.NATIVO = {
    plataforma: Capacitor.getPlatform(),
    vibra(tipo) { const f = VIBRA[tipo]; if (f) f(); },
    /* comparte texto y, si lo hay, un archivo { nombre, blob }. Devuelve false si la persona cancela */
    async comparte({ texto, archivo }) {
      const o = { dialogTitle: 'Bingazo' };
      if (texto) o.text = texto;
      if (archivo) {
        const { uri } = await Filesystem.writeFile({ path: archivo.nombre, data: await base64(archivo.blob), directory: Directory.Cache });
        o.files = [uri];
      }
      try { await Share.share(o); return true; } catch (e) { if (/cancel/i.test(String(e && e.message))) return false; throw e; }
    },
    despierto(si) { if (si === encendida) return; encendida = si; (si ? KeepAwake.keepAwake() : KeepAwake.allowSleep()).catch(nada); },
    atras(f) { App.addListener('backButton', f); },
    alVolver(f) { App.addListener('resume', f); },
    sal() { App.minimizeApp().catch(nada); }
  };
}
