mod dialog;
mod tabs;

use dialog::ModalDialog;
use leptos::prelude::*;
use tabs::TabsComponent;
use wasm_bindgen::JsCast;

fn main() {
    console_error_panic_hook::set_once();

    let root: web_sys::HtmlElement = document()
        .get_element_by_id("conformance-root")
        .expect("conformance-root element not found in DOM")
        .unchecked_into();

    let _ = root.set_attribute("data-conformance-ready", "true");

    let search = web_sys::window()
        .and_then(|w| w.location().search().ok())
        .unwrap_or_default();

    let is_tabs = search.contains("pattern=tabs-automatic") || search.contains("pattern=tabs");

    leptos::mount::mount_to(root, move || {
        view! {
            {if is_tabs {
                view! { <TabsComponent /> }.into_any()
            } else {
                view! { <ModalDialog /> }.into_any()
            }}
        }
    })
    .forget();
}
