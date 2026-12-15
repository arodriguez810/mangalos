// Donde se publica el juego (docs/DISTRIBUCION.md). En orden: el primero es el principal (Cloudflare Pages) y los
// demas, espejos. Cada direccion es una carpeta con `manifest.json` y `packs/`. El lanzador prueba en orden y, si una
// falla a mitad de un paquete, sigue en la siguiente por donde iba.
window.LAUNCHER_CONFIG = {
  // Sin subdominio (el certificado de SmarterASP no lo cubre): el principal es la direccion de Cloudflare Pages, que
  // trae su propio https, y el espejo una carpeta de nombre largo en la web.
  mirrors: ['https://mangalos-descargas.pages.dev/', 'https://mangalos.com/descargasdeljuego/'],
  // El manifiesto (con la huella de cada paquete) sale solo del dominio propio: es lo que decide que paquetes son
  // buenos, asi que no se le pregunta a una direccion que podria no ser nuestra (una de Pages sin crear todavia). Los
  // paquetes pueden venir de cualquier espejo: se comprueban contra esas huellas. Sin manifiesto, se juega lo instalado.
  manifestFrom: ['https://mangalos.com/descargasdeljuego/'],
  website: 'https://mangalos.com/',
  // Lo que dice la web del ultimo lanzador (`launcher`) y donde bajarlo en cada plataforma: si es mas nuevo que este,
  // se pide instalarlo antes de jugar.
  downloads: 'https://mangalos.com/assets/downloads.json',
  // Paquetes que se bajan a la vez.
  parallel: 3,
};
