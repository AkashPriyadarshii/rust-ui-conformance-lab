mod dialog;
mod tabs;

use dialog::ModalDialog;
use tabs::TabsComponent;
use yew::prelude::*;

#[function_component(App)]
fn app() -> Html {
    let search = web_sys::window()
        .and_then(|w| w.location().search().ok())
        .unwrap_or_default();

    let is_tabs = search.contains("pattern=tabs-automatic") || search.contains("pattern=tabs");

    html! {
        if is_tabs {
            <TabsComponent />
        } else {
            <ModalDialog />
        }
    }
}

fn main() {
    let window = web_sys::window().expect("global window not found");
    let document = window.document().expect("document not found");
    let root = document
        .get_element_by_id("conformance-root")
        .expect("conformance-root not found");

    let _ = root.set_attribute("data-conformance-ready", "true");

    yew::Renderer::<App>::with_root(root).render();
}
