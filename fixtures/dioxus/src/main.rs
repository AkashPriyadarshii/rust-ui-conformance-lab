mod dialog;

use dialog::ModalDialog;
use dioxus::prelude::*;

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

    rsx! {
        ModalDialog {}
    }
}
