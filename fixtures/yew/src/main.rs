mod dialog;

use dialog::ModalDialog;
use yew::prelude::*;

#[function_component(App)]
fn app() -> Html {
    html! {
        <ModalDialog />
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
