// Sin ventana de consola en Windows (en release).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // WebKitGTK con el renderizador DMA-BUF se queda en blanco o congelado con varios drivers (NVIDIA, Wayland): es la
    // causa mas comun de "se queda cargando" en Linux. Sin el, pinta por el camino de siempre. Quien la ponga a mano manda.
    #[cfg(target_os = "linux")]
    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }
    mangalos_lib::run()
}
