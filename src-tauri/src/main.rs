mod workspace;
use std::{
    io::{BufRead, BufReader},
    process::{Command, Stdio},
    sync::mpsc,
    time::Duration,
};
use tauri::{
    Manager, WebviewUrl, WebviewWindowBuilder,
    menu::{MenuBuilder, MenuItem, SubmenuBuilder},
};
use tauri_plugin_dialog::DialogExt;
use workspace::{Action, Workspace};

enum Event {
    Message(Action),
    Menu(String),
    Exit,
}
#[tauri::command]
fn workspace(data: Action, tx: tauri::State<mpsc::Sender<Event>>) {
    let _ = tx.send(Event::Message(data));
}
fn menu(app: &tauri::App) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    let item =
        |id: &str, label: &str, key: &str| MenuItem::with_id(app, id, label, true, Some(key));
    let file = SubmenuBuilder::new(app, "File")
        .item(&item("new", "New Tab", "Cmd+N")?)
        .item(&item("open", "Open…", "Cmd+O")?)
        .text("examples", "Open Examples")
        .separator()
        .item(&item("save", "Save", "Cmd+S")?)
        .item(&item("saveAs", "Save As…", "Cmd+Shift+S")?)
        .item(&item("close", "Close Tab", "Cmd+W")?)
        .build()?;
    let edit = SubmenuBuilder::new(app, "Edit")
        .undo()
        .redo()
        .cut()
        .copy()
        .paste()
        .select_all()
        .build()?;
    let view = SubmenuBuilder::new(app, "View")
        .item(&item("in", "Zoom In", "Cmd+Equal")?)
        .item(&item("out", "Zoom Out", "Cmd+Minus")?)
        .item(&item("reset", "Actual Size", "Cmd+0")?)
        .build()?;
    let window = SubmenuBuilder::new(app, "Window")
        .minimize()
        .close_window()
        .item(&item("next", "Next Tab", "Cmd+Alt+Right")?)
        .item(&item("prev", "Previous Tab", "Cmd+Alt+Left")?)
        .build()?;
    MenuBuilder::new(app)
        .item(&SubmenuBuilder::new(app, "Playground").quit().build()?)
        .items(&[&file, &edit, &view, &window])
        .build()
}
fn main() {
    let (tx, rx) = mpsc::channel();
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(tx.clone())
        .invoke_handler(tauri::generate_handler![workspace])
        .setup(move |app| {
            let root = app.path().resource_dir()?;
            let home = app.path().app_data_dir()?;
            std::fs::create_dir_all(&home)?;
            let examples = std::env::args().any(|s| s == "--examples");
            let file = home.join(if examples {
                "examples.json"
            } else {
                "session.json"
            });
            let mut state = Workspace::restore(&file)?;
            let mut child = Command::new(root.join("node"))
                .arg(root.join("desktop/server.js"))
                .current_dir(app.path().home_dir()?)
                .env(
                    "PATH",
                    format!("{}/.venv/bin:/usr/bin:/bin", root.display()),
                )
                .env("PYTHONDONTWRITEBYTECODE", "1")
                .env("PYTHONNOUSERSITE", "1")
                .stdin(Stdio::piped())
                .stdout(Stdio::piped())
                .spawn()?;
            let mut address = String::new();
            BufReader::new(child.stdout.take().unwrap()).read_line(&mut address)?;
            let url = tauri::Url::parse(address.trim())?;
            if url.host_str() != Some("127.0.0.1") {
                return Err("Local server failed".into());
            }
            app.add_capability(
                tauri::ipc::CapabilityBuilder::new("editor")
                    .window("main")
                    .local(false)
                    .remote(url.to_string())
                    .permission("allow-workspace"),
            )?;
            app.set_menu(menu(app)?)?;
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url.clone()))
                .title("Multi-language Playground")
                .inner_size(1180., 780.)
                .on_navigation(move |target| target == &url)
                .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
                .initialization_script(include_str!("bridge.js"))
                .build()?;
            let menus = tx.clone();
            window.on_menu_event(move |_, event| {
                let _ = menus.send(Event::Menu(event.id().0.clone()));
            });
            let thread = std::thread::spawn(move || {
                let mut dirty = false;
                loop {
                    let event = if dirty {
                        rx.recv_timeout(Duration::from_millis(300)).ok()
                    } else {
                        rx.recv().ok()
                    };
                    dirty = event.is_some();
                    let result = match event {
                        Some(Event::Message(data)) => state.message(&window, data, examples),
                        Some(Event::Menu(id)) => state.menu(&window, &id),
                        Some(Event::Exit) => {
                            let saved = state.persist(&file);
                            let _ = child.kill();
                            let _ = child.wait();
                            return saved.map_err(|e| e.to_string());
                        }
                        None => state.persist(&file),
                    };
                    if let Err(error) = result {
                        window.dialog().message(error.to_string()).show(|_| {});
                    }
                }
            });
            app.manage(std::sync::Mutex::new(Some(thread)));
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Could not launch the playground");
    app.run(|app, event| {
        if matches!(event, tauri::RunEvent::Exit) {
            let _ = app.state::<mpsc::Sender<Event>>().send(Event::Exit);
            type Worker = std::sync::Mutex<Option<std::thread::JoinHandle<Result<(), String>>>>;
            if let Some(worker) = app.state::<Worker>().lock().unwrap().take() {
                if let Ok(Err(error)) = worker.join() {
                    eprintln!("{error}")
                }
            }
        }
    });
}
