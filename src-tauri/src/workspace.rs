use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
};
use tauri::WebviewWindow;
use tauri_plugin_dialog::{
    DialogExt, MessageDialogButtons as Buttons, MessageDialogResult as Answer,
};
type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Tab {
    id: String,
    name: String,
    path: Option<PathBuf>,
    text: String,
    saved: String,
    language: String,
    position: String,
    cursor: usize,
    scroll_top: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    split: Option<u32>,
}
impl Tab {
    fn new(name: String, text: String) -> Self {
        Self {
            id: uuid::Uuid::new_v4().to_string(),
            name,
            text,
            saved: String::new(),
            path: None,
            language: "python".into(),
            position: "line".into(),
            cursor: 0,
            scroll_top: None,
            split: None,
        }
    }
    fn attach(&mut self, path: PathBuf) {
        self.name = path
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned();
        self.language = match path
            .extension()
            .unwrap_or_default()
            .to_ascii_lowercase()
            .to_str()
        {
            Some("js" | "mjs" | "cjs") => "javascript",
            _ => "python",
        }
        .into();
        self.path = Some(path);
        self.saved = self.text.clone();
    }
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "lowercase")]
pub enum Action {
    Ready {
        example: String,
    },
    New,
    Next,
    Previous,
    ZoomIn,
    Select {
        id: String,
    },
    Close {
        id: String,
    },
    Edit {
        id: String,
        text: String,
        position: String,
    },
    Scroll {
        id: String,
        top: f64,
    },
    Cursor {
        id: String,
        cursor: usize,
    },
    Navigate {
        id: String,
        cursor: usize,
    },
    Resize {
        id: String,
        width: u32,
    },
}
#[derive(Serialize, Deserialize, Default)]
pub struct Workspace {
    tabs: Vec<Tab>,
    active: usize,
    #[serde(skip)]
    example: String,
    #[serde(skip)]
    zoom: i32,
}
fn write(path: &Path, bytes: &[u8]) -> Result<()> {
    let mut tmp = tempfile::NamedTempFile::new_in(path.parent().ok_or("No folder")?)?;
    tmp.write_all(bytes)?;
    tmp.persist(path)?;
    Ok(())
}
impl Workspace {
    pub fn restore(path: &Path) -> Result<Self> {
        if !path.try_exists()? {
            return Ok(Self::default());
        }
        let state: Self = serde_json::from_slice(&fs::read(path)?)?;
        if state.active >= state.tabs.len() {
            return Err("Invalid workspace".into());
        }
        Ok(state)
    }
    pub fn persist(&self, path: &Path) -> Result<()> {
        if !self.tabs.is_empty() {
            write(path, &serde_json::to_vec(self)?)?
        }
        Ok(())
    }
    fn create(&mut self, examples: bool) {
        let mut n = 1;
        while self
            .tabs
            .iter()
            .any(|t| t.name == format!("Untitled {n}.playground"))
        {
            n += 1
        }
        let tab = if examples {
            Tab::new("Examples.playground".into(), self.example.clone())
        } else {
            Tab::new(format!("Untitled {n}.playground"), String::new())
        };
        self.active = self.tabs.len();
        self.tabs.push(tab);
    }
    fn show(&self, w: &WebviewWindow) -> Result<()> {
        w.set_title(&format!(
            "{} — Multi-language Playground",
            self.tabs[self.active].name
        ))?;
        let mut session = serde_json::to_value(self)?;
        for (i, tab) in self.tabs.iter().enumerate() {
            let row = &mut session["tabs"][i];
            row["dirty"] = (tab.saved != tab.text).into();
            if i != self.active {
                let fields = row.as_object_mut().unwrap();
                fields.remove("text");
                fields.remove("saved");
            }
        }
        w.eval(format!("window.showWorkspace({session})"))?;
        Ok(())
    }
    fn save(&mut self, w: &WebviewWindow, index: usize, as_new: bool) -> Result<bool> {
        let tab = &mut self.tabs[index];
        let mut path = tab.path.clone().filter(|_| !as_new);
        if path.is_none() {
            let name = if tab.path.is_none() && tab.text.contains("# [JavaScript]") {
                "Mixed.playground"
            } else {
                &tab.name
            };
            let Some(chosen) = w.dialog().file().set_file_name(name).blocking_save_file() else {
                return Ok(false);
            };
            path = Some(chosen.into_path()?);
        }
        let path = path.unwrap();
        if self
            .tabs
            .iter()
            .enumerate()
            .any(|(i, t)| i != index && t.path.as_ref() == Some(&path))
        {
            return Err("This file is already open in another tab.".into());
        }
        let tab = &mut self.tabs[index];
        if tab.path.as_ref() == Some(&path)
            && fs::read_to_string(&path).ok().as_ref() != Some(&tab.saved)
            && !w
                .dialog()
                .message("The file changed on disk. Replace it with your edits?")
                .buttons(Buttons::OkCancelCustom("Replace".into(), "Cancel".into()))
                .blocking_show()
        {
            return Ok(false);
        }
        write(&path, tab.text.as_bytes())?;
        tab.attach(path);
        Ok(true)
    }
    fn close(&mut self, w: &WebviewWindow, index: usize) -> Result<()> {
        let tab = &self.tabs[index];
        if tab.saved != tab.text {
            let choice = w
                .dialog()
                .message(format!("Save changes to {}?", tab.name))
                .buttons(Buttons::YesNoCancelCustom(
                    "Save".into(),
                    "Discard".into(),
                    "Cancel".into(),
                ))
                .blocking_show_with_result();
            match choice {
                Answer::Custom(label) if label == "Save" => {
                    if !self.save(w, index, false)? {
                        return Ok(());
                    }
                }
                Answer::Custom(label) if label == "Discard" => {}
                _ => return Ok(()),
            }
        }
        self.tabs.remove(index);
        if self.tabs.is_empty() {
            self.create(false)
        } else if index < self.active || self.active == self.tabs.len() {
            self.active -= 1
        }
        Ok(())
    }
    pub fn menu(&mut self, w: &WebviewWindow, id: &str) -> Result<()> {
        if self.tabs.is_empty() {
            return Ok(());
        }
        match id {
            "new" => self.create(false),
            "examples" => self.create(true),
            "open" => {
                if let Some(files) = w
                    .dialog()
                    .file()
                    .set_title("Open and Run — Only open trusted files. Code runs automatically.")
                    .blocking_pick_files()
                {
                    for file in files {
                        let path = file.into_path()?;
                        if let Some(i) = self
                            .tabs
                            .iter()
                            .position(|t| t.path.as_ref() == Some(&path))
                        {
                            self.active = i
                        } else {
                            let mut tab = Tab::new(String::new(), fs::read_to_string(&path)?);
                            tab.attach(path);
                            self.active = self.tabs.len();
                            self.tabs.push(tab)
                        }
                    }
                }
            }
            "save" | "saveAs" => {
                self.save(w, self.active, id == "saveAs")?;
            }
            "close" => self.close(w, self.active)?,
            "next" => self.active = (self.active + 1) % self.tabs.len(),
            "prev" => self.active = (self.active + self.tabs.len() - 1) % self.tabs.len(),
            "in" | "out" | "reset" => {
                self.zoom = match id {
                    "in" => self.zoom + 1,
                    "out" => self.zoom - 1,
                    _ => 0,
                }
                .clamp(-5, 20);
                w.set_zoom(1. + f64::from(self.zoom) / 10.)?;
                return Ok(());
            }
            _ => return Ok(()),
        }
        self.show(w)
    }
    pub fn message(&mut self, w: &WebviewWindow, event: Action, examples: bool) -> Result<()> {
        use Action::*;
        let index = |id: String| {
            self.tabs
                .iter()
                .position(|t| t.id == id)
                .ok_or("Tab closed")
        };
        match event {
            Ready { example } => {
                self.example = example;
                if self.tabs.is_empty() {
                    self.create(examples)
                }
            }
            Next => return self.menu(w, "next"),
            Previous => return self.menu(w, "prev"),
            ZoomIn => return self.menu(w, "in"),
            New => self.create(false),
            Select { id } => self.active = index(id)?,
            Close { id } => self.close(w, index(id)?)?,
            Navigate { id, cursor } => {
                self.active = index(id)?;
                self.tabs[self.active].cursor = cursor;
                self.tabs[self.active].scroll_top = None
            }
            Edit { id, text, position } => {
                let i = index(id)?;
                self.tabs[i].text = text;
                self.tabs[i].position = position;
                return Ok(());
            }
            Resize { id, width } => {
                let i = index(id)?;
                self.tabs[i].split = Some(width);
                return Ok(());
            }
            Scroll { id, top } => {
                let i = index(id)?;
                self.tabs[i].scroll_top = Some(top);
                return Ok(());
            }
            Cursor { id, cursor } => {
                let i = index(id)?;
                self.tabs[i].cursor = cursor;
                return Ok(());
            }
        }
        self.show(w)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saving_a_script_sets_its_language_and_clean_text() {
        for (name, language) in [
            ("hello.py", "python"),
            ("hello.mjs", "javascript"),
            ("hello.JS", "javascript"),
        ] {
            let mut tab = Tab::new("Draft".into(), "42".into());
            tab.attach(name.into());
            assert_eq!(tab.language, language);
            assert_eq!(tab.saved, "42");
            assert_eq!(tab.name, name);
        }
    }

    #[test]
    fn reopening_preserves_the_active_draft_and_caret() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("workspace.json");
        let mut state = Workspace::default();
        state.create(false);
        state.create(false);
        state.tabs[1].text = "6 * 7".into();
        state.tabs[1].cursor = 3;
        state.persist(&path).unwrap();
        let restored = Workspace::restore(&path).unwrap();
        assert_eq!(restored.active, 1);
        assert_eq!(restored.tabs[1].text, "6 * 7");
        assert_eq!(restored.tabs[1].cursor, 3);
    }
}
