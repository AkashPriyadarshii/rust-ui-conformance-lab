mod dialog;
mod tabs;

use dialog::ModalDialog;
use dioxus::prelude::*;
use tabs::TabsComponent;

fn main() {
    dioxus::launch(App);
}

#[component]
fn App() -> Element {
    use_effect(|| {
        if let Some(window) = web_sys::window() {
            if let Some(doc) = window.document() {
                if let Some(root) = doc.get_element_by_id("conformance-root") {
                    let _ = root.set_attribute("data-conformance-ready", "true");
                }
            }
        }
    });

    let search = web_sys::window()
        .and_then(|w| w.location().search().ok())
        .unwrap_or_default();

    let is_tabs = search.contains("pattern=tabs-automatic") || search.contains("pattern=tabs");

    rsx! {
        if is_tabs {
            TabsComponent {}
        } else {
            ModalDialog {}
        }
    }
}
