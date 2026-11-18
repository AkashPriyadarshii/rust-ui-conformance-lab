use dioxus::prelude::*;
use wasm_bindgen::JsCast;

fn focus_selector(selector: &str) {
    if let Some(window) = web_sys::window() {
        if let Some(doc) = window.document() {
            if let Ok(Some(element)) = doc.query_selector(selector) {
                if let Ok(html_element) = element.dyn_into::<web_sys::HtmlElement>() {
                    let _ = html_element.focus();
                }
            }
        }
    }
}

fn request_focus(selector: &'static str) {
    if let Some(window) = web_sys::window() {
        let cb = wasm_bindgen::closure::Closure::once_into_js(move || {
            focus_selector(selector);
        });
        let _ = window.request_animation_frame(cb.as_ref().unchecked_ref());
    }
}

#[component]
pub fn ModalDialog() -> Element {
    let mut is_open = use_signal(|| false);

    use_effect(move || {
        let open = is_open();
        if let Some(window) = web_sys::window() {
            if let Some(doc) = window.document() {
                if let Some(root) = doc.get_element_by_id("conformance-root") {
                    let _ = root.set_attribute("data-conformance-ready", "true");
                }
                if let Some(bg) = doc.get_element_by_id("background-content") {
                    if open {
                        let _ = bg.set_attribute("inert", "");
                        let _ = bg.set_attribute("aria-hidden", "true");
                    } else {
                        let _ = bg.remove_attribute("inert");
                        let _ = bg.remove_attribute("aria-hidden");
                    }
                }
            }
        }
    });

    let on_keydown = move |ev: KeyboardEvent| {
        if !is_open() {
            return;
        }

        let key = ev.key();
        if key == Key::Escape {
            ev.prevent_default();
            is_open.set(false);
            request_focus("[data-conformance-role='trigger']");
            return;
        }

        if key == Key::Tab {
            if let Some(window) = web_sys::window() {
                if let Some(doc) = window.document() {
                    let active = doc.active_element();
                    let first = doc.query_selector("[data-conformance-role='first-field']").ok().flatten();
                    let last = doc.query_selector("[data-conformance-role='close']").ok().flatten();

                    if let (Some(active_el), Some(first_el), Some(last_el)) = (active, first, last) {
                        let active_node: &web_sys::Node = active_el.as_ref();
                        let first_node: &web_sys::Node = first_el.as_ref();
                        let last_node: &web_sys::Node = last_el.as_ref();

                        let shift_key = ev.modifiers().contains(Modifiers::SHIFT);
                        if shift_key {
                            if active_node == first_node {
                                ev.prevent_default();
                                if let Ok(html_el) = last_el.dyn_into::<web_sys::HtmlElement>() {
                                    let _ = html_el.focus();
                                }
                            }
                        } else if active_node == last_node {
                            ev.prevent_default();
                            if let Ok(html_el) = first_el.dyn_into::<web_sys::HtmlElement>() {
                                let _ = html_el.focus();
                            }
                        }
                    }
                }
            }
        }
    };

    let display_style = if is_open() { "block" } else { "none" };

    rsx! {
        div {
            main {
                id: "background-content",
                h1 { "Compliant W3C APG Modal Dialog (Dioxus 0.6)" }
                p { "Demonstrating focus trapping, inert background, and focus restoration." }
                button {
                    r#type: "button",
                    class: "btn",
                    id: "dialog-trigger",
                    "data-conformance-role": "trigger",
                    "aria-haspopup": "dialog",
                    onclick: move |_| {
                        is_open.set(true);
                        request_focus("[data-conformance-role='first-field']");
                    },
                    "Open Dialog"
                }
                " "
                button {
                    r#type: "button",
                    class: "btn",
                    id: "background-sibling-btn",
                    "Background Sibling Action"
                }
            }

            div {
                "data-conformance-role": "backdrop",
                style: "display: {display_style};",
                onclick: move |_| {
                    is_open.set(false);
                    request_focus("[data-conformance-role='trigger']");
                }
            }

            div {
                "data-conformance-role": "dialog",
                role: "dialog",
                "aria-modal": "true",
                "aria-labelledby": "dioxus-dialog-title",
                tabindex: "-1",
                style: "display: {display_style};",
                onkeydown: on_keydown,

                h2 { id: "dioxus-dialog-title", style: "margin-top: 0;", "User Profile Details" }
                div {
                    class: "form-group",
                    label { r#for: "username-field", "Username" }
                    input {
                        r#type: "text",
                        id: "username-field",
                        "data-conformance-role": "first-field",
                        autocomplete: "off"
                    }
                }
                div {
                    button {
                        r#type: "button",
                        class: "btn",
                        id: "dialog-close-btn",
                        "data-conformance-role": "close",
                        onclick: move |_| {
                            is_open.set(false);
                            request_focus("[data-conformance-role='trigger']");
                        },
                        "Close"
                    }
                }
            }
        }
    }
}
