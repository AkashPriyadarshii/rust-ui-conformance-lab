mod dialog;

use dialog::ModalDialog;
use leptos::prelude::*;
use wasm_bindgen::JsCast;

fn main() {
    console_error_panic_hook::set_once();

    let root: web_sys::HtmlElement = document()
        .get_element_by_id("conformance-root")
        .expect("conformance-root element not found in DOM")
        .unchecked_into();

    let _ = root.set_attribute("data-conformance-ready", "true");

    leptos::mount::mount_to(root, || view! { <ModalDialog /> }).forget();
}
