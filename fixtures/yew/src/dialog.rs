use wasm_bindgen::JsCast;
use web_sys::KeyboardEvent;
use yew::prelude::*;

#[function_component(ModalDialog)]
pub fn modal_dialog() -> Html {
    let is_open = use_state(|| false);

    let trigger_ref = use_node_ref();
    let dialog_ref = use_node_ref();
    let backdrop_ref = use_node_ref();
    let first_field_ref = use_node_ref();
    let close_ref = use_node_ref();
    let background_ref = use_node_ref();

    // Inert background management and conformance readiness
    {
        let is_open = is_open.clone();
        let background_ref = background_ref.clone();
        use_effect_with(is_open, move |open| {
            if let Some(bg) = background_ref.cast::<web_sys::Element>() {
                if **open {
                    let _ = bg.set_attribute("inert", "");
                    let _ = bg.set_attribute("aria-hidden", "true");
                } else {
                    let _ = bg.remove_attribute("inert");
                    let _ = bg.remove_attribute("aria-hidden");
                }
            }
            if let Some(window) = web_sys::window() {
                if let Some(doc) = window.document() {
                    if let Some(root) = doc.get_element_by_id("conformance-root") {
                        let _ = root.set_attribute("data-conformance-ready", "true");
                    }
                }
            }
            || ()
        });
    }

    let open_dialog = {
        let is_open = is_open.clone();
        let first_field_ref = first_field_ref.clone();
        Callback::from(move |_| {
            is_open.set(true);
            let first_field = first_field_ref.clone();
            if let Some(window) = web_sys::window() {
                let cb = wasm_bindgen::closure::Closure::once_into_js(move || {
                    if let Some(el) = first_field.cast::<web_sys::HtmlElement>() {
                        let _ = el.focus();
                    }
                });
                let _ = window.request_animation_frame(cb.as_ref().unchecked_ref());
            }
        })
    };

    let close_dialog = {
        let is_open = is_open.clone();
        let trigger_ref = trigger_ref.clone();
        Callback::from(move |_| {
            is_open.set(false);
            let trigger = trigger_ref.clone();
            if let Some(window) = web_sys::window() {
                let cb = wasm_bindgen::closure::Closure::once_into_js(move || {
                    if let Some(el) = trigger.cast::<web_sys::HtmlElement>() {
                        let _ = el.focus();
                    }
                });
                let _ = window.request_animation_frame(cb.as_ref().unchecked_ref());
            }
        })
    };

    let on_keydown = {
        let is_open = is_open.clone();
        let trigger_ref = trigger_ref.clone();
        let first_field_ref = first_field_ref.clone();
        let close_ref = close_ref.clone();
        Callback::from(move |ev: KeyboardEvent| {
            if !*is_open {
                return;
            }

            let key = ev.key();
            if key == "Escape" {
                ev.prevent_default();
                is_open.set(false);
                let trigger = trigger_ref.clone();
                if let Some(window) = web_sys::window() {
                    let cb = wasm_bindgen::closure::Closure::once_into_js(move || {
                        if let Some(el) = trigger.cast::<web_sys::HtmlElement>() {
                            let _ = el.focus();
                        }
                    });
                    let _ = window.request_animation_frame(cb.as_ref().unchecked_ref());
                }
                return;
            }

            if key == "Tab" {
                let first = first_field_ref.cast::<web_sys::HtmlElement>();
                let last = close_ref.cast::<web_sys::HtmlElement>();
                if let (Some(first_el), Some(last_el)) = (first, last) {
                    if let Some(window) = web_sys::window() {
                        if let Some(doc) = window.document() {
                            if let Some(active) = doc.active_element() {
                                let first_node: &web_sys::Node = first_el.as_ref();
                                let last_node: &web_sys::Node = last_el.as_ref();
                                let active_node: &web_sys::Node = active.as_ref();

                                if ev.shift_key() {
                                    if first_node == active_node {
                                        ev.prevent_default();
                                        let _ = last_el.focus();
                                    }
                                } else if last_node == active_node {
                                    ev.prevent_default();
                                    let _ = first_el.focus();
                                }
                            }
                        }
                    }
                }
            }
        })
    };

    let display_style = if *is_open { "block" } else { "none" };

    html! {
        <div>
            <main
                ref={background_ref}
                id="background-content"
            >
                <h1>{"Compliant W3C APG Modal Dialog (Yew 0.21)"}</h1>
                <p>{"Demonstrating focus trapping, inert background, and focus restoration."}</p>
                <button
                    ref={trigger_ref}
                    type="button"
                    class="btn"
                    id="dialog-trigger"
                    data-conformance-role="trigger"
                    aria-haspopup="dialog"
                    onclick={open_dialog}
                >
                    {"Open Dialog"}
                </button>
                {" "}
                <button
                    type="button"
                    class="btn"
                    id="background-sibling-btn"
                >
                    {"Background Sibling Action"}
                </button>
            </main>

            <div
                ref={backdrop_ref}
                data-conformance-role="backdrop"
                style={format!("display: {};", display_style)}
                onclick={close_dialog.clone()}
            />

            <div
                ref={dialog_ref}
                data-conformance-role="dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="yew-dialog-title"
                tabindex="-1"
                style={format!("display: {};", display_style)}
                onkeydown={on_keydown}
            >
                <h2 id="yew-dialog-title" style="margin-top: 0;">{"User Profile Details"}</h2>
                <div class="form-group">
                    <label for="username-field">{"Username"}</label>
                    <input
                        ref={first_field_ref}
                        type="text"
                        id="username-field"
                        data-conformance-role="first-field"
                        autocomplete="off"
                    />
                </div>
                <div>
                    <button
                        ref={close_ref}
                        type="button"
                        class="btn"
                        id="dialog-close-btn"
                        data-conformance-role="close"
                        onclick={close_dialog}
                    >
                        {"Close"}
                    </button>
                </div>
            </div>
        </div>
    }
}
