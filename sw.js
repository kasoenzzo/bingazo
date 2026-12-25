/* La app se ha mudado a la carpeta public: este archivo solo retira la versión antigua */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.registration.unregister()));
